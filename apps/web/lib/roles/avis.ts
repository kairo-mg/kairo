import type { SessionClient } from "@kairo/db";
import { getTranslations } from "next-intl/server";
import { echapperHtml, sendEmail } from "../email";
import { journaliser, journaliserErreur, journaliserException } from "../journal";

// V02-14 · L'avis d'un changement de rôle (décision 21) : au pasteur principal de l'église ET à la personne concernée,
// par courriel (dans l'application à partir de 0.6.0). Les destinataires viennent de la base (role_change_recipients).
// Un avis qui ne part pas n'annule PAS le changement (il est déjà fait et journalisé dans audit_log) : on le journalise.
// Jamais un courriel ni un nom dans le journal.
export type ChangementDeRole = "attribue" | "retire" | "propose" | "refuse" | "transfere";

export async function prevenirDuChangement(
  supabase: SessionClient,
  avis: {
    changement: ChangementDeRole;
    egliseId: string;
    egliseNom: string;
    personneId: string;
    personneNom: string;
    role: string;
  },
): Promise<void> {
  try {
    const { data, error } = await supabase.rpc("role_change_recipients", {
      p_church: avis.egliseId,
      p_person: avis.personneId,
    });
    if (error !== null) {
      journaliserErreur("roles.avis_destinataires", error, avis.changement);
      return;
    }
    const t = await getTranslations("admin.roles");
    // Une seule fois par adresse (le pasteur principal peut être la personne concernée)
    const destinataires = new Map<string, string>();
    for (const ligne of data ?? []) {
      if (!destinataires.has(ligne.email)) destinataires.set(ligne.email, ligne.first_name);
    }
    const valeurs = { nom: avis.personneNom, role: avis.role, eglise: avis.egliseNom };
    for (const [adresse, prenom] of destinataires) {
      const lignes = [
        t("courriel.bonjour", { prenom }),
        t(`courriel.${avis.changement}`, valeurs),
        t("courriel.conseil"),
      ];
      try {
        await sendEmail({
          to: adresse,
          subject: t("courriel.sujet", { eglise: avis.egliseNom }),
          text: lignes.join("\n\n"),
          html: lignes.map((ligne) => `<p>${echapperHtml(ligne)}</p>`).join(""),
        });
      } catch (erreur) {
        journaliserException("roles.avis_non_envoye", erreur, avis.changement);
      }
    }
    if (destinataires.size === 0) journaliser("roles.avis_sans_destinataire", avis.changement);
  } catch (erreur) {
    journaliserException("roles.avis_non_envoye", erreur, avis.changement);
  }
}
