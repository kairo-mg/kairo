"use server";

import {
  estAdresseInterne,
  loginCodeSchema,
  loginPasswordSchema,
  newPasswordSchema,
  originFromHost,
  sessionIdSchema,
} from "@kairo/core";
import { headers } from "next/headers";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliser, journaliserErreur } from "../../../../lib/journal";
import { effacerEchecs, estBloque, noterEchec } from "../../../../lib/securite/blocage";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Lot E4, revu par la décision 35 · « Connexion et sécurité » dans les réglages du fidèle.
//   - Le mot de passe FACULTATIF, avec lequel on se connecte ensuite par son courriel OU son numéro :
//       · le PREMIER se crée sans code (la personne est déjà dans son espace, arrivée par le QR de l'église) ;
//       · un mot de passe déjà choisi ne se change qu'avec l'ancien (vérifié par le serveur, 5 essais faux bloquent
//         15 minutes) : quelqu'un qui emprunte un téléphone déverrouillé ne peut pas prendre le compte ;
//       · oublié : avec un vrai courriel, un code reçu par courriel le remplace ; sans courriel, l'accueil aide.
//     « Choisi » est lu dans la base (my_password_state) : le mot de passe PROVISOIRE de l'inscription n'en est pas un.
//   - Ses appareils connectés : déconnecter un autre appareil (revoke_my_device : ses sessions seulement).
// Clé secrète (règle 3, justifiée) : vérifier l'ancien mot de passe (verify_user_password, sans ouvrir de session) et
// retirer la marque « mot de passe provisoire » (app_metadata, que la personne ne peut pas écrire elle-même).
export type EtatMotDePasse =
  | { etape: "debut"; erreur?: "formulaire" | "actuel" | "bloque" | "technique" }
  | { etape: "code"; erreur?: "formulaire" | "code" | "bloque" | "technique" }
  | { etape: "fait" };

export async function actionMotDePasse(
  _precedent: EtatMotDePasse,
  formulaire: FormData,
): Promise<EtatMotDePasse> {
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return { etape: "debut", erreur: "technique" };
  const [{ data }, { data: etatBase, error: erreurEtat }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("my_password_state"),
  ]);
  const email = data.user?.email;
  const userId = data.user?.id;
  if (!email || !userId || erreurEtat !== null) return { etape: "debut", erreur: "technique" };
  const choisi = etatBase === "choisi";
  const intention = formulaire.get("intention");

  // Oublié, avec un vrai courriel : un code reçu à l'adresse DE LA SESSION (jamais du formulaire)
  if (intention === "code") {
    if (estAdresseInterne(email)) return { etape: "debut", erreur: "technique" };
    const origine = originFromHost((await headers()).get("host"));
    if (origine === null) return { etape: "debut", erreur: "technique" };
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${origine}/auth/confirmer` },
    });
    if (error !== null) {
      journaliser("reglages.code_mot_de_passe", error);
      return { etape: "debut", erreur: "technique" };
    }
    return { etape: "code" };
  }

  const motDePasse = newPasswordSchema(email).safeParse({
    password: formulaire.get("password"),
    confirmation: formulaire.get("confirmation"),
  });

  if (intention === "motDePasse") {
    // Avec le code reçu par courriel (mot de passe oublié)
    const code = loginCodeSchema.safeParse(formulaire.get("code"));
    if (!code.success || !motDePasse.success || estAdresseInterne(email))
      return { etape: "code", erreur: "formulaire" };
    try {
      if (await estBloque(communaute.cell, email, "email_code"))
        return { etape: "code", erreur: "bloque" };
      const verification = await supabase.auth.verifyOtp({
        email,
        token: code.data,
        type: "email",
      });
      if (verification.error !== null) {
        journaliser("reglages.code_refuse", verification.error);
        const vientDeBloquer = await noterEchec(communaute.cell, email, "email_code");
        return { etape: "code", erreur: vientDeBloquer ? "bloque" : "code" };
      }
      await effacerEchecs(communaute.cell, email, "email_code");
    } catch {
      journaliser("reglages.code_refuse", "exception");
      return { etape: "code", erreur: "technique" };
    }
    return enregistrer(supabase, communaute.cell, userId, motDePasse.data.password, "code");
  }

  // Créer (aucun mot de passe choisi) ou changer (avec l'ancien)
  if (!motDePasse.success) return { etape: "debut", erreur: "formulaire" };
  if (choisi) {
    const actuel = loginPasswordSchema.safeParse(formulaire.get("actuel"));
    if (!actuel.success) return { etape: "debut", erreur: "actuel" };
    try {
      if (await estBloque(communaute.cell, email, "password"))
        return { etape: "debut", erreur: "bloque" };
      const { data: juste, error } = await createAdminClient(communaute.cell).rpc(
        "verify_user_password",
        { p_user: userId, p_password: actuel.data },
      );
      if (error !== null) {
        journaliser("reglages.verification_refusee", error);
        return { etape: "debut", erreur: "technique" };
      }
      if (juste !== true) {
        const vientDeBloquer = await noterEchec(communaute.cell, email, "password");
        return { etape: "debut", erreur: vientDeBloquer ? "bloque" : "actuel" };
      }
      await effacerEchecs(communaute.cell, email, "password");
    } catch {
      journaliser("reglages.verification_refusee", "exception");
      return { etape: "debut", erreur: "technique" };
    }
  }
  return enregistrer(supabase, communaute.cell, userId, motDePasse.data.password, "debut");
}

async function enregistrer(
  supabase: NonNullable<Awaited<ReturnType<typeof getServerSupabase>>>,
  cellule: string,
  userId: string,
  motDePasse: string,
  etape: "debut" | "code",
): Promise<EtatMotDePasse> {
  const { error } = await supabase.auth.updateUser({ password: motDePasse });
  if (error !== null) {
    journaliser("reglages.mot_de_passe_refuse", error);
    return { etape, erreur: "technique" };
  }
  // Le mot de passe est maintenant CHOISI : la marque « provisoire » de l'inscription est retirée
  const { error: erreurMarque } = await createAdminClient(cellule).auth.admin.updateUserById(
    userId,
    {
      app_metadata: { mot_de_passe_provisoire: false },
    },
  );
  if (erreurMarque !== null) {
    journaliser("reglages.marque_mot_de_passe", erreurMarque);
    return { etape, erreur: "technique" };
  }
  return { etape: "fait" };
}

export async function deconnecterMonAppareil(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const session = sessionIdSchema.safeParse(formulaire.get("sessionId"));
  if (!session.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("revoke_my_device", { p_session: session.data });
  if (error !== null) {
    journaliserErreur("reglages.appareil_refuse", error, "revoke_my_device");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
