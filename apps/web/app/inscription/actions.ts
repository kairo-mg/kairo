"use server";

import {
  inscriptionSchema,
  signRegistrationCookie,
  REGISTRATION_COOKIE_SECONDS,
  originFromHost,
  hashInvitationToken,
  isAttendanceProofFresh,
} from "@kairo/core";
import { cookies, headers } from "next/headers";
import { getCurrentCommunity } from "../../lib/community";
import { journaliser, journaliserErreur, journaliserException } from "../../lib/journal";
import {
  COOKIE_ENTREE,
  COOKIE_INSCRIPTION,
  getQrSecret,
  readRegistrationEntry,
  ENTREE_UTILISEE,
  ENTREE_UTILISEE_SECONDES,
  lireEntree,
} from "../../lib/qr";
import {
  MEMBER_INVITATION_COOKIE,
  activateMemberInvitation,
  readMemberInvitation,
} from "../../lib/member-invitations";
import { createAdminClient } from "../../lib/supabase/admin";
import { getServerSupabase } from "../../lib/supabase/server";

// V03-02, V03-03, V03-04 · Créer la fiche d'un nouveau venu, à la fin du parcours (après le consentement).
//
// Règles de sécurité :
//   - Il faut le COOKIE D'ENTRÉE (posé par le scan du QR de l'entrée, signé, 20 minutes, de CETTE communauté) : sans
//     lui, rien n'est écrit (cahier 6.6 : on s'inscrit sur place ou par invitation). Après l'inscription, il est remplacé
//     par une marque « utilisée » : un scan, une inscription.
//   - TOUT est revalidé ici (règle 4) avec les schémas des étapes (packages/core), y compris la version du consentement.
//   - Clé secrète (règle 3, justifiée) : l'inscription libre est fermée (décision 19, enable_signup = false), seul le
//     serveur peut créer le compte, et seulement après ces vérifications. register_newcomer n'est permis qu'à la clé
//     secrète. Ensuite, la personne se connecte avec le code reçu par courriel (session à elle, RLS).
//   - Un courriel déjà connu (un compte, ou une fiche de cette communauté) : RIEN n'est écrit, et la réponse est la
//     MÊME que pour une nouvelle fiche : « Vérifiez vos courriels », avec un code de connexion (V03-03, cahier 4.13).
//   - Jamais un nom, un courriel ou un téléphone dans un journal : seulement l'étape et le code d'erreur.

export type EtatInscription =
  | { etat: "saisie"; erreur?: "formulaire" | "mineur" | "entree" | "technique" }
  | { etat: "courriel"; email: string; presence?: "possible" | "rescan" }
  | { etat: "sansCourriel"; presence?: "recorded" | "rescan" }
  | { etat: "validation" }
  // Lot E2 · Une NOUVELLE adresse : la session est ouverte tout de suite, la personne arrive dans son espace
  | { etat: "connecte" };

// Un scan, une inscription : le cookie d'entrée devient la marque « utilisée » (lib/qr.ts), qui n'ouvre plus rien
function consommerEntree(
  jar: Awaited<ReturnType<typeof cookies>>,
  entetes: Awaited<ReturnType<typeof headers>>,
) {
  jar.delete(COOKIE_INSCRIPTION);
  jar.set(COOKIE_ENTREE, ENTREE_UTILISEE, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: originFromHost(entetes.get("host"))?.startsWith("https://") ?? true,
    maxAge: ENTREE_UTILISEE_SECONDES,
  });
}

function lireListe(valeur: string | undefined): unknown {
  if (valeur === undefined || valeur === "") return [];
  try {
    return JSON.parse(valeur) as unknown;
  } catch {
    return null;
  }
}

export async function inscrire(
  _precedent: EtatInscription,
  formulaire: FormData,
): Promise<EtatInscription> {
  const champ = (nom: string) => {
    const v = formulaire.get(nom);
    return typeof v === "string" ? v : undefined;
  };
  const saisie = inscriptionSchema.safeParse({
    identite: {
      prenom: champ("prenom"),
      nom: champ("nom"),
      sexe: champ("sexe"),
      contact: champ("contact"),
      naissance: champ("naissance") ?? "",
      connu: champ("connu"),
      autreEglise: champ("autreEglise"),
    },
    // V03-05 : les enfants arrivent en JSON (une liste) ; illisible = refusé par le schéma
    foyer: {
      enfants: lireListe(champ("enfants")),
      consentementParental: champ("consentementParental") ?? "",
    },
    consentement: { consentement: champ("consentement"), version: champ("version") },
  });
  if (!saisie.success) {
    const mineur = saisie.error.issues.some((i) => i.message === "mineur");
    return { etat: "saisie", erreur: mineur ? "mineur" : "formulaire" };
  }
  const fiche = saisie.data;

  const [community, jar, entetes] = await Promise.all([
    getCurrentCommunity(),
    cookies(),
    headers(),
  ]);
  if (community === null) return { etat: "saisie", erreur: "entree" };
  const entree = await readRegistrationEntry(
    jar.get(COOKIE_ENTREE)?.value,
    jar.get(COOKIE_INSCRIPTION)?.value,
    community.id,
  );
  if (entree === null) return { etat: "saisie", erreur: "entree" };

  let etape = "cle_secrete";
  try {
    const admin = createAdminClient(community.cell);

    etape = "eglise";
    const { data: eglise, error: erreurEglise } = await admin.rpc("church_id_by_slug", {
      p_community: community.id,
      p_slug: entree.slug,
    });
    if (erreurEglise !== null || typeof eglise !== "string") {
      if (erreurEglise !== null) journaliserErreur("inscription.eglise", erreurEglise, etape);
      return { etat: "saisie", erreur: "entree" };
    }

    // V03-06 · L'invitation impose son courriel et son église, même si le formulaire a été modifié.
    const invitationToken = jar.get(MEMBER_INVITATION_COOKIE)?.value;
    if (invitationToken) {
      const invitation = await readMemberInvitation(community.cell, community.id, invitationToken);
      if (!invitation || invitation.slug !== entree.slug || invitation.email !== fiche.email)
        return { etat: "saisie", erreur: "entree" };
      // La base crée la fiche sans compte et consomme le lien dans une seule transaction : pas de rejeu.
      const submitted = await admin.rpc("submit_member_invitation", {
        p_community: community.id,
        p_hash: await hashInvitationToken(invitationToken),
        p_first_name: fiche.prenom,
        p_last_name: fiche.nom,
        p_sex: fiche.sexe,
        p_birth_date: fiche.naissance as string,
        p_heard_from: fiche.connu,
        p_status: fiche.statut,
        p_consent_version: fiche.consentVersion,
        p_children: fiche.enfants.map((e) => ({ first_name: e.prenom, birth_date: e.naissance })),
      });
      const submission = submitted.data?.[0];
      if (submitted.error || !submission) return { etat: "saisie", erreur: "entree" };
      consommerEntree(jar, entetes);
      // Arrêter ici est essentiel : l'accueil doit encore valider avant l'activation et l'envoi d'un code.
      if (submission.needs_approval) return { etat: "validation" };
      if (!(await activateMemberInvitation(community.cell, community.id, submission.invitation_id)))
        return { etat: "saisie", erreur: "technique" };
      const session = await getServerSupabase();
      const origin = originFromHost(entetes.get("host"));
      if (session && origin && fiche.email)
        await session.auth.signInWithOtp({
          email: fiche.email,
          options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/confirmer` },
        });
      return { etat: "courriel", email: fiche.email! };
    }

    const enregistrer = async (utilisateur: string | null) => {
      const params = {
        p_church: eglise,
        // Pas de compte (téléphone seulement) : la fonction accepte null (types générés trop stricts)
        p_user: utilisateur as string,
        p_first_name: fiche.prenom,
        p_last_name: fiche.nom,
        p_sex: fiche.sexe,
        p_email: fiche.email as string,
        p_phone: fiche.telephone as string,
        p_birth_date: fiche.naissance as string,
        p_heard_from: fiche.connu,
        p_status: fiche.statut,
        p_consent_version: fiche.consentVersion,
        // V03-05 : les enfants, dans la MÊME transaction que le parent (tout ou rien), avec son consentement
        p_children: fiche.enfants.map((e) => ({ first_name: e.prenom, birth_date: e.naissance })),
      };

      if (!entree.service) return admin.rpc("register_newcomer", params);
      const result = await admin.rpc("register_newcomer_with_attendance", {
        ...params,
        p_children: fiche.enfants.map((child) => ({
          first_name: child.prenom,
          birth_date: child.naissance,
          present: child.present,
        })),
        p_service: entree.service,
        p_scanned_at:
          entree.scannedAt === undefined ? undefined : new Date(entree.scannedAt).toISOString(),
      });
      return {
        data: result.data?.[0]?.membership_id ?? null,
        error: result.error,
        presence: result.data?.[0]?.attendance_recorded ?? false,
      };
    };
    // Avec un courriel, le message ne doit pas révéler si une fiche existait déjà.
    const publicPresence = entree.service
      ? entree.scannedAt !== undefined && isAttendanceProofFresh(entree.scannedAt, Date.now())
        ? ("possible" as const)
        : ("rescan" as const)
      : undefined;

    // Téléphone seulement : la fiche, sans compte (la connexion par texto arrive plus tard ; l'accueil aide)
    if (fiche.email === null) {
      etape = "fiche_sans_courriel";
      const result = await enregistrer(null);
      const { error } = result;
      if (error !== null) {
        journaliserErreur("inscription.fiche_refusee", error, etape);
        return { etat: "saisie", erreur: "technique" };
      }
      consommerEntree(jar, entetes);
      journaliser("inscription.fiche_creee");
      return {
        etat: "sansCourriel",
        ...(entree.service
          ? {
              presence:
                "presence" in result && result.presence
                  ? ("recorded" as const)
                  : ("rescan" as const),
            }
          : {}),
      };
    }

    // Avec un courriel : un compte existe-t-il déjà ?
    etape = "recherche_compte";
    const { data: existant, error: erreurRecherche } = await admin.rpc("auth_user_id_by_email", {
      p_email: fiche.email,
    });
    if (erreurRecherche !== null) {
      journaliserErreur("inscription.recherche_refusee", erreurRecherche, etape);
      return { etat: "saisie", erreur: "technique" };
    }

    if (typeof existant !== "string") {
      etape = "creation_compte";
      // Lot E2 · « adresse à confirmer » : la session s'ouvre sans code (connexion directe) ; la personne confirme son
      // adresse plus tard, par un code (bandeau de l'accueil). Dans app_metadata : la personne ne peut pas l'effacer.
      const cree = await admin.auth.admin.createUser({
        email: fiche.email,
        email_confirm: true,
        app_metadata: { adresse_a_confirmer: true },
      });
      // email_exists : créé entre-temps (deux essais en même temps) ; on le traite comme un compte existant
      if (cree.error !== null && cree.error.code !== "email_exists") {
        journaliserErreur("inscription.compte_refuse", cree.error, etape);
        return { etat: "saisie", erreur: "technique" };
      }
      const nouveau = cree.data.user?.id ?? null;
      if (nouveau !== null) {
        etape = "fiche";
        const { data: appartenance, error } = await enregistrer(nouveau);
        if (error !== null || appartenance === null) {
          // Une fiche de cette communauté a déjà ce courriel (null), ou une erreur : le compte qu'on vient de créer,
          // vide, est retiré (ni fiche ni donnée), et la personne reçoit la même suite.
          await admin.auth.admin.deleteUser(nouveau).catch(() => undefined);
          if (error !== null) {
            journaliserErreur("inscription.fiche_refusee", error, etape);
            return { etat: "saisie", erreur: "technique" };
          }
        } else {
          journaliser("inscription.fiche_creee");
          // Lot E2 · Connexion directe (décision à confirmer, docs/reference/DECISIONS.md) : SEULEMENT pour ce compte
          // qu'on vient de créer, vide, sur place (cookie d'entrée du QR tournant). Une adresse déjà connue reçoit un code,
          // plus bas : ouvrir sa session ici serait prendre le compte de quelqu'un d'autre. Si une étape échoue, on revient
          // au code par courriel.
          etape = "session_directe";
          if (await ouvrirSessionDirecte(admin, fiche.email)) {
            consommerEntree(jar, entetes);
            journaliser("inscription.session_directe");
            return { etat: "connecte" };
          }
        }
      }
    }

    // Dans tous les cas : un code de connexion à cette adresse, et la MÊME réponse (V03-03)
    etape = "code";
    const supabase = await getServerSupabase();
    const origine = originFromHost(entetes.get("host"));
    if (supabase !== null && origine !== null) {
      const { error } = await supabase.auth.signInWithOtp({
        email: fiche.email,
        options: { shouldCreateUser: false, emailRedirectTo: `${origine}/auth/confirmer` },
      });
      if (error !== null) journaliser("inscription.envoi_code", error);
    }
    consommerEntree(jar, entetes);
    return {
      etat: "courriel",
      email: fiche.email,
      ...(publicPresence ? { presence: publicPresence } : {}),
    };
  } catch (erreur) {
    journaliserException("inscription.exception", erreur, etape);
    return { etat: "saisie", erreur: "technique" };
  }
}

// Le formulaire demande sa continuation pendant que l'entrée de vingt minutes est encore valide.
// Aucun écrit en base et aucune prolongation de l'heure du scan : une présence tardive reste refusée.
export async function beginRegistration(): Promise<void> {
  const [community, jar, requestHeaders] = await Promise.all([
    getCurrentCommunity(),
    cookies(),
    headers(),
  ]);
  const secret = getQrSecret();
  if (!community || !secret || jar.get(COOKIE_INSCRIPTION)?.value) return;
  const entry = await lireEntree(jar.get(COOKIE_ENTREE)?.value, community.id);
  if (!entry?.service || jar.get(MEMBER_INVITATION_COOKIE)?.value) return;
  jar.set(COOKIE_INSCRIPTION, await signRegistrationCookie(secret, entry, Date.now()), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: originFromHost(requestHeaders.get("host"))?.startsWith("https://") ?? true,
    maxAge: REGISTRATION_COOKIE_SECONDS,
  });
}

// Lot E2 · Ouvre la session de la personne qui vient de créer son compte, sans courriel : la clé secrète prépare un
// lien de connexion (il n'est envoyé à personne), et le serveur le vérifie aussitôt, ce qui pose les cookies de
// session de CE navigateur. Rien n'est journalisé du courriel ni du jeton.
async function ouvrirSessionDirecte(
  admin: ReturnType<typeof createAdminClient>,
  email: string,
): Promise<boolean> {
  try {
    const lien = await admin.auth.admin.generateLink({ type: "magiclink", email });
    const jeton = lien.data?.properties?.hashed_token;
    if (lien.error !== null || !jeton) return false;
    const session = await getServerSupabase();
    if (session === null) return false;
    const { error } = await session.auth.verifyOtp({ token_hash: jeton, type: "email" });
    return error === null;
  } catch {
    return false;
  }
}
