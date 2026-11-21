import { hashInvitationToken, invitationTokenSchema } from "@kairo/core";
import { createAdminClient } from "./supabase/admin";
import { journaliserErreur } from "./journal";

// V03-06 · Clé secrète justifiée : lire un lien avant connexion, inscrire sans compte, puis créer Auth UNIQUEMENT
// après validation. Aucun rôle n'est donné. Les fonctions SQL vérifient communauté, empreinte, usage et approbation.
export const MEMBER_INVITATION_COOKIE = "kairo-invitation-fidele";
export async function readMemberInvitation(cell: string, community: string, token: string) {
  if (!invitationTokenSchema.safeParse(token).success) return null;
  const db = createAdminClient(cell);
  const { data, error } = await db.rpc("member_invitation_entry", {
    p_community: community,
    p_hash: await hashInvitationToken(token),
  });
  if (error) return null;
  return data?.[0] ?? null;
}

export async function activateMemberInvitation(
  cell: string,
  community: string,
  invitationId: string,
): Promise<boolean> {
  const db = createAdminClient(cell);
  const { data, error } = await db.rpc("member_invitation_activation", {
    p_community: community,
    p_invitation: invitationId,
  });
  const email = data?.[0]?.email;
  if (error || !email) return false;
  const { data: existing, error: lookupError } = await db.rpc("auth_user_id_by_email", {
    p_email: email,
  });
  if (lookupError) return false;
  let user = typeof existing === "string" ? existing : null;
  if (!user) {
    const created = await db.auth.admin.createUser({ email, email_confirm: true });
    user = created.data.user?.id ?? null;
    if (!user && created.error?.code === "email_exists") {
      const retry = await db.rpc("auth_user_id_by_email", { p_email: email });
      user = typeof retry.data === "string" ? retry.data : null;
    }
  }
  if (!user) return false;
  const attached = await db.rpc("attach_invited_user", {
    p_community: community,
    p_invitation: invitationId,
    p_user: user,
  });
  if (attached.error) {
    journaliserErreur("invitation.activation_refusee", attached.error, "attach_invited_user");
    return false;
  }
  return true;
}
