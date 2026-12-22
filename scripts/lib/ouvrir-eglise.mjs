// Lots R1 et 36 · La logique du script d'ouverture d'une église (scripts/ouvrir-eglise.mjs), sans réseau ni base :
// lecture des arguments, thème et logo d'une nouvelle communauté, adresse de l'invitation, jeton et empreinte, cible.
// Testée par ouvrir-eglise.test.mjs.
//
// Jamais une clé, un jeton ou un courriel dans un message d'erreur : seulement ce qui ne va pas.
import { createHash, randomBytes } from "node:crypto";
import { ACTIONS_URGENCE, lireUrgence } from "./remplacement-urgence.mjs";

export const ACTIONS = [
  "creer-communaute",
  "changer-logo",
  "inviter-super-admin",
  "nommer-pasteur-principal",
  ...ACTIONS_URGENCE,
];

// La même liste que MODULE_KEYS (packages/core/src/modules.ts) et public.module_keys() : le test les compare.
export const MODULES = [
  "presences",
  "pastoral_care",
  "donations",
  "live",
  "announcements",
  "agenda",
  "birthdays",
  "streak",
];
// Les modules actifs à la création, comme les données de test : tout, sauf les anniversaires. Le super admin les
// change ensuite dans l'administration (Accès › Modules).
export const MODULES_PAR_DEFAUT = MODULES.filter((m) => m !== "birthdays");

// Même forme que les contraintes de la base (kairo.communities.slug, kairo.churches.slug, community_domains.host)
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HOTE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const COULEUR = /^#[0-9a-fA-F]{6}$/;
// Le compartiment « branding » (migration branding_bucket) : 1 Mio au plus, PNG, SVG ou WebP
export const LOGO_TAILLE_MAX = 1048576;
const TYPES_LOGO = { png: "image/png", svg: "image/svg+xml", webp: "image/webp" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Même forme que la contrainte de public.persons.email (en minuscules, sans espaces autour)
const COURRIEL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const AIDE = `Ouvrir une église (lots R1 et 36, décisions 19 et 21) : à lancer par l'équipe Kaïro, jamais par l'église.

  pnpm admin:ouvrir-eglise creer-communaute --communaute <slug> --nom-communaute <nom> --domaine <hôte> --eglise <slug>
      --nom-eglise <nom> --ville <ville> [--theme <fichier.json>] [--logo <fichier.png|svg|webp>] [--pays CA]
      [--fuseau America/Toronto] [--devise CAD] [--langue fr] [--modules presences,pastoral_care,...]
      Crée la communauté, son domaine, ses modules et sa PREMIÈRE église (aucune personne). Affiche les identifiants de
      la communauté et de l'église. Le thème : un objet JSON de rôles de couleur (exemple : scripts/themes).

  pnpm admin:ouvrir-eglise changer-logo --communaute <uuid> --logo <fichier.png|svg|webp>
      Remplace le logo d'une communauté (l'identifiant affiché par creer-communaute).

  pnpm admin:ouvrir-eglise inviter-super-admin --eglise <uuid> --courriel <adresse> --prenom <prénom> --nom <nom> --adresse <https://domaine-de-la-communauté>
      Crée l'invitation du PREMIER super admin et affiche son lien (une seule fois, valable 72 heures).
      Refusé si l'église a déjà un super admin : c'est lui qui invite les suivants.

  pnpm admin:ouvrir-eglise nommer-pasteur-principal --eglise <uuid> --courriel <adresse>
      Nomme le PREMIER pasteur principal : la personne doit déjà avoir une fiche dans la communauté (inscrite par le QR,
      ou créée par l'accueil). Refusé s'il existe déjà un pasteur principal : il transfère lui-même son rôle.

Remplacement d'urgence d'un pasteur principal ou d'un super admin qui n'est plus joignable (lot R8, décision 37) ;
procédure complète dans docs/guides/INCIDENT.md. --operateur : le nom de l'opérateur Kaïro qui agit (journalisé).

  pnpm admin:ouvrir-eglise ajouter-contact-confiance --eglise <uuid> --courriel <adresse> --note <qui est-ce> --operateur <nom>
  pnpm admin:ouvrir-eglise retirer-contact-confiance --contact <uuid> --operateur <nom>
      Les contacts de confiance : au moins deux membres de l'église, désignés par écrit par l'église, à l'avance.

  pnpm admin:ouvrir-eglise etat-urgence --eglise <uuid>
      Les contacts à appeler (avec leurs coordonnées) et les demandes de l'église.

  pnpm admin:ouvrir-eglise demander-remplacement --eglise <uuid> --role pasteur-principal|super-admin --sortant <adresse>
      --entrant <adresse> --motif <texte> --operateur <nom>
      Enregistre la demande (applicable 72 heures plus tard) et avertit l'église par courriel.

  pnpm admin:ouvrir-eglise confirmer-remplacement --demande <uuid> --contact <uuid> --canal telephone|en_personne|visio --operateur <nom>
      La confirmation d'un contact de confiance, par un AUTRE opérateur que celui qui a demandé.

  pnpm admin:ouvrir-eglise annuler-remplacement --demande <uuid> --motif <texte> --operateur <nom>
  pnpm admin:ouvrir-eglise appliquer-remplacement --demande <uuid> --operateur <nom>
      Annule (et avertit), ou applique après 72 heures et la confirmation (et avertit ; liste les accès à revoir).

La base visée : NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY dans l'environnement du terminal (jamais dans un fichier du
dépôt) ; sans elles, la base LOCALE (pnpm supabase start). Le script affiche la cible et demande de retaper son nom.`;

// Rend { action, eglise, courriel, prenom?, nom?, adresse? }, ou pour creer-communaute la demande de création (voir
// lireCreation), ou { erreur } (un texte sans donnée saisie)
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
  if (action === "creer-communaute") return lireCreation(valeurs);
  if (action === "changer-logo") return lireChangementLogo(valeurs);
  if (ACTIONS_URGENCE.includes(action)) return lireUrgence(action, valeurs);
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

// changer-logo : { action, communaute (uuid), logo (chemin du fichier) }
function lireChangementLogo(valeurs) {
  for (const cle of Object.keys(valeurs)) {
    if (!["communaute", "logo"].includes(cle)) return { erreur: `Argument inattendu : --${cle}.` };
  }
  for (const cle of ["communaute", "logo"]) {
    if (!valeurs[cle]) return { erreur: `Argument manquant : --${cle}.` };
  }
  if (!UUID.test(valeurs.communaute))
    return { erreur: "--communaute doit être l'identifiant (UUID) de la communauté." };
  return {
    action: "changer-logo",
    communaute: valeurs.communaute.toLowerCase(),
    logo: valeurs.logo,
  };
}

// creer-communaute : { action, communaute, nomCommunaute, domaine, eglise, nomEglise, ville, pays, fuseau, devise,
// langue, modules, theme?, logo? }. theme et logo sont des chemins de fichiers, lus par le script.
function lireCreation(valeurs) {
  const obligatoires = ["communaute", "nom-communaute", "domaine", "eglise", "nom-eglise", "ville"];
  const facultatifs = ["theme", "logo", "pays", "fuseau", "devise", "langue", "modules"];
  for (const cle of Object.keys(valeurs)) {
    if (!obligatoires.includes(cle) && !facultatifs.includes(cle))
      return { erreur: `Argument inattendu : --${cle}.` };
  }
  if (!valeurs.communaute) return { erreur: "Argument manquant : --communaute." };
  if (!SLUG.test(valeurs.communaute))
    return {
      erreur: "--communaute : des minuscules, des chiffres et des tirets (ex. : vasesdhonneur).",
    };
  for (const cle of obligatoires) {
    if (!valeurs[cle]) return { erreur: `Argument manquant : --${cle}.` };
  }
  if (!SLUG.test(valeurs.eglise))
    return {
      erreur: "--eglise : des minuscules, des chiffres et des tirets (ex. : saint-hyacinthe).",
    };
  const domaine = valeurs.domaine.toLowerCase();
  if (!HOTE.test(domaine) || domaine.length > 253)
    return {
      erreur:
        "--domaine : un nom d'hôte seul, sans https:// ni chemin (ex. : vasesdhonneur.exemple.com).",
    };
  for (const cle of ["nom-communaute", "nom-eglise", "ville"]) {
    if (valeurs[cle].length > 100) return { erreur: `--${cle} : 100 caractères au plus.` };
  }
  const pays = valeurs.pays ?? "CA";
  if (!/^[A-Z]{2}$/.test(pays))
    return { erreur: "--pays : le code à deux lettres majuscules (ex. : CA)." };
  const devise = valeurs.devise ?? "CAD";
  if (!/^[A-Z]{3}$/.test(devise))
    return { erreur: "--devise : le code à trois lettres majuscules (ex. : CAD)." };
  const langue = valeurs.langue ?? "fr";
  if (!["fr", "en", "es"].includes(langue)) return { erreur: "--langue : fr, en ou es." };
  const fuseau = valeurs.fuseau ?? "America/Toronto";
  if (!Intl.supportedValuesOf("timeZone").includes(fuseau))
    return { erreur: "--fuseau : un fuseau horaire IANA (ex. : America/Toronto)." };
  const modules = valeurs.modules
    ? valeurs.modules
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
    : MODULES_PAR_DEFAUT;
  if (modules.some((m) => !MODULES.includes(m)))
    return { erreur: `--modules : parmi ${MODULES.join(", ")}, séparés par des virgules.` };
  if (modules.includes("streak") && !modules.includes("presences"))
    return {
      erreur: "--modules : la série de présences (streak) demande les présences (presences).",
    };
  const resultat = {
    action: "creer-communaute",
    communaute: valeurs.communaute,
    nomCommunaute: valeurs["nom-communaute"],
    domaine,
    eglise: valeurs.eglise,
    nomEglise: valeurs["nom-eglise"],
    ville: valeurs.ville,
    pays,
    fuseau,
    devise,
    langue,
    modules: [...new Set(modules)],
  };
  if (valeurs.theme) resultat.theme = valeurs.theme;
  if (valeurs.logo) resultat.logo = valeurs.logo;
  return resultat;
}

// Le thème lu dans un fichier JSON : un objet dont chaque valeur est un texte (la base vérifie les rôles et les
// couleurs, kairo.is_valid_theme). La couleur principale (« brand-primary ») va dans sa colonne, primary_color : la base
// refuse qu'elle soit aux deux endroits. Rend { couleurPrincipale, theme } ou { erreur }.
export function preparerTheme(objet) {
  if (objet === null || typeof objet !== "object" || Array.isArray(objet))
    return { erreur: "Le thème doit être un objet JSON." };
  const theme = {};
  for (const [cle, valeur] of Object.entries(objet)) {
    if (typeof valeur !== "string")
      return { erreur: `Thème : la valeur de « ${cle} » doit être un texte.` };
    theme[cle] = valeur;
  }
  const couleurPrincipale = theme["brand-primary"] ?? null;
  delete theme["brand-primary"];
  if (couleurPrincipale !== null && !COULEUR.test(couleurPrincipale))
    return { erreur: "Thème : brand-primary doit être une couleur #rrggbb." };
  return { couleurPrincipale, theme };
}

// Le logo : son extension décide de son type (comme le compartiment « branding ») ; 1 Mio au plus.
// Rend { extension, type } ou { erreur }.
export function typeLogo(chemin, taille) {
  const extension = chemin.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  if (!(extension in TYPES_LOGO)) return { erreur: "--logo : un fichier .png, .svg ou .webp." };
  if (taille > LOGO_TAILLE_MAX) return { erreur: "--logo : 1 Mio au plus." };
  if (taille === 0) return { erreur: "--logo : le fichier est vide." };
  return { extension, type: TYPES_LOGO[extension] };
}

// Le chemin du logo dans le compartiment « branding » : la seule forme acceptée par set_community_logo
export function cheminLogo(communaute, extension) {
  return `communities/${communaute}/logo.${extension}`;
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
  if (code === "23514") return `Refusé par la base : ${texte}`;
  // 42501 en 403 : la clé est reconnue (service_role), mais ce rôle n'a pas le droit (GRANT) sur la table ou la
  // fonction. Ce n'est PAS la clé. (En 401, la requête est passée en anonyme : la clé n'a pas été reconnue.)
  if (code === "42501" && statut === 403)
    return "Droit manquant dans la base : la clé est acceptée, mais elle n'a pas accès à cette table ou fonction (GRANT). Vérifiez que les migrations de ce projet sont à jour.";
  // La fonction n'existe pas (encore) dans cette base : migration non appliquée
  if (code === "PGRST202" || code === "42883")
    return "Fonction absente de la base : les migrations de ce projet ne sont pas à jour.";
  if (statut === 401 || statut === 403)
    return "Clé refusée : vérifiez SUPABASE_SECRET_KEY (clé secrète du bon projet).";
  return `Erreur de la base (HTTP ${statut}${code ? `, ${code}` : ""}).`;
}
