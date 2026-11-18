"use server";

import { redirect } from "next/navigation";
import { getServerSupabase } from "../../lib/supabase/server";

// V02-07 · Déconnexion : la session de CET appareil seulement (« local »). La déconnexion des autres appareils arrive
// avec V02-16. Côté serveur : les cookies sont HttpOnly, le navigateur ne peut pas les effacer lui-même.
export async function seDeconnecter(): Promise<void> {
  const supabase = await getServerSupabase();
  if (supabase !== null) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
  redirect("/connexion");
}
