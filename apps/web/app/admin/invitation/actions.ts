"use server";

import {
  generateRecoveryCodes,
  hashInvitationToken,
  hashRecoveryCode,
  invitationTokenSchema,
  loginCodeSchema,
  newPasswordSchema,
} from "@kairo/core";
import { getCurrentCommunity } from "../../../lib/community";
import { createAdminClient } from "../../../lib/supabase/admin";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-10 · Activation d'un compte invité, en trois étapes :
//   1. le mot de passe (12 caractères) : le compte est créé, ou reçoit ce mot de passe s'il existe déjà, puis la
//      personne est connectée (aal1) et une double authentification est préparée ;
//   2. le code de l'application d'authentification : la session passe en aal2, ALORS la base donne la fiche,
//      l'appartenance et le rôle (accept_invitation) et consomme l'invitation ;
//   3. les 10 codes de secours, créés ici, montrés UNE fois, enregistrés hachés (store_recovery_codes, aal2).
// À chaque étape, le jeton de l'invitation est revérifié : sans invitation en attente, rien ne se passe.
// La clé secrète ne sert qu'à l'étape 1 (créer le compte) : voir lib/supabase/admin.ts.
// Jamais un mot de passe, un code, un jeton ni un courriel dans un journal.

export type EtatActivation =
  | {
      etape: "motDePasse";
      erreur?: "motDePasse" | "confirmation" | "invitation" | "technique";
    }
  | {
      etape: "totp";
      factorId: string;
      qrCode: string | null;
      secret: string | null;
      erreur?: "code" | "invitation" | "technique";
    }
  | { etape: "codes"; codes: string[] };

type Invitation = { id: string; email: string; community_id: string };

function journaliser(evenement: string, code: string | undefined) {
  console.warn(JSON.stringify({ evenement, code: code ?? "inconnu" }));
}

// L'invitation en attente de ce jeton, pour CETTE communauté, ou null
async function invitationEnAttente(
  jeton: unknown,
): Promise<{ invitation: Invitation; empreinte: string } | null> {
  const lu = invitationTokenSchema.safeParse(jeton);
  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (!lu.success || supabase === null || community === null) return null;
  const empreinte = await hashInvitationToken(lu.data);
  const { data, error } = await supabase.rpc("invitation_by_token", { p_token_hash: empreinte });
  const invitation = Array.isArray(data) ? data[0] : undefined;
  if (error !== null || !invitation || invitation.community_id !== community.id) return null;
  return { invitation, empreinte };
}

export async function actionActivation(
  precedent: EtatActivation,
  formulaire: FormData,
): Promise<EtatActivation> {
  if (formulaire.get("etape") === "motDePasse") return choisirMotDePasse(formulaire);
  if (formulaire.get("etape") === "totp" && precedent.etape === "totp")
    return verifierCode(precedent, formulaire);
  return precedent;
}

async function choisirMotDePasse(formulaire: FormData): Promise<EtatActivation> {
  const trouvee = await invitationEnAttente(formulaire.get("jeton"));
  if (trouvee === null) return { etape: "motDePasse", erreur: "invitation" };
  const { invitation } = trouvee;

  const saisie = newPasswordSchema(invitation.email).safeParse({
    password: formulaire.get("password"),
    confirmation: formulaire.get("confirmation"),
  });
  if (!saisie.success) {
    const champ = saisie.error.issues[0]?.path[0];
    return {
      etape: "motDePasse",
      erreur: champ === "confirmation" ? "confirmation" : "motDePasse",
    };
  }

  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || community === null) return { etape: "motDePasse", erreur: "technique" };

  try {
    // 1. Le compte : créé, ou mot de passe donné au compte existant de ce courriel (clé secrète, voir admin.ts)
    const admin = createAdminClient(community.cell);
    const { data: existant } = await admin.rpc("auth_user_id_by_email", {
      p_email: invitation.email,
    });
    const resultat =
      typeof existant === "string"
        ? await admin.auth.admin.updateUserById(existant, {
            password: saisie.data.password,
            email_confirm: true,
          })
        : await admin.auth.admin.createUser({
            email: invitation.email,
            password: saisie.data.password,
            email_confirm: true,
          });
    if (resultat.error !== null) {
      journaliser("activation.compte_refuse", resultat.error.code);
      // Un mot de passe jugé faible par Supabase Auth
      return {
        etape: "motDePasse",
        erreur: resultat.error.code === "weak_password" ? "motDePasse" : "technique",
      };
    }

    // 2. La personne est connectée (aal1), avec sa session à elle (clé publique)
    const connexion = await supabase.auth.signInWithPassword({
      email: invitation.email,
      password: saisie.data.password,
    });
    if (connexion.error !== null) {
      journaliser("activation.connexion_refusee", connexion.error.code);
      return { etape: "motDePasse", erreur: "technique" };
    }

    // 3. La double authentification : déjà vérifiée (compte existant) → on la demande ; sinon on en prépare une
    const facteurs = await supabase.auth.mfa.listFactors();
    const verifie = facteurs.data?.totp[0];
    if (verifie) return { etape: "totp", factorId: verifie.id, qrCode: null, secret: null };
    for (const facteur of facteurs.data?.all ?? []) {
      if (facteur.factor_type === "totp" && facteur.status === "unverified") {
        await supabase.auth.mfa.unenroll({ factorId: facteur.id });
      }
    }
    const inscription = await supabase.auth.mfa.enroll({
      factorType: "totp",
      issuer: community.name,
      friendlyName: "Kaïro",
    });
    if (inscription.error !== null) {
      journaliser("activation.totp_refuse", inscription.error.code);
      return { etape: "motDePasse", erreur: "technique" };
    }
    return {
      etape: "totp",
      factorId: inscription.data.id,
      qrCode: inscription.data.totp.qr_code,
      secret: inscription.data.totp.secret,
    };
  } catch (erreur) {
    journaliser("activation.exception", erreur instanceof Error ? erreur.name : undefined);
    return { etape: "motDePasse", erreur: "technique" };
  }
}

async function verifierCode(
  precedent: Extract<EtatActivation, { etape: "totp" }>,
  formulaire: FormData,
): Promise<EtatActivation> {
  const sansErreur = { ...precedent, erreur: undefined };
  const trouvee = await invitationEnAttente(formulaire.get("jeton"));
  if (trouvee === null) return { ...sansErreur, erreur: "invitation" };
  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  if (!code.success) return { ...sansErreur, erreur: "code" };

  const supabase = await getServerSupabase();
  if (supabase === null) return { ...sansErreur, erreur: "technique" };

  try {
    // La session passe en aal2
    const verification = await supabase.auth.mfa.challengeAndVerify({
      factorId: precedent.factorId,
      code: code.data,
    });
    if (verification.error !== null) {
      journaliser("activation.code_refuse", verification.error.code);
      return { ...sansErreur, erreur: "code" };
    }

    // ALORS seulement : la fiche, l'appartenance et le rôle (la base revérifie aal2, le courriel et l'invitation)
    const acceptation = await supabase.rpc("accept_invitation", {
      p_token_hash: trouvee.empreinte,
    });
    if (acceptation.error !== null) {
      journaliser("activation.invitation_refusee", acceptation.error.code);
      return { ...sansErreur, erreur: "invitation" };
    }

    const codes = generateRecoveryCodes();
    const enregistrement = await supabase.rpc("store_recovery_codes", {
      p_code_hashes: await Promise.all(codes.map(hashRecoveryCode)),
    });
    if (enregistrement.error !== null) {
      journaliser("activation.codes_refuses", enregistrement.error.code);
      return { ...sansErreur, erreur: "technique" };
    }
    return { etape: "codes", codes };
  } catch (erreur) {
    journaliser("activation.exception", erreur instanceof Error ? erreur.name : undefined);
    return { ...sansErreur, erreur: "technique" };
  }
}
