import { toSessionUser, type SessionUser } from "@kairo/core";
import { cache } from "react";
import { getServerSupabase } from "./supabase/server";

// La personne connectée sur cette requête, ou null (V02-01).
//
// RÈGLE : pour décider d'un accès côté serveur, on utilise CETTE fonction, jamais supabase.auth.getSession().
// getSession() lit le cookie sans le vérifier : n'importe qui peut écrire un cookie. getClaims() vérifie la signature
// du jeton (ou le fait vérifier par Supabase Auth) avant de renvoyer quoi que ce soit.
//
// Ce qu'elle ne dit PAS : les rôles et l'église. Ils sont dans la base (V02-02 à V02-04), et la RLS décide.
// Une erreur (base lente, jeton invalide, compte supprimé) donne null : on traite la personne comme non connectée,
// jamais comme connectée « par défaut ».
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await getServerSupabase();
  if (supabase === null) return null;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error !== null || data === null) return null;
    return toSessionUser(data.claims);
  } catch {
    return null;
  }
});
