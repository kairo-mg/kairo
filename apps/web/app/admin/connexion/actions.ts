"use server";

import {
  generateRecoveryCodes,
  hashRecoveryCode,
  loginCodeSchema,
  loginEmailSchema,
  loginPasswordSchema,
} from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { getTranslations } from "next-intl/server";
import { etapeDeLaDoubleAuthentification, findAdminChurchIds } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { echapperHtml, sendEmail } from "../../../lib/email";
import {
  alertePermise,
  destinatairesDeLAlerte,
  effacerEchecs,
  estBloque,
  noterEchec,
} from "../../../lib/securite/blocage";
import {
  consommerCodeDeSecours,
  supprimerLesTotp,
} from "../../../lib/securite/double-authentification";
import { leverVerrou, poserVerrou } from "../../../lib/admin/verrou";
import { getServerSupabase } from "../../../lib/supabase/server";
import { journaliser } from "../../../lib/journal";

// V02-08, V02-11, V02-17 · Connexion de l'administration, en deux étapes :
//   1. courriel et mot de passe (aal1) ; un rôle d'administration dans CETTE communauté est exigé ;
//   2. la double authentification (aal2), exigée pour TOUTE l'administration :
//      - le code de l'application d'authentification ;
//      - ou, téléphone perdu, un code de secours : consommé une fois, l'ancien TOTP est supprimé et la personne en
//        configure un nouveau tout de suite (nouvelle série de codes) ; le super admin est prévenu ;
//      - ou, compte sans TOTP (compte créé avant V02-10), la configuration obligatoire d'un TOTP.
// Règles :
//   - Un seul message pour un compte inconnu ou un mauvais mot de passe : rien n'est révélé sur les comptes.
//   - Blocage après 5 essais PAR COMPTE (V02-17), pour le mot de passe ET pour les codes (TOTP, secours).
//     Le super admin est prévenu, au plus une fois par heure et par compte (claim_lockout_alert).
//   - L'étape 2 relit la personne dans SA session (jamais un identifiant venu du formulaire).
//   - Pas de redirect() ici (voir app/(auth)/connexion/actions.ts) : le navigateur charge /admin lui-même.
//   - Jamais un courriel, un mot de passe ni un code dans un journal.

export type EtatConnexionAdmin =
  | { etape: "formulaire"; erreur?: "identifiants" | "acces" | "bloque" | "technique" }
  | { etape: "totp"; erreur?: "code" | "bloque" | "technique" }
  | { etape: "secours"; erreur?: "secours" | "bloque" | "technique" }
  | { etape: "inscrire"; erreur?: "technique" }
  | {
      etape: "inscription";
      factorId: string;
      qrCode: string;
      secret: string;
      erreur?: "code" | "bloque" | "technique";
    }
  | { etape: "codes"; codes: string[] }
  | { etape: "connecte" };

type Communaute = { id: string; name: string; cell: string };
type Contexte = { supabase: SessionClient; community: Communaute };

export async function actionConnexionAdmin(
  precedent: EtatConnexionAdmin,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || community === null) return { etape: "formulaire", erreur: "technique" };
  const contexte = { supabase, community };
  const etat = await etapeSuivante(contexte, precedent, formulaire);
  // Lot E3 · Code juste (ou nouveau TOTP configuré) : l'administration se rouvre, le verrou d'inactivité est levé
  if (etat.etape === "connecte" || etat.etape === "codes") await leverVerrou();
  return etat;
}

async function etapeSuivante(
  contexte: Contexte,
  precedent: EtatConnexionAdmin,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  switch (formulaire.get("intention")) {
    case "motDePasse":
      return seConnecter(contexte, formulaire);
    case "code":
      return verifierTotp(contexte, formulaire);
    case "versSecours":
      return { etape: "secours" };
    case "versCode":
      return { etape: "totp" };
    case "secours":
      return utiliserUnCodeDeSecours(contexte, formulaire);
    case "preparer":
      return preparerTotp(contexte);
    case "codeInscription":
      return precedent.etape === "inscription"
        ? terminerInscription(contexte, precedent, formulaire)
        : { etape: "formulaire" };
    default:
      return precedent;
  }
}

// ---------------------------------------------------------------------------
// Étape 1 : courriel et mot de passe
// ---------------------------------------------------------------------------
async function seConnecter(
  { supabase, community }: Contexte,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  const email = loginEmailSchema.safeParse(formulaire.get("email"));
  const motDePasse = loginPasswordSchema.safeParse(formulaire.get("password"));
  if (!email.success || !motDePasse.success) return { etape: "formulaire", erreur: "identifiants" };

  try {
    // Un compte bloqué ne va même pas jusqu'à Supabase Auth (le bon mot de passe ne débloque pas)
    if (await estBloque(community.cell, email.data, "password"))
      return { etape: "formulaire", erreur: "bloque" };
    const { error } = await supabase.auth.signInWithPassword({
      email: email.data,
      password: motDePasse.data,
    });
    if (error !== null) {
      journaliser("admin.connexion_refusee", error);
      // Trop d'essais (limite de Supabase, par adresse IP) : ce n'est pas une information sur le compte
      if (error.status === 429) return { etape: "formulaire", erreur: "technique" };
      const vientDeBloquer = await noterEchec(community.cell, email.data, "password");
      if (vientDeBloquer) await prevenirLeSuperAdmin(community, email.data, "blocage");
      return { etape: "formulaire", erreur: vientDeBloquer ? "bloque" : "identifiants" };
    }
    await effacerEchecs(community.cell, email.data, "password");
  } catch {
    journaliser("admin.connexion_refusee", "exception");
    return { etape: "formulaire", erreur: "technique" };
  }

  if ((await findAdminChurchIds(supabase, community.id)).length === 0) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { etape: "formulaire", erreur: "acces" };
  }
  const etape = await etapeDeLaDoubleAuthentification(supabase);
  return etape === null ? { etape: "formulaire", erreur: "technique" } : { etape };
}

// La personne de CETTE session (aal1 au moins), avec un rôle d'administration ici ; sinon null
async function personneConnectee({ supabase, community }: Contexte) {
  const { data, error } = await supabase.auth.getUser();
  if (error !== null || !data.user?.email) return null;
  if ((await findAdminChurchIds(supabase, community.id)).length === 0) return null;
  return { id: data.user.id, email: data.user.email };
}

// ---------------------------------------------------------------------------
// Étape 2 : le code de l'application d'authentification
// ---------------------------------------------------------------------------
async function verifierTotp(contexte: Contexte, formulaire: FormData): Promise<EtatConnexionAdmin> {
  const { supabase, community } = contexte;
  const personne = await personneConnectee(contexte);
  if (personne === null) return { etape: "formulaire" };
  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  if (!code.success) return { etape: "totp", erreur: "code" };

  try {
    if (await estBloque(community.cell, personne.email, "totp"))
      return { etape: "totp", erreur: "bloque" };
    // Le facteur vient de la SESSION, jamais du formulaire
    const facteurs = await supabase.auth.mfa.listFactors();
    const facteur = facteurs.data?.totp[0];
    if (!facteur) return { etape: "inscrire" };
    const verification = await supabase.auth.mfa.challengeAndVerify({
      factorId: facteur.id,
      code: code.data,
    });
    if (verification.error !== null) {
      journaliser("admin.totp_refuse", verification.error);
      const vientDeBloquer = await noterEchec(community.cell, personne.email, "totp");
      if (vientDeBloquer) await prevenirLeSuperAdmin(community, personne.email, "blocage");
      return { etape: "totp", erreur: vientDeBloquer ? "bloque" : "code" };
    }
    await effacerEchecs(community.cell, personne.email, "totp");
    return { etape: "connecte" };
  } catch {
    journaliser("admin.totp_refuse", "exception");
    return { etape: "totp", erreur: "technique" };
  }
}

// ---------------------------------------------------------------------------
// Téléphone perdu : un code de secours (une fois), puis un nouveau TOTP obligatoire
// ---------------------------------------------------------------------------
async function utiliserUnCodeDeSecours(
  contexte: Contexte,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  const { community } = contexte;
  const personne = await personneConnectee(contexte);
  if (personne === null) return { etape: "formulaire" };
  const code = formulaire.get("code");
  if (typeof code !== "string" || code.length < 10 || code.length > 20)
    return { etape: "secours", erreur: "secours" };

  try {
    if (await estBloque(community.cell, personne.email, "totp"))
      return { etape: "secours", erreur: "bloque" };
    if (!(await consommerCodeDeSecours(community.cell, personne.id, code))) {
      const vientDeBloquer = await noterEchec(community.cell, personne.email, "totp");
      if (vientDeBloquer) await prevenirLeSuperAdmin(community, personne.email, "blocage");
      return { etape: "secours", erreur: vientDeBloquer ? "bloque" : "secours" };
    }
    await effacerEchecs(community.cell, personne.email, "totp");
    // Le téléphone perdu ne doit plus rien ouvrir : son TOTP est supprimé, un nouveau est obligatoire
    await supprimerLesTotp(community.cell, personne.id);
    await prevenirLeSuperAdmin(community, personne.email, "secours");
  } catch {
    journaliser("admin.secours_refuse", "exception");
    return { etape: "secours", erreur: "technique" };
  }
  return preparerTotp(contexte);
}

// ---------------------------------------------------------------------------
// Configurer un TOTP (compte sans TOTP, ou après un code de secours)
// ---------------------------------------------------------------------------
async function preparerTotp(contexte: Contexte): Promise<EtatConnexionAdmin> {
  const { supabase, community } = contexte;
  if ((await personneConnectee(contexte)) === null) return { etape: "formulaire" };
  try {
    const facteurs = await supabase.auth.mfa.listFactors();
    // Un TOTP vérifié existe déjà : c'est son code qu'il faut, pas une nouvelle configuration
    if ((facteurs.data?.totp.length ?? 0) > 0) return { etape: "totp" };
    for (const facteur of facteurs.data?.all ?? []) {
      if (facteur.factor_type === "totp" && facteur.status === "unverified") {
        await supabase.auth.mfa.unenroll({ factorId: facteur.id });
      }
    }
    const inscription = await supabase.auth.mfa.enroll({
      factorType: "totp",
      issuer: community.name,
      friendlyName: "Kaïro",
    });
    if (inscription.error !== null) {
      journaliser("admin.totp_inscription_refusee", inscription.error);
      return { etape: "inscrire", erreur: "technique" };
    }
    return {
      etape: "inscription",
      factorId: inscription.data.id,
      qrCode: inscription.data.totp.qr_code,
      secret: inscription.data.totp.secret,
    };
  } catch {
    return { etape: "inscrire", erreur: "technique" };
  }
}

async function terminerInscription(
  contexte: Contexte,
  precedent: Extract<EtatConnexionAdmin, { etape: "inscription" }>,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  const { supabase, community } = contexte;
  const sansErreur = { ...precedent, erreur: undefined };
  const personne = await personneConnectee(contexte);
  if (personne === null) return { etape: "formulaire" };
  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  if (!code.success) return { ...sansErreur, erreur: "code" };

  try {
    if (await estBloque(community.cell, personne.email, "totp"))
      return { ...sansErreur, erreur: "bloque" };
    // challengeAndVerify n'accepte que les facteurs de CETTE session : un identifiant trafiqué échoue
    const verification = await supabase.auth.mfa.challengeAndVerify({
      factorId: precedent.factorId,
      code: code.data,
    });
    if (verification.error !== null) {
      journaliser("admin.totp_inscription_code_refuse", verification.error);
      const vientDeBloquer = await noterEchec(community.cell, personne.email, "totp");
      return { ...sansErreur, erreur: vientDeBloquer ? "bloque" : "code" };
    }
    await effacerEchecs(community.cell, personne.email, "totp");
    // Une nouvelle série de codes de secours (l'ancienne est datée « remplacée » par la base)
    const codes = generateRecoveryCodes();
    const enregistrement = await supabase.rpc("store_recovery_codes", {
      p_code_hashes: await Promise.all(codes.map(hashRecoveryCode)),
    });
    if (enregistrement.error !== null) {
      journaliser("admin.codes_refuses", enregistrement.error);
      return { ...sansErreur, erreur: "technique" };
    }
    return { etape: "codes", codes };
  } catch {
    return { ...sansErreur, erreur: "technique" };
  }
}

// ---------------------------------------------------------------------------
// Prévenir les super admins des églises où ce compte a un rôle
//   - blocage : au plus une fois par heure et par compte (claim_lockout_alert) ;
//   - code de secours utilisé : toujours (10 codes au plus : pas de risque de boîte remplie).
// Un courriel qui ne part pas n'empêche rien : il est seulement noté (sans adresse) dans le journal.
// ---------------------------------------------------------------------------
async function prevenirLeSuperAdmin(
  community: Communaute,
  email: string,
  raison: "blocage" | "secours",
) {
  try {
    if (raison === "blocage" && !(await alertePermise(community.cell, community.id, email))) return;
    const destinataires = await destinatairesDeLAlerte(community.cell, community.id, email);
    if (destinataires.length === 0) return;
    const t = await getTranslations("admin.blocage");
    const cle = raison === "blocage" ? "courriel" : "secours";
    for (const destinataire of destinataires) {
      const lignes = [
        t("courriel.bonjour", { prenom: destinataire.prenom }),
        t(`${cle}.texte`, { eglise: community.name, email }),
        t(`${cle}.conseil`),
      ];
      await sendEmail({
        to: destinataire.email,
        subject: t(`${cle}.sujet`, { eglise: community.name }),
        text: lignes.join("\n\n"),
        html: lignes.map((ligne) => `<p>${echapperHtml(ligne)}</p>`).join(""),
      });
    }
  } catch (erreur) {
    journaliser("admin.alerte_non_envoyee", erreur instanceof Error ? erreur.name : undefined);
  }
}

// Lot E3 · Après 30 minutes sans activité, l'administration se VERROUILLE (la session reste, l'espace fidèle aussi) :
// le code de l'application d'authentification la rouvre. Aucune entrée : rien à valider.
export async function verrouillerAdministration(): Promise<void> {
  await poserVerrou();
}
