import type { SessionClient } from "@kairo/db";

// V06-01 · L'église d'un fidèle dans la communauté : son église d'origine, sinon sa première appartenance active. Filtré
// sur SA fiche : un pasteur ou un responsable lit aussi d'autres appartenances (in_scope). null s'il n'en a aucune.
// Rend aussi l'identifiant de CETTE appartenance (même aller-retour), pour filtrer ce qui est à la personne : un pasteur
// lit toutes les adhésions de son église, la page « Mon église » ne doit montrer que les siennes.
export type AppartenanceDuFidele = { eglise: string; appartenance: string };

export async function appartenanceDuFidele(
  supabase: SessionClient,
  personId: string,
): Promise<AppartenanceDuFidele | null> {
  const { data } = await supabase
    .from("memberships")
    .select("id, church_id")
    .eq("person_id", personId)
    .is("archived_at", null)
    .order("is_home_church", { ascending: false })
    .order("joined_at", { ascending: true })
    .limit(1);
  const ligne = data?.[0];
  return ligne ? { eglise: ligne.church_id, appartenance: ligne.id } : null;
}

export async function egliseDuFidele(
  supabase: SessionClient,
  personId: string,
): Promise<string | null> {
  return (await appartenanceDuFidele(supabase, personId))?.eglise ?? null;
}

// Le fuseau (et le nom) de l'église d'un fidèle, pour afficher heures et jours à l'heure de SON église (règle 7).
// Source : my_member_card, qui rend une ligne dès que la personne a une appartenance active dans cette église (session
// active, fiche non anonymisée), avec ou sans verset du jour (verse_of_the_day ne rend rien sans verset, d'où des
// heures en UTC avant ce correctif).
// Repli si la ligne manque ou si la base répond en erreur : FUSEAU_DE_REPLI (UTC, l'ancien comportement) et aucun nom.
// La page s'affiche quand même ; l'heure peut alors être décalée, ce qui ne devrait arriver qu'à une session expirée.
export const FUSEAU_DE_REPLI = "UTC";

export type FuseauDuFidele = { timeZone: string; nomEglise: string | null };

export async function fuseauDuFidele(
  supabase: SessionClient,
  eglise: string,
): Promise<FuseauDuFidele> {
  try {
    const { data } = await supabase.rpc("my_member_card", { p_church: eglise });
    const carte = data?.[0];
    return carte?.timezone
      ? { timeZone: carte.timezone, nomEglise: carte.church_name ?? null }
      : { timeZone: FUSEAU_DE_REPLI, nomEglise: null };
  } catch {
    return { timeZone: FUSEAU_DE_REPLI, nomEglise: null };
  }
}

// Les deux d'un coup, pour une page qui n'a pas encore l'église : deux allers-retours à la suite (l'église, puis son
// fuseau), à lancer DANS le Promise.all de la page pour qu'ils courent pendant ses autres lectures.
export async function fuseauDeLEgliseDuFidele(
  supabase: SessionClient,
  personId: string,
): Promise<FuseauDuFidele> {
  const eglise = await egliseDuFidele(supabase, personId);
  return eglise === null
    ? { timeZone: FUSEAU_DE_REPLI, nomEglise: null }
    : fuseauDuFidele(supabase, eglise);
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
