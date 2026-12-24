import { hashInvitationToken, invitationTokenSchema } from "@kairo/core";
import { createAdminClient } from "./supabase/admin";
import { journaliserErreur } from "./journal";

// V03-06 · Clé secrète justifiée : lire un lien avant connexion, inscrire sans compte, puis créer Auth UNIQUEMENT
// après validation. Aucun rôle n'est donné. Les fonctions SQL vérifient communauté, empreinte, usage et approbation.
export const MEMBER_INVITATION_COOKIE = "kairo-invitation-fidele";
// Avant connexion, la preuve d'accès est le jeton, vérifié pour la communauté du domaine courant.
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
  // La fonction SQL ne renvoie le courriel que si la saisie est consommée et l'approbation accordée.
  // Ce refus doit arriver AVANT createUser : une fiche en attente ne doit pas avoir de compte.
  const { data, error } = await db.rpc("member_invitation_activation", {
    p_community: community,
    p_invitation: invitationId,
  });
  const email = data?.[0]?.email;
  if (error || !email) return false;
  // Auth est partagé dans la cellule : réutiliser le compte évite un doublon entre communautés.
  const { data: existing, error: lookupError } = await db.rpc("auth_user_id_by_email", {
    p_email: email,
  });
  if (lookupError) return false;
  let user = typeof existing === "string" ? existing : null;
  if (!user) {
    // Supabase Auth pose un mot de passe ALÉATOIRE sur un compte créé sans mot de passe : la marque dit qu'il n'est pas
    // « choisi », pour que la personne crée le sien dans Réglages sans qu'on lui demande l'actuel (correctif du 24 déc.).
    const created = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { mot_de_passe_provisoire: true },
    });
    user = created.data.user?.id ?? null;
    // Un autre appel peut avoir créé le compte entre la recherche et la création : on le relit.
    if (!user && created.error?.code === "email_exists") {
      const retry = await db.rpc("auth_user_id_by_email", { p_email: email });
      user = typeof retry.data === "string" ? retry.data : null;
    }
  }
  if (!user) return false;
  // La base vérifie que ce compte porte bien le courriel invité et protège les identités existantes.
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
