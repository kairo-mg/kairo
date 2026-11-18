"use server";

import { loginCodeSchema, loginEmailSchema, originFromHost } from "@kairo/core";
import { headers } from "next/headers";
import { findPersonInCommunity } from "../../../lib/auth";
import { effacerEchecs, estBloque, noterEchec } from "../../../lib/securite/blocage";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-07 · Connexion des fidèles par courriel : un code à 6 chiffres (et un lien, dans le même courriel).
//
// Règles de sécurité :
//   - AUCUNE création de compte (shouldCreateUser: false, décision 19) : seuls les comptes déjà créés se connectent.
//   - À la première étape, la réponse est TOUJOURS la même, que le courriel existe ou non, et même si Supabase limite
//     les envois : l'application ne révèle jamais si un courriel est inscrit (planche, cahier 6.6).
//   - Après le code, la personne doit avoir une FICHE dans la communauté de cette adresse. Un compte d'une autre
//     communauté (même cellule, décision 24) est déconnecté aussitôt.
//   - Toute entrée est validée par Zod ici, même si le formulaire valide déjà (règle 4).
//   - Jamais un courriel ni un code dans un journal : seulement le code d'erreur de Supabase.

export type EtatConnexion =
  | { etape: "courriel"; erreur?: "courriel" | "technique" }
  | { etape: "code"; email: string; erreur?: "code" | "fiche" | "bloque" | "technique" }
  | { etape: "connecte" };

function journaliser(evenement: string, code: string | undefined) {
  console.warn(JSON.stringify({ evenement, code: code ?? "inconnu" }));
}

// L'unique point d'entrée du formulaire : l'intention dit quelle étape est envoyée. Une intention inconnue ramène à la
// première étape, sans erreur.
export async function actionConnexion(
  precedent: EtatConnexion,
  formulaire: FormData,
): Promise<EtatConnexion> {
  switch (formulaire.get("intention")) {
    case "courriel":
      return demanderCode(formulaire);
    case "code":
      return verifierCode(formulaire);
    default:
      return precedent.etape === "courriel" ? precedent : { etape: "courriel" };
  }
}

async function demanderCode(formulaire: FormData): Promise<EtatConnexion> {
  const email = loginEmailSchema.safeParse(formulaire.get("email"));
  if (!email.success) return { etape: "courriel", erreur: "courriel" };

  const supabase = await getServerSupabase();
  const origine = originFromHost((await headers()).get("host"));
  if (supabase === null || origine === null) return { etape: "courriel", erreur: "technique" };

  try {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.data,
      options: { shouldCreateUser: false, emailRedirectTo: `${origine}/auth/confirmer` },
    });
    // Courriel inconnu (otp_disabled), limite d'envoi, panne : la personne voit la MÊME suite. Seul le code d'erreur
    // est journalisé, pour l'équipe.
    if (error !== null) journaliser("connexion.envoi_code", error.code);
  } catch {
    journaliser("connexion.envoi_code", "exception");
  }
  return { etape: "code", email: email.data };
}

async function verifierCode(formulaire: FormData): Promise<EtatConnexion> {
  const email = loginEmailSchema.safeParse(formulaire.get("email"));
  if (!email.success) return { etape: "courriel", erreur: "courriel" };
  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  if (!code.success) return { etape: "code", email: email.data, erreur: "code" };

  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || community === null) {
    return { etape: "code", email: email.data, erreur: "technique" };
  }

  // V02-17 : 5 codes faux en 15 minutes bloquent ce courriel 15 minutes (un code de 6 chiffres se devine moins vite).
  // Pas d'alerte ici : l'espace des fidèles n'a pas de super admin à prévenir (seulement l'administration).
  let userId: string | undefined;
  try {
    if (await estBloque(community.cell, email.data, "email_code")) {
      return { etape: "code", email: email.data, erreur: "bloque" };
    }
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.data,
      token: code.data,
      type: "email",
    });
    if (error !== null) {
      journaliser("connexion.code_refuse", error.code);
      const vientDeBloquer = await noterEchec(community.cell, email.data, "email_code");
      return { etape: "code", email: email.data, erreur: vientDeBloquer ? "bloque" : "code" };
    }
    await effacerEchecs(community.cell, email.data, "email_code");
    userId = data.user?.id;
  } catch {
    journaliser("connexion.code_refuse", "exception");
    return { etape: "code", email: email.data, erreur: "technique" };
  }

  // Connecté à Supabase Auth, mais a-t-il une fiche dans CETTE communauté ?
  const fiche = userId ? await findPersonInCommunity(supabase, community.id, userId) : null;
  if (fiche === null) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { etape: "code", email: email.data, erreur: "fiche" };
  }

  // PAS de redirect() ici : après une Server Action, Next.js prépare la page suivante par une requête INTERNE, sans
  // l'adresse de la communauté (le proxy y voit « Adresse inconnue »). C'est le navigateur qui charge l'accueil, avec
  // la bonne adresse et la nouvelle session (formulaire-connexion.tsx).
  return { etape: "connecte" };
}
