import { journaliser, journaliserErreur } from "./journal";
import { createAdminClient } from "./supabase/admin";

// Décision 36 · Après la VALIDATION par l'accueil d'une demande faite par le QR imprimé, AVEC un courriel : le compte de
// cette adresse (retrouvé, ou créé) est relié à la fiche que la base vient de créer, puis un code de connexion part à
// cette adresse. Clé secrète (règle 3, justifiée) : l'inscription libre est fermée (décision 19), seul le serveur crée un
// compte, et seulement après la décision de l'accueil enregistrée par la base (review_registration_request, sa
// session). attach_requested_user vérifie que le compte porte bien ce courriel et ne remplace jamais une identité.
export async function activerDemande(
  cell: string,
  community: string,
  demande: string,
  email: string,
  origine: string | null,
): Promise<boolean> {
  const db = createAdminClient(cell);
  const { data: existant, error: erreurRecherche } = await db.rpc("auth_user_id_by_email", {
    p_email: email,
  });
  if (erreurRecherche !== null) {
    journaliserErreur("demande.recherche_refusee", erreurRecherche, "auth_user_id_by_email");
    return false;
  }
  let compte = typeof existant === "string" ? existant : null;
  if (compte === null) {
    // Supabase Auth pose un mot de passe ALÉATOIRE sur un compte créé sans mot de passe : la marque dit qu'il n'est pas
    // « choisi », pour que la personne crée le sien dans Réglages sans qu'on lui demande l'actuel (correctif du 24 déc.).
    const cree = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { mot_de_passe_provisoire: true },
    });
    compte = cree.data.user?.id ?? null;
    // Créé entre-temps par un autre appel : on le relit
    if (compte === null && cree.error?.code === "email_exists") {
      const relu = await db.rpc("auth_user_id_by_email", { p_email: email });
      compte = typeof relu.data === "string" ? relu.data : null;
    }
  }
  if (compte === null) return false;
  const { error } = await db.rpc("attach_requested_user", {
    p_community: community,
    p_request: demande,
    p_user: compte,
  });
  if (error !== null) {
    journaliserErreur("demande.activation_refusee", error, "attach_requested_user");
    return false;
  }
  // Le code de connexion : la personne apprend que sa fiche est prête et ouvre son espace. Un envoi refusé ne défait
  // rien (elle peut demander un code depuis la page de connexion).
  if (origine !== null) {
    const { error: erreurEnvoi } = await db.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${origine}/auth/confirmer` },
    });
    if (erreurEnvoi !== null) journaliser("demande.envoi_code", erreurEnvoi);
  }
  return true;
}
