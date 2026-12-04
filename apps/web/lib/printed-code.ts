import { printedCodeSchema } from "@kairo/core";
import { getServerSupabase } from "./supabase/server";

// Décision 36 · Le QR IMPRIMÉ. Son code est public (affiche, bulletin) : le cookie qui le garde pendant la demande
// d'inscription n'est donc pas signé ; il ne prouve rien. Chaque lecture revérifie dans la base que le code est encore
// ACTIF pour CETTE communauté (church_public_page), et la demande n'ouvre ni compte ni présence.
export const COOKIE_DEMANDE = "kairo-demande";
export const DEMANDE_SECONDES = 30 * 60;

export type PagePublique = {
  code: string;
  churchId: string;
  slug: string;
  name: string;
  city: string | null;
  timezone: string;
  agenda: boolean;
};

export async function lirePagePublique(
  communaute: string,
  code: string | undefined,
): Promise<PagePublique | null> {
  const saisi = printedCodeSchema.safeParse(code);
  if (!saisi.success) return null;
  const supabase = await getServerSupabase();
  if (supabase === null) return null;
  const { data, error } = await supabase.rpc("church_public_page", {
    p_community: communaute,
    p_code: saisi.data,
  });
  const ligne = data?.[0];
  if (error !== null || !ligne) return null;
  return {
    code: saisi.data,
    churchId: ligne.church_id,
    slug: ligne.slug,
    name: ligne.name,
    city: ligne.city,
    timezone: ligne.timezone,
    agenda: ligne.agenda,
  };
}
