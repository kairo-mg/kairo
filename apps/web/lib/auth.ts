import { chooseActiveChurch, toSessionUser, type AppRole, type SessionUser } from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { cookies } from "next/headers";
import { cache } from "react";
import { EGLISE_ACTIVE_COOKIE } from "./admin/eglise-active";
import { getCurrentCommunity } from "./community";
import { journaliserErreur, journaliserException } from "./journal";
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

// La fiche de la personne connectée dans LA communauté de cette adresse (V02-07), ou null.
// Un compte Supabase vit dans la cellule (décision 24) : un même compte peut avoir une fiche dans une autre
// communauté, et aucune ici. Être connecté ne suffit donc pas : il faut une fiche dans cette communauté.
// On filtre par user_id : un pasteur voit plusieurs fiches (RLS), mais une seule est la sienne.
export type CurrentPerson = { id: string; firstName: string; lastName: string };

export async function findPersonInCommunity(
  supabase: SessionClient,
  communityId: string,
  userId: string,
): Promise<CurrentPerson | null> {
  try {
    const { data, error } = await supabase
      .from("persons")
      .select("id, first_name, last_name")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .maybeSingle();
    // Une ERREUR (pas une absence de fiche) est journalisée : sinon elle passerait pour « pas de fiche »
    if (error !== null) {
      journaliserErreur("auth.fiche_illisible", error, "persons");
      return null;
    }
    if (data === null) return null;
    return { id: data.id, firstName: data.first_name, lastName: data.last_name };
  } catch (erreur) {
    journaliserException("auth.fiche_illisible", erreur, "persons");
    return null;
  }
}

export const getCurrentPerson = cache(async (): Promise<CurrentPerson | null> => {
  const [user, community, supabase] = await Promise.all([
    getSessionUser(),
    getCurrentCommunity(),
    getServerSupabase(),
  ]);
  if (user === null || community === null || supabase === null) return null;
  return findPersonInCommunity(supabase, community.id, user.userId);
});

// Les églises de cette communauté où la personne connectée a un rôle d'administration (V02-08), par la fonction SQL
// admin_church_ids (tout rôle actif sauf « member »). Liste vide : pas d'accès à l'administration.
// Ce que chacun voit ensuite reste décidé par la RLS, rôle par rôle.
export async function findAdminChurchIds(
  supabase: SessionClient,
  communityId: string,
): Promise<string[]> {
  try {
    const { data, error } = await supabase.rpc("admin_church_ids", { p_community: communityId });
    if (error !== null || !Array.isArray(data)) return [];
    return data.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export const getAdminChurchIds = cache(async (): Promise<string[]> => {
  const [user, community, supabase] = await Promise.all([
    getSessionUser(),
    getCurrentCommunity(),
    getServerSupabase(),
  ]);
  if (user === null || community === null || supabase === null) return [];
  return findAdminChurchIds(supabase, community.id);
});

// Les églises que la personne connectée administre dans cette communauté, avec leur nom, leur FUSEAU (règle 7) et si
// elle y est super admin (fonction SQL admin_churches, V02-09). Le choix de l'église active arrive avec V02-13 :
// d'ici là, les écrans prennent la première.
export type AdminChurch = { id: string; name: string; timezone: string; isSuperAdmin: boolean };

export const getAdminChurches = cache(async (): Promise<AdminChurch[]> => {
  const [community, supabase] = await Promise.all([getCurrentCommunity(), getServerSupabase()]);
  if (community === null || supabase === null) return [];
  try {
    const { data, error } = await supabase.rpc("admin_churches", { p_community: community.id });
    if (error !== null) {
      journaliserErreur("auth.eglises_illisibles", error, "admin_churches");
      return [];
    }
    if (!Array.isArray(data)) return [];
    return data.map((e) => ({
      id: e.id,
      name: e.name,
      timezone: e.timezone,
      isSuperAdmin: e.is_super_admin === true,
    }));
  } catch (erreur) {
    journaliserException("auth.eglises_illisibles", erreur, "admin_churches");
    return [];
  }
});

// L'église ACTIVE de l'administration (V02-13) : celle du gabarit (barre du haut, menu) et de chaque écran.
// Le choix vient du cookie du sélecteur, retenu SEULEMENT si l'église est administrée par la personne ; sinon la
// première par ordre alphabétique (admin_churches les trie par nom). null : aucune.
export const getActiveChurch = cache(async (): Promise<AdminChurch | null> => {
  const [eglises, jar] = await Promise.all([getAdminChurches(), cookies()]);
  return chooseActiveChurch(eglises, jar.get(EGLISE_ACTIVE_COOKIE)?.value);
});

// V02-11 · Après le mot de passe : « totp » si la personne a un TOTP vérifié (on demande son code), sinon « inscrire »
// (l'administration exige un TOTP : elle doit en configurer un). null si Supabase ne répond pas.
// Ici, et PAS dans un fichier « use server » : exportée de là, elle deviendrait une action appelable par le navigateur.
export async function etapeDeLaDoubleAuthentification(
  supabase: SessionClient,
): Promise<"totp" | "inscrire" | null> {
  try {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error !== null) return null;
    return data.totp.length > 0 ? "totp" : "inscrire";
  } catch {
    return null;
  }
}

// V02-14 · Ce que la personne peut faire sur les rôles de l'église ACTIVE : super admin, pasteur principal.
// Pour l'écran seulement : la base revérifie chaque changement (grant_role, revoke_role…). Une erreur donne « non ».
export type ActiveChurchAuthority = {
  eglise: AdminChurch;
  isSuperAdmin: boolean;
  isPrincipalPastor: boolean;
  // V03-11 : ses propres rôles actifs dans l'église active (pasteur, responsable de département…), pour l'écran
  roles: AppRole[];
};

export const getActiveChurchAuthority = cache(async (): Promise<ActiveChurchAuthority | null> => {
  const [eglise, supabase, personne] = await Promise.all([
    getActiveChurch(),
    getServerSupabase(),
    getCurrentPerson(),
  ]);
  if (eglise === null || supabase === null) return null;
  try {
    const [{ data: principal, error }, roles] = await Promise.all([
      supabase.rpc("is_principal_pastor", { p_church: eglise.id }),
      personne === null ? Promise.resolve([]) : sesRoles(supabase, eglise.id, personne.id),
    ]);
    if (error !== null)
      journaliserErreur("auth.pasteur_principal_illisible", error, "is_principal_pastor");
    return {
      eglise,
      isSuperAdmin: eglise.isSuperAdmin,
      isPrincipalPastor: principal === true,
      roles,
    };
  } catch (erreur) {
    journaliserException("auth.pasteur_principal_illisible", erreur, "is_principal_pastor");
    return { eglise, isSuperAdmin: eglise.isSuperAdmin, isPrincipalPastor: false, roles: [] };
  }
});

// Ses rôles actifs dans une église : son appartenance (politique « self »), puis ses rôles (politique « self »)
async function sesRoles(
  supabase: SessionClient,
  egliseId: string,
  personneId: string,
): Promise<AppRole[]> {
  const { data: appartenance } = await supabase
    .from("memberships")
    .select("id")
    .eq("church_id", egliseId)
    .eq("person_id", personneId)
    .is("archived_at", null)
    .maybeSingle();
  if (appartenance === null) return [];
  const { data } = await supabase
    .from("member_roles")
    .select("role")
    .eq("membership_id", appartenance.id)
    .is("archived_at", null);
  return [...new Set((data ?? []).map((r) => r.role))];
}

// V02-16 · La session de ce jeton existe-t-elle encore ? Non si l'appareil a été déconnecté à distance (« Mes
// appareils ») : son jeton reste valable jusqu'à une heure, mais sa session est supprimée. FERMÉ par défaut : une
// erreur donne « non » (la personne se reconnecte), et elle est journalisée.
export const isCurrentSessionActive = cache(async (): Promise<boolean> => {
  const supabase = await getServerSupabase();
  if (supabase === null) return false;
  try {
    const { data, error } = await supabase.rpc("my_session_is_active");
    if (error !== null) {
      journaliserErreur("auth.session_illisible", error, "my_session_is_active");
      return false;
    }
    return data === true;
  } catch (erreur) {
    journaliserException("auth.session_illisible", erreur, "my_session_is_active");
    return false;
  }
});
