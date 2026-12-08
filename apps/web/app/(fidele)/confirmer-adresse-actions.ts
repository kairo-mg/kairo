"use server";

import { loginCodeSchema, originFromHost } from "@kairo/core";
import { headers } from "next/headers";
import { getCurrentCommunity } from "../../lib/community";
import { journaliser } from "../../lib/journal";
import { effacerEchecs, estBloque, noterEchec } from "../../lib/securite/blocage";
import { createAdminClient } from "../../lib/supabase/admin";
import { getServerSupabase } from "../../lib/supabase/server";

// Lot E2 · Confirmer son adresse après une connexion directe (inscription sur place, sans code) : un code envoyé à
// L'ADRESSE DU COMPTE connecté (jamais une adresse saisie ici), puis vérifié. Les mêmes blocages que la connexion
// (V02-17 : 5 codes faux en 15 minutes bloquent 15 minutes). Une fois le code juste, la marque « adresse à confirmer »
// est retirée par la clé secrète (app_metadata : la personne ne peut pas l'écrire elle-même), et la session relue.
export type EtatConfirmation =
  "pret" | "envoye" | "attendre" | "confirme" | "code" | "bloque" | "technique";

async function adresseDuCompte() {
  const supabase = await getServerSupabase();
  if (supabase === null) return null;
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;
  const aConfirmer = data?.claims.app_metadata?.adresse_a_confirmer === true;
  if (typeof email !== "string" || email === "" || !aConfirmer) return null;
  return { supabase, email, userId: data!.claims.sub };
}

export async function envoyerCodeConfirmation(): Promise<EtatConfirmation> {
  try {
    const [compte, entetes] = await Promise.all([adresseDuCompte(), headers()]);
    // L'adresse de retour dit au crochet d'envoi (V02-15) de QUELLE église part le courriel, comme à la connexion
    const origine = originFromHost(entetes.get("host"));
    if (compte === null || origine === null) return "technique";
    const { error } = await compte.supabase.auth.signInWithOtp({
      email: compte.email,
      options: { shouldCreateUser: false, emailRedirectTo: `${origine}/auth/confirmer` },
    });
    if (error !== null) {
      journaliser("adresse.envoi_code", error);
      // Un envoi trop rapproché du précédent (la connexion directe en compte un) : on le dit, sans alarmer
      return error.status === 429 || error.code === "over_email_send_rate_limit"
        ? "attendre"
        : "technique";
    }
    return "envoye";
  } catch {
    return "technique";
  }
}

export async function confirmerAdresse(entree: unknown): Promise<EtatConfirmation> {
  const code = loginCodeSchema.safeParse(entree);
  if (!code.success) return "code";
  try {
    const [compte, communaute] = await Promise.all([adresseDuCompte(), getCurrentCommunity()]);
    if (compte === null || communaute === null) return "technique";
    if (await estBloque(communaute.cell, compte.email, "email_code")) return "bloque";
    const { data, error } = await compte.supabase.auth.verifyOtp({
      email: compte.email,
      token: code.data,
      type: "email",
    });
    // Le code doit ouvrir LE MÊME compte (jamais un autre)
    if (error !== null || data.user?.id !== compte.userId) {
      const vientDeBloquer = await noterEchec(communaute.cell, compte.email, "email_code");
      return vientDeBloquer ? "bloque" : "code";
    }
    await effacerEchecs(communaute.cell, compte.email, "email_code");
    const { error: erreurMarque } = await createAdminClient(
      communaute.cell,
    ).auth.admin.updateUserById(compte.userId, { app_metadata: { adresse_a_confirmer: false } });
    if (erreurMarque !== null) {
      journaliser("adresse.marque", erreurMarque);
      return "technique";
    }
    await compte.supabase.auth.refreshSession();
    return "confirme";
  } catch {
    return "technique";
  }
}
