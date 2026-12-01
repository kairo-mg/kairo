"use server";

import { loginCodeSchema, newPasswordSchema, originFromHost, sessionIdSchema } from "@kairo/core";
import { headers } from "next/headers";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliser, journaliserErreur } from "../../../../lib/journal";
import { effacerEchecs, estBloque, noterEchec } from "../../../../lib/securite/blocage";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Lot E4 · « Connexion et sécurité » dans les réglages du fidèle.
//   - Le mot de passe FACULTATIF : pour le créer ou le changer, la personne prouve qu'elle a encore accès à son courriel
//     (un code de connexion, comme à la connexion ; 5 essais faux bloquent 15 minutes). Une session volée ne suffit
//     donc pas à poser un mot de passe. Ensuite, elle peut se connecter avec ce mot de passe OU un code.
//   - Ses appareils connectés : déconnecter un autre appareil (revoke_my_device : ses sessions seulement).
export type EtatMotDePasse =
  | { etape: "debut"; erreur?: "technique" }
  | { etape: "code"; erreur?: "formulaire" | "code" | "bloque" | "technique" }
  | { etape: "fait" };

export async function actionMotDePasse(
  _precedent: EtatMotDePasse,
  formulaire: FormData,
): Promise<EtatMotDePasse> {
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return { etape: "debut", erreur: "technique" };
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return { etape: "debut", erreur: "technique" };

  if (formulaire.get("intention") === "code") {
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

  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  const motDePasse = newPasswordSchema(email).safeParse({
    password: formulaire.get("password"),
    confirmation: formulaire.get("confirmation"),
  });
  if (!code.success || !motDePasse.success) return { etape: "code", erreur: "formulaire" };
  try {
    if (await estBloque(communaute.cell, email, "email_code"))
      return { etape: "code", erreur: "bloque" };
    const verification = await supabase.auth.verifyOtp({ email, token: code.data, type: "email" });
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
  const { error } = await supabase.auth.updateUser({ password: motDePasse.data.password });
  if (error !== null) {
    journaliser("reglages.mot_de_passe_refuse", error);
    return { etape: "code", erreur: "technique" };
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
