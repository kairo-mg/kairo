import {
  activeChurchChoiceSchema,
  chooseActiveChurch,
  contexteAdminSchema,
  adresseAConfirmer,
  toSessionUser,
  visiteAFaire,
  type EspaceVisite,
  type AppRole,
  type SessionUser,
} from "@kairo/core";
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

// Lot E2 · L'adresse du compte connecté attend-elle encore sa confirmation (connexion directe après l'inscription) ?
// Lu dans le jeton déjà vérifié (getClaims, sans appel à la base). Une erreur de lecture donne « non » : sans jeton
// lisible, la personne n'est de toute façon pas connectée, et la base refuse le reste.
export const getAdresseAConfirmer = cache(async (): Promise<boolean> => {
  const supabase = await getServerSupabase();
  if (supabase === null) return false;
  try {
    const { data } = await supabase.auth.getClaims();
    return adresseAConfirmer(data?.claims);
  } catch {
    return false;
  }
});

// Visite guidée · La visite d'un espace est-elle encore à montrer à ce compte ? Lu dans le jeton déjà vérifié (getClaims,
// sans appel à la base). Une erreur de lecture donne « non » : on ne gêne jamais l'écran pour une visite.
export const getVisiteAFaire = cache(async (espace: EspaceVisite): Promise<boolean> => {
  const supabase = await getServerSupabase();
  if (supabase === null) return false;
  try {
    const { data } = await supabase.auth.getClaims();
    return visiteAFaire(data?.claims, espace);
  } catch {
    return false;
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

export type AdminChurch = {
  id: string;
  name: string;
  timezone: string;
  isSuperAdmin: boolean;
  // V07-12 · Une église de formation (données fictives) : bandeau permanent, rien n'en part
  isTraining?: boolean;
};

// Lot P6 · P6-01 · Le contexte de l'administration en UN appel (fonction SQL admin_context) : les églises administrées,
// l'église active, la session active, la fiche, ses rôles, le pasteur principal, les modules et l'accès aux notes
// confidentielles de l'église active. Avant : trois à quatre allers-retours à la suite sur chaque page.
// Lu une fois par requête (cache de React) : le gabarit, la page et ses actions se le partagent. Toutes les fonctions
// ci-dessous (églises, église active, autorité) en viennent.
// null : personne n'est connecté, ou erreur (journalisée) : on refuse, jamais « autorisé par défaut ».
export type AdminContext = {
  sessionActive: boolean;
  churches: AdminChurch[];
  activeChurch: AdminChurch | null;
  person: CurrentPerson | null;
  roles: AppRole[];
  isPrincipalPastor: boolean;
  modules: string[];
  hasSensitiveNotes: boolean;
};

export const getAdminContext = cache(async (): Promise<AdminContext | null> => {
  const [user, community, supabase, jar] = await Promise.all([
    getSessionUser(),
    getCurrentCommunity(),
    getServerSupabase(),
    cookies(),
  ]);
  if (user === null || community === null || supabase === null) return null;
  // Le cookie du sélecteur ne donne AUCUN droit : la base ne le retient que s'il désigne une église administrée
  const choix = activeChurchChoiceSchema.safeParse(jar.get(EGLISE_ACTIVE_COOKIE)?.value);
  try {
    const { data, error } = await supabase.rpc("admin_context", {
      p_community: community.id,
      ...(choix.success ? { p_active_church: choix.data } : {}),
    });
    if (error !== null) {
      journaliserErreur("auth.contexte_illisible", error, "admin_context");
      return null;
    }
    const lu = contexteAdminSchema.safeParse(data);
    if (!lu.success) {
      journaliserErreur("auth.contexte_illisible", { code: "forme" }, "admin_context");
      return null;
    }
    const c = lu.data;
    const churches = c.churches.map((e) => ({
      id: e.id,
      name: e.name,
      timezone: e.timezone,
      isSuperAdmin: e.is_super_admin,
      isTraining: (c.training_church_ids ?? []).includes(e.id),
    }));
    // La même règle que le sélecteur (packages/core), revérifiée ici : la base et l'écran ne divergent jamais
    const activeChurch = chooseActiveChurch(churches, choix.success ? choix.data : null);
    if (c.session_active && (activeChurch?.id ?? null) !== c.active_church_id) {
      journaliserErreur("auth.contexte_illisible", { code: "eglise_active" }, "admin_context");
      return null;
    }
    return {
      sessionActive: c.session_active,
      churches,
      activeChurch: c.session_active ? activeChurch : null,
      person:
        c.person === null
          ? null
          : { id: c.person.id, firstName: c.person.first_name, lastName: c.person.last_name },
      roles: c.roles,
      isPrincipalPastor: c.is_principal_pastor,
      modules: c.modules,
      hasSensitiveNotes: c.sensitive_notes,
    };
  } catch (erreur) {
    journaliserException("auth.contexte_illisible", erreur, "admin_context");
    return null;
  }
});

// Les églises que la personne connectée administre dans cette communauté, avec leur nom, leur FUSEAU (règle 7) et si
// elle y est super admin (admin_churches, V02-09, par admin_context). Liste vide : pas d'accès à l'administration.
export const getAdminChurches = cache(async (): Promise<AdminChurch[]> => {
  return (await getAdminContext())?.churches ?? [];
});

// L'église ACTIVE de l'administration (V02-13) : celle du gabarit (barre du haut, menu) et de chaque écran.
// Le choix vient du cookie du sélecteur, retenu SEULEMENT si l'église est administrée par la personne ; sinon la
// première par ordre alphabétique. null : aucune, ou session déconnectée à distance.
export const getActiveChurch = cache(async (): Promise<AdminChurch | null> => {
  return (await getAdminContext())?.activeChurch ?? null;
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
  // Lot P6 : tout vient d'admin_context (avant : is_principal_pastor, memberships et member_roles, après l'église)
  const contexte = await getAdminContext();
  const eglise = contexte?.activeChurch ?? null;
  if (contexte === null || eglise === null) return null;
  return {
    eglise,
    isSuperAdmin: eglise.isSuperAdmin,
    isPrincipalPastor: contexte.isPrincipalPastor,
    roles: contexte.roles,
  };
});
