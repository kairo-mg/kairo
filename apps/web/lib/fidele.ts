import type { SessionClient } from "@kairo/db";

// V06-01 · L'église d'un fidèle dans la communauté : son église d'origine, sinon sa première appartenance active. Filtré
// sur SA fiche : un pasteur ou un responsable lit aussi d'autres appartenances (in_scope). null s'il n'en a aucune.
export async function egliseDuFidele(
  supabase: SessionClient,
  personId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("memberships")
    .select("church_id")
    .eq("person_id", personId)
    .is("archived_at", null)
    .order("is_home_church", { ascending: false })
    .order("joined_at", { ascending: true })
    .limit(1);
  return data?.[0]?.church_id ?? null;
}

// V06-02 · La taille du « Bonjour, prénom » de l'accueil (planche : 22 px, réduit pour un prénom long, puis coupé avec
// « … » par truncate). Par paliers de jetons du thème, sans style= (règle 10). Avec la lampe de la série (V06-21) à
// côté de la cloche, la place est plus courte : les paliers baissent de quatre caractères.
export function tailleDuBonjour(
  texte: string,
  avecLampe = false,
): "text-greeting" | "text-title" | "text-item" {
  const longueur = [...texte].length + (avecLampe ? 4 : 0);
  if (longueur <= 18) return "text-greeting";
  if (longueur <= 24) return "text-title";
  return "text-item";
}
