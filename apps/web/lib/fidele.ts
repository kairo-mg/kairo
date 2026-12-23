import {
  agendaFideleSchema,
  egliseFideleSchema,
  egliseVisiteeSchema,
  moiFideleSchema,
  type AgendaFidele,
  type EgliseFidele,
  type EgliseVisitee,
  type MoiFidele,
} from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { cache } from "react";
import { getServerSupabase } from "./supabase/server";

// V06-01 · L'église d'un fidèle dans la communauté : son église d'origine, sinon sa première appartenance active.
// Lot P2 (P2-02) · Par my_home_church (P2-01) : UN aller-retour, sans connaître la personne d'avance (la fonction la
// retrouve elle-même). Avant : la fiche (getCurrentPerson) PUIS l'appartenance, deux allers-retours à la suite. Une page
// lance maintenant cet appel EN MÊME TEMPS que getCurrentPerson.
// Ne rend que ce qui est à la personne connectée (un pasteur lit aussi d'autres appartenances : la fonction filtre sur
// SA fiche). null si elle n'en a aucune, ou si la base répond en erreur.
// « cache » de React : une seule lecture par requête, même si la page et une action la demandent.
export type AppartenanceDuFidele = {
  eglise: string;
  appartenance: string;
  personne: string;
  nomEglise: string;
  timeZone: string;
};

export const appartenanceDuFidele = cache(
  async (supabase: SessionClient, communityId: string): Promise<AppartenanceDuFidele | null> => {
    let ligne;
    try {
      const { data, error } = await supabase.rpc("my_home_church", { p_community: communityId });
      ligne = error === null ? data?.[0] : undefined;
    } catch {
      ligne = undefined;
    }
    return ligne
      ? {
          eglise: ligne.church_id,
          appartenance: ligne.membership_id,
          personne: ligne.person_id,
          nomEglise: ligne.church_name,
          timeZone: ligne.timezone,
        }
      : null;
  },
);

// La même chose avec le client de la requête : à lancer EN MÊME TEMPS que getCurrentPerson() (Promise.all). Le résultat
// est gardé pour la requête : egliseDuFidele et fuseauDeLEgliseDuFidele, appelés ensuite, ne refont pas l'appel.
export async function appartenanceDuFideleConnecte(
  communityId: string,
): Promise<AppartenanceDuFidele | null> {
  const supabase = await getServerSupabase();
  return supabase === null ? null : appartenanceDuFidele(supabase, communityId);
}

export async function egliseDuFidele(
  supabase: SessionClient,
  communityId: string,
): Promise<string | null> {
  return (await appartenanceDuFidele(supabase, communityId))?.eglise ?? null;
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

// Le fuseau (et le nom) de l'église du fidèle, pour une page qui n'a pas encore l'église : UN aller-retour depuis P2
// (my_home_church rend le fuseau), à lancer dans le Promise.all de la page.
export async function fuseauDeLEgliseDuFidele(
  supabase: SessionClient,
  communityId: string,
): Promise<FuseauDuFidele> {
  const a = await appartenanceDuFidele(supabase, communityId);
  return a === null
    ? { timeZone: FUSEAU_DE_REPLI, nomEglise: null }
    : { timeZone: a.timeZone, nomEglise: a.nomEglise };
}

// Lot P2 (suite) · Chaque écran de l'espace fidèle en UN appel : fidele_agenda (P2-05), fidele_moi (P2-06) et
// fidele_eglise. La réponse est LUE par le schéma Zod de packages/core (règle 4). null si la personne n'a pas de fiche
// ou de session active, si la base répond en erreur, ou si la forme est inattendue : l'écran se vide plutôt que
// d'afficher une réponse à moitié lue.
async function lireEcran<T>(
  appel: () => PromiseLike<{ data: unknown; error: unknown }>,
  schema: { safeParse(valeur: unknown): { success: true; data: T } | { success: false } },
): Promise<T | null> {
  try {
    const { data, error } = await appel();
    if (error !== null || data === null) return null;
    const lu = schema.safeParse(data);
    return lu.success ? lu.data : null;
  } catch {
    return null;
  }
}

export function agendaDuFidele(
  supabase: SessionClient,
  communityId: string,
  de: Date,
  a: Date,
): Promise<AgendaFidele | null> {
  return lireEcran(
    () =>
      supabase.rpc("fidele_agenda", {
        p_community: communityId,
        p_from: de.toISOString(),
        p_to: a.toISOString(),
      }),
    agendaFideleSchema,
  );
}

export function moiDuFidele(
  supabase: SessionClient,
  communityId: string,
): Promise<MoiFidele | null> {
  return lireEcran(() => supabase.rpc("fidele_moi", { p_community: communityId }), moiFideleSchema);
}

export function egliseDuFideleEcran(
  supabase: SessionClient,
  communityId: string,
): Promise<EgliseFidele | null> {
  return lireEcran(
    () => supabase.rpc("fidele_eglise", { p_community: communityId }),
    egliseFideleSchema,
  );
}

// Lot E5 · L'église où la personne vient de passer comme visiteur (visited_church : la base exige ce passage récent).
// null si la base refuse ou répond autre chose : l'écran n'affiche alors que la confirmation.
export function egliseVisitee(
  supabase: SessionClient,
  communityId: string,
  slug: string,
): Promise<EgliseVisitee | null> {
  return lireEcran(
    () => supabase.rpc("visited_church", { p_community: communityId, p_slug: slug }),
    egliseVisiteeSchema,
  );
}

// V06-02 · La taille du « Bonjour, prénom » de l'accueil (planche : 22 px, réduit pour un prénom long, puis coupé avec
// « … » par truncate). Par paliers de jetons du thème, sans style= (règle 10). Les paliers sont mesurés au plus petit
// téléphone visé (360 px, 23 déc. 2026) : la place du texte y est d'environ 216 px à côté de la cloche, et 149 px quand la
// lampe de la série (V06-21) s'ajoute. Un caractère fait en moyenne 12,4 px en 22 px, 9,6 px en 17 px (5 % de marge).
const PALIERS_DU_BONJOUR = { sansLampe: [16, 21], avecLampe: [11, 14] } as const;

export function tailleDuBonjour(
  texte: string,
  avecLampe = false,
): "text-greeting" | "text-title" | "text-item" {
  const longueur = [...texte].length;
  const [salutation, titre] = PALIERS_DU_BONJOUR[avecLampe ? "avecLampe" : "sansLampe"];
  if (longueur <= salutation) return "text-greeting";
  if (longueur <= titre) return "text-title";
  return "text-item";
}
