"use server";

import {
  generateInvitationToken,
  hashInvitationToken,
  invitationFormSchema,
  originFromHost,
} from "@kairo/core";
import { getFormatter, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { getActiveChurch } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { echapperHtml, sendEmail } from "../../../../lib/email";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { journaliser } from "../../../../lib/journal";

// V02-09 · Inviter un responsable, et annuler une invitation.
//   - L'église est choisie par le SERVEUR (la première où la personne est super admin ; V02-13 ajoutera le choix),
//     jamais par le formulaire. La base revérifie tout (create_invitation : super admin, jamais un rôle sensible).
//   - Le jeton (32 octets) est créé ici, envoyé dans le lien, JAMAIS stocké : la base ne reçoit que son empreinte.
//   - Si le courriel ne part pas, l'invitation est annulée aussitôt : pas d'invitation fantôme.
//   - Jamais un courriel, un nom ni un jeton dans un journal.

export type EtatInvitation =
  | { etat: "pret" }
  | { etat: "envoyee"; email: string }
  | { etat: "erreur"; erreur: "formulaire" | "refus" | "technique" };

const CLE_DU_ROLE = { welcome: "welcome", media: "media", super_admin: "superAdmin" } as const;

export async function inviter(
  _precedent: EtatInvitation,
  formulaire: FormData,
): Promise<EtatInvitation> {
  const saisie = invitationFormSchema.safeParse({
    email: formulaire.get("email"),
    firstName: formulaire.get("firstName"),
    lastName: formulaire.get("lastName"),
    role: formulaire.get("role"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };

  // L'église ACTIVE (V02-13), la même que celle de la page : on invite là où l'on se trouve, et seulement si l'on y
  // est super admin (la base le revérifie : create_invitation exige le super admin de CETTE église, avec aal2)
  const [supabase, community, active] = await Promise.all([
    getServerSupabase(),
    getCurrentCommunity(),
    getActiveChurch(),
  ]);
  const eglise = active?.isSuperAdmin ? active : undefined;
  const origine = originFromHost((await headers()).get("host"));
  if (supabase === null || community === null || origine === null) {
    return { etat: "erreur", erreur: "technique" };
  }
  if (eglise === undefined) return { etat: "erreur", erreur: "refus" };

  const jeton = generateInvitationToken();
  const { data: id, error } = await supabase.rpc("create_invitation", {
    p_church: eglise.id,
    p_email: saisie.data.email,
    p_first_name: saisie.data.firstName,
    p_last_name: saisie.data.lastName,
    p_role: saisie.data.role,
    p_token_hash: await hashInvitationToken(jeton),
  });
  if (error !== null || typeof id !== "string") {
    journaliser("invitation.creation_refusee", error);
    return { etat: "erreur", erreur: error?.code === "42501" ? "refus" : "technique" };
  }

  const t = await getTranslations("admin.invitations");
  const format = await getFormatter();
  const expiration = format.dateTime(new Date(Date.now() + 72 * 3600 * 1000), {
    dateStyle: "long",
    timeStyle: "short",
    // Règle 7 : le fuseau de l'église, jamais celui du serveur (UTC sur Vercel)
    timeZone: eglise.timezone,
  });
  const lien = `${origine}/admin/invitation?jeton=${jeton}`;
  const role = t(`roles.${CLE_DU_ROLE[saisie.data.role]}`);
  const lignes = {
    bonjour: t("courriel.bonjour", { prenom: saisie.data.firstName }),
    texte: t("courriel.texte", { eglise: community.name, role }),
    validite: t("courriel.validite", { date: expiration }),
    ignorer: t("courriel.ignorer"),
    bouton: t("courriel.bouton"),
  };

  try {
    await sendEmail({
      to: saisie.data.email,
      subject: t("courriel.sujet", { eglise: community.name }),
      text: [
        lignes.bonjour,
        lignes.texte,
        `${lignes.bouton} : ${lien}`,
        lignes.validite,
        lignes.ignorer,
      ].join("\n\n"),
      html: [
        `<p>${echapperHtml(lignes.bonjour)}</p>`,
        `<p>${echapperHtml(lignes.texte)}</p>`,
        `<p><a href="${echapperHtml(lien)}">${echapperHtml(lignes.bouton)}</a></p>`,
        `<p>${echapperHtml(lignes.validite)}</p>`,
        `<p>${echapperHtml(lignes.ignorer)}</p>`,
      ].join(""),
    });
  } catch (erreur) {
    journaliser(
      "invitation.courriel_non_envoye",
      erreur instanceof Error ? erreur.name : undefined,
    );
    // Pas d'invitation valable sans courriel : on l'annule
    await supabase.rpc("revoke_invitation", { p_invitation: id });
    return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "envoyee", email: saisie.data.email };
}

export async function annulerInvitation(formulaire: FormData): Promise<void> {
  const id = formulaire.get("id");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return;
  const supabase = await getServerSupabase();
  if (supabase === null) return;
  // La base vérifie que c'est le super admin de l'église de cette invitation
  const { error } = await supabase.rpc("revoke_invitation", { p_invitation: id });
  if (error !== null) journaliser("invitation.annulation_refusee", error);
}
