// Lot R1 · La logique du script d'ouverture d'une église (scripts/ouvrir-eglise.mjs), sans réseau ni base : lecture
// des arguments, adresse de l'invitation, jeton et empreinte, cible. Testée par ouvrir-eglise.test.mjs.
//
// Jamais une clé, un jeton ou un courriel dans un message d'erreur : seulement ce qui ne va pas.
import { createHash, randomBytes } from "node:crypto";

export const ACTIONS = ["inviter-super-admin", "nommer-pasteur-principal"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Même forme que la contrainte de public.persons.email (en minuscules, sans espaces autour)
const COURRIEL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const AIDE = `Ouvrir une église (lot R1, décisions 19 et 21) : à lancer par l'équipe Kaïro, jamais par l'église.

  pnpm admin:ouvrir-eglise inviter-super-admin --eglise <uuid> --courriel <adresse> --prenom <prénom> --nom <nom> --adresse <https://domaine-de-la-communauté>
      Crée l'invitation du PREMIER super admin et affiche son lien (une seule fois, valable 72 heures).
      Refusé si l'église a déjà un super admin : c'est lui qui invite les suivants.

  pnpm admin:ouvrir-eglise nommer-pasteur-principal --eglise <uuid> --courriel <adresse>
      Nomme le PREMIER pasteur principal : la personne doit déjà avoir une fiche dans la communauté (inscrite par le QR,
      ou créée par l'accueil). Refusé s'il existe déjà un pasteur principal : il transfère lui-même son rôle.

La base visée : NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY dans l'environnement du terminal (jamais dans un fichier du
dépôt) ; sans elles, la base LOCALE (pnpm supabase start). Le script affiche la cible et demande de retaper son nom.`;

// Rend { action, eglise, courriel, prenom?, nom?, adresse? } ou { erreur } (un texte sans donnée saisie)
export function lireArguments(argv) {
  const [action, ...reste] = argv;
  if (!ACTIONS.includes(action)) return { erreur: "Action inconnue." };
  const valeurs = {};
  for (let i = 0; i < reste.length; i += 2) {
    const nom = reste[i];
    const valeur = reste[i + 1];
    if (!nom?.startsWith("--") || valeur === undefined || valeur.startsWith("--")) {
      return { erreur: `Argument mal formé (position ${i + 2}).` };
    }
    const cle = nom.slice(2);
    if (cle in valeurs) return { erreur: `Argument répété : --${cle}.` };
    valeurs[cle] = valeur.trim();
  }
  const attendus =
    action === "inviter-super-admin"
      ? ["eglise", "courriel", "prenom", "nom", "adresse"]
      : ["eglise", "courriel"];
  for (const cle of Object.keys(valeurs)) {
    if (!attendus.includes(cle)) return { erreur: `Argument inattendu : --${cle}.` };
  }
  for (const cle of attendus) {
    if (!valeurs[cle]) return { erreur: `Argument manquant : --${cle}.` };
  }
  if (!UUID.test(valeurs.eglise))
    return { erreur: "--eglise doit être l'identifiant (UUID) de l'église." };
  const courriel = valeurs.courriel.toLowerCase();
  if (!COURRIEL.test(courriel) || courriel.length > 254)
    return { erreur: "--courriel n'est pas une adresse valide." };
  const resultat = { action, eglise: valeurs.eglise.toLowerCase(), courriel };
  if (action === "inviter-super-admin") {
    for (const cle of ["prenom", "nom"]) {
      if (valeurs[cle].length > 100) return { erreur: `--${cle} : 100 caractères au plus.` };
    }
    const adresse = origineInvitation(valeurs.adresse);
    if (adresse === null) {
      return {
        erreur:
          "--adresse doit être l'adresse de la communauté, en https (ou http://….localhost en local), sans chemin.",
      };
    }
    Object.assign(resultat, { prenom: valeurs.prenom, nom: valeurs.nom, adresse });
  }
  return resultat;
}

// L'origine où la personne ouvrira l'invitation : https, ou http seulement pour localhost et *.localhost (essai local).
// Ni chemin, ni paramètres, ni identifiants : le lien est construit par le script.
export function origineInvitation(texte) {
  let url;
  try {
    url = new URL(texte);
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname.endsWith(".localhost");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== "/" && url.pathname !== "") return null;
  return url.origin;
}

export function lienInvitation(origine, jeton) {
  return `${origine}/admin/invitation?jeton=${jeton}`;
}

// Comme generateInvitationToken et hashInvitationToken (packages/core/src/invitations.ts) : 32 octets en base64url,
// et l'empreinte SHA-256 en hexadécimal. Le test vérifie que les deux donnent la même empreinte.
export function genererJeton() {
  return randomBytes(32).toString("base64url");
}

export function empreinteJeton(jeton) {
  return createHash("sha256").update(jeton, "utf8").digest("hex");
}

// La cible, telle qu'elle sera affichée et retapée : « local » ou le nom d'hôte de la base distante
export function nomDeCible(url) {
  const hote = new URL(url).hostname;
  return hote === "127.0.0.1" || hote === "localhost" ? "local" : hote;
}

// Les en-têtes d'un appel à l'API de la base avec la clé secrète (comme supabase-js)
export function entetes(cle) {
  return {
    apikey: cle,
    Authorization: `Bearer ${cle}`,
    "Content-Type": "application/json",
  };
}

// Le message d'une erreur de la base, sans rien de la requête : le code Postgres et son texte (écrit par nos fonctions)
export function messageErreurBase(statut, corps) {
  const code = typeof corps?.code === "string" ? corps.code : "";
  const texte = typeof corps?.message === "string" ? corps.message : "";
  if (code === "23505") return `Refusé par la base : ${texte}`;
  if (code === "P0002") return `Introuvable : ${texte}`;
  if (statut === 401 || statut === 403)
    return "Clé refusée : vérifiez SUPABASE_SECRET_KEY (clé secrète du bon projet).";
  return `Erreur de la base (HTTP ${statut}${code ? `, ${code}` : ""}).`;
}
