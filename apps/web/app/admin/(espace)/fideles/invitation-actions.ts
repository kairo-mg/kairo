"use server";

import {
  generateInvitationToken,
  hashInvitationToken,
  memberInvitationReviewSchema,
  memberInvitationSchema,
  originFromHost,
} from "@kairo/core";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { echapperHtml, sendEmail } from "../../../../lib/email";
import { activateMemberInvitation } from "../../../../lib/member-invitations";
import type { EtatAction } from "../../../../lib/admin/etat-action";

// V03-06 · L'accueil envoie une invitation de fidèle, distincte des invitations de responsables.
// Aucun rôle administratif n'est accordé par ce parcours.
export async function inviteMember(_: EtatAction, form: FormData): Promise<EtatAction> {
  const parsed = memberInvitationSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { etat: "erreur", erreur: "formulaire" };
  const [authority, db, h] = await Promise.all([
    getActiveChurchAuthority(),
    getServerSupabase(),
    headers(),
  ]);
  const origin = originFromHost(h.get("host"));
  if (!authority || !db || !origin) return { etat: "erreur", erreur: "refus" };
  // Le destinataire reçoit le jeton ; la base conserve seulement son empreinte SHA-256.
  const token = generateInvitationToken();
  const { data: id, error } = await db.rpc("create_member_invitation", {
    p_church: authority.eglise.id,
    p_email: parsed.data.email,
    p_hash: await hashInvitationToken(token),
    p_requires_approval: parsed.data.requiresApproval === "oui",
  });
  if (error || !id) return { etat: "erreur", erreur: "refus" };
  const t = await getTranslations("admin.memberInvitation");
  const link = `${origin}/invitation?jeton=${token}`;
  const text = t("emailBody", { church: authority.eglise.name, link });
  try {
    await sendEmail({
      to: parsed.data.email,
      subject: t("emailSubject", { church: authority.eglise.name }),
      text,
      html: `<p>${echapperHtml(text)}</p>`,
    });
  } catch {
    // Une invitation dont l'envoi a échoué est révoquée : elle reste traçable, mais son lien est fermé.
    await db.rpc("review_member_invitation", { p_invitation: id, p_approve: false });
    return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "fait" };
}

// Approuver exige une fiche déjà saisie et consentie ; la base impose cet ordre.
// La même action permet aussi de révoquer une invitation sans ouvrir de compte.
export async function reviewMemberInvitation(_: EtatAction, form: FormData): Promise<EtatAction> {
  const parsed = memberInvitationReviewSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { etat: "erreur", erreur: "formulaire" };
  const [authority, community, db] = await Promise.all([
    getActiveChurchAuthority(),
    getCurrentCommunity(),
    getServerSupabase(),
  ]);
  if (!authority || !community || !db) return { etat: "erreur", erreur: "refus" };
  // La RLS limite la lecture ; ce contrôle supplémentaire rattache aussi la décision à l'église active.
  const { data: invitation } = await db
    .from("member_invitations")
    .select("church_id")
    .eq("id", parsed.data.invitationId)
    .maybeSingle();
  if (invitation?.church_id !== authority.eglise.id) return { etat: "erreur", erreur: "refus" };
  const approve = parsed.data.approve === "oui";
  const { error } = await db.rpc("review_member_invitation", {
    p_invitation: parsed.data.invitationId,
    p_approve: approve,
  });
  if (error) return { etat: "erreur", erreur: "refus" };
  // L'approbation doit être enregistrée avant tout appel à Auth. Une révocation n'active aucun compte.
  if (
    approve &&
    !(await activateMemberInvitation(community.cell, community.id, parsed.data.invitationId))
  )
    return { etat: "erreur", erreur: "technique" };
  return { etat: "fait" };
}
