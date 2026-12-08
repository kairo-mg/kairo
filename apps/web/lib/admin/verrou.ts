import { verificationTotpRecente } from "@kairo/core";
import { cookies } from "next/headers";
import { cache } from "react";
import { getServerSupabase } from "../supabase/server";

// Lot E3 (décision 30) · L'administration se rouvre avec le code seulement, sur un appareil déjà connecté :
//   - après 30 minutes sans activité, elle se VERROUILLE (au lieu de tout déconnecter) : l'espace fidèle reste ouvert,
//     et le code de l'application d'authentification la rouvre ;
//   - le code est de toute façon redemandé au plus tard toutes les 12 heures.
// Le verrou est un cookie httpOnly posé par le serveur (une action), levé par le serveur après un code juste. Comme la
// déconnexion après inactivité d'avant, il protège l'ÉCRAN ; la base exige aal2 pour les données (règle 2).
export const COOKIE_VERROU = "kairo-admin-verrou";
export const CODE_VALABLE_SECONDES = 12 * 3600;

export const administrationVerrouillee = cache(async (): Promise<boolean> => {
  const [jar, supabase] = await Promise.all([cookies(), getServerSupabase()]);
  if (jar.get(COOKIE_VERROU)?.value === "1") return true;
  if (supabase === null) return true;
  try {
    const { data } = await supabase.auth.getClaims();
    return !verificationTotpRecente(data?.claims, Date.now(), CODE_VALABLE_SECONDES);
  } catch {
    return true;
  }
});

// Dans une action ou une route seulement (Next.js n'écrit pas de cookie depuis une page)
export async function poserVerrou(): Promise<void> {
  (await cookies()).set(COOKIE_VERROU, "1", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function leverVerrou(): Promise<void> {
  (await cookies()).delete(COOKIE_VERROU);
}
