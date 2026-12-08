"use server";

import { VERSION_VISITE, cleVisite, espaceVisiteSchema } from "@kairo/core";
import { journaliser } from "../lib/journal";
import { getServerSupabase } from "../lib/supabase/server";

// Visite guidée · Le compte connecté a vu (ou passé) la visite d'un espace : on s'en souvient dans SES user_metadata
// (Supabase Auth, écrit avec SA session : jamais la clé secrète). Une simple préférence d'affichage : aucun droit n'en
// dépend. L'espace est relu par Zod (règle 4) ; tout le reste vient de la session.
export type EtatVisite = "fait" | "refuse" | "technique";

export async function terminerVisite(entree: unknown): Promise<EtatVisite> {
  const espace = espaceVisiteSchema.safeParse(entree);
  if (!espace.success) return "refuse";
  try {
    const supabase = await getServerSupabase();
    if (supabase === null) return "technique";
    const { data } = await supabase.auth.getClaims();
    if (typeof data?.claims.sub !== "string") return "refuse";
    const { error } = await supabase.auth.updateUser({
      data: { [cleVisite(espace.data)]: VERSION_VISITE },
    });
    if (error !== null) {
      journaliser("visite.memoriser", error);
      return "technique";
    }
    return "fait";
  } catch {
    return "technique";
  }
}
