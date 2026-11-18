"use server";

import { loginEmailSchema, loginPasswordSchema } from "@kairo/core";
import { getTranslations } from "next-intl/server";
import { findAdminChurchIds } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { echapperHtml, sendEmail } from "../../../lib/email";
import {
  destinatairesDeLAlerte,
  effacerEchecs,
  estBloque,
  noterEchec,
} from "../../../lib/securite/blocage";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-08 · Connexion de l'administration : courriel et mot de passe (créé à l'activation du compte, V02-10).
//
// Règles :
//   - Un seul message pour un courriel inconnu OU un mauvais mot de passe : rien n'est révélé sur les comptes.
//   - Il faut un rôle d'administration dans une église de CETTE communauté (admin_church_ids). Sinon (fidèle sans
//     rôle, compte d'une autre communauté), la session est fermée aussitôt.
//   - Pas de redirect() ici (voir app/(auth)/connexion/actions.ts) : le navigateur charge /admin lui-même.
//   - Blocage après 5 essais PAR COMPTE (V02-17) : vérifié AVANT Supabase ; un échec est noté ; le 5e bloque 15 minutes
//     et prévient le super admin ; une connexion réussie remet à zéro. Sans contrôle possible : pas de connexion.
//   - La double authentification (code de l'application d'authentification) s'ajoutera ici avec V02-11.
//   - Jamais le courriel ni le mot de passe dans un journal.

export type EtatConnexionAdmin =
  | { etape: "formulaire"; erreur?: "identifiants" | "acces" | "bloque" | "technique" }
  | { etape: "connecte" };

function journaliser(evenement: string, code: string | undefined) {
  console.warn(JSON.stringify({ evenement, code: code ?? "inconnu" }));
}

export async function actionConnexionAdmin(
  _precedent: EtatConnexionAdmin,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  const email = loginEmailSchema.safeParse(formulaire.get("email"));
  const motDePasse = loginPasswordSchema.safeParse(formulaire.get("password"));
  // Un courriel mal écrit ou un mot de passe vide : le même message qu'un mauvais mot de passe
  if (!email.success || !motDePasse.success) return { etape: "formulaire", erreur: "identifiants" };

  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || community === null) return { etape: "formulaire", erreur: "technique" };

  // V02-17 : un compte bloqué ne va même pas jusqu'à Supabase Auth (le bon mot de passe ne débloque pas)
  try {
    if (await estBloque(community.cell, email.data, "password")) {
      return { etape: "formulaire", erreur: "bloque" };
    }
  } catch {
    journaliser("admin.blocage_indisponible", "exception");
    return { etape: "formulaire", erreur: "technique" };
  }

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.data,
      password: motDePasse.data,
    });
    if (error !== null) {
      journaliser("admin.connexion_refusee", error.code);
      // Trop d'essais (limite de Supabase, par adresse IP) : ce n'est pas une information sur le compte
      if (error.status === 429) return { etape: "formulaire", erreur: "technique" };
      const vientDeBloquer = await noterEchec(community.cell, email.data, "password");
      if (vientDeBloquer) await prevenirLeSuperAdmin(community, email.data);
      return { etape: "formulaire", erreur: vientDeBloquer ? "bloque" : "identifiants" };
    }
    await effacerEchecs(community.cell, email.data, "password");
  } catch {
    journaliser("admin.connexion_refusee", "exception");
    return { etape: "formulaire", erreur: "technique" };
  }

  const eglises = await findAdminChurchIds(supabase, community.id);
  if (eglises.length === 0) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { etape: "formulaire", erreur: "acces" };
  }
  return { etape: "connecte" };
}

// V02-17 · Prévenir les super admins des églises où ce compte a un rôle (aucun pour un courriel inconnu ou un fidèle).
// Un courriel qui ne part pas n'empêche rien : il est seulement noté (sans adresse) dans le journal.
async function prevenirLeSuperAdmin(
  community: { id: string; name: string; cell: string },
  email: string,
) {
  try {
    const destinataires = await destinatairesDeLAlerte(community.cell, community.id, email);
    if (destinataires.length === 0) return;
    const t = await getTranslations("admin.blocage.courriel");
    for (const destinataire of destinataires) {
      const lignes = [
        t("bonjour", { prenom: destinataire.prenom }),
        t("texte", { eglise: community.name, email }),
        t("conseil"),
      ];
      await sendEmail({
        to: destinataire.email,
        subject: t("sujet", { eglise: community.name }),
        text: lignes.join("\n\n"),
        html: lignes.map((ligne) => `<p>${echapperHtml(ligne)}</p>`).join(""),
      });
    }
  } catch (erreur) {
    journaliser(
      "admin.alerte_blocage_non_envoyee",
      erreur instanceof Error ? erreur.name : undefined,
    );
  }
}
