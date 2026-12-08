// Variables d'environnement : le code, apps/web/.env.example et docs/guides/ENVIRONNEMENTS.md disent la même chose (V01-16).
// Sans dépendance (règle 20). Fonctions pures ; le parcours des fichiers est dans le test.
//
// On vérifie :
//   1. toute variable lue par le code figure dans .env.example et dans le tableau du guide, sous le même nom ;
//   2. aucune variable NEXT_PUBLIC_ (envoyée dans le navigateur de tout le monde) ne porte un nom de secret (règle 3) ;
//   3. un secret reste VIDE dans .env.example.
// On ne lit JAMAIS .env.local : il contient les vraies valeurs.

const NOM = "[A-Z][A-Z0-9_]*[A-Z0-9]";

// Variables posées par la plateforme ou par nos scripts, jamais à remplir à la main. Chacune est justifiée.
export const VARIABLES_EXTERIEURES = new Map([
  ["NODE_ENV", "posée par Node et Next (development, production, test)"],
  ["VERCEL", "posée par Vercel sur ses machines"],
  ["VERCEL_ENV", "posée par Vercel (production, preview, development)"],
  [
    "NEXT_PUBLIC_VERCEL_ENV",
    "posée par Vercel pour le navigateur (variables système exposées à Next)",
  ],
  ["VERCEL_URL", "posée par Vercel : l'adresse de ce déploiement"],
  ["VERCEL_BRANCH_URL", "posée par Vercel : l'adresse de la branche"],
  ["VERCEL_PROJECT_PRODUCTION_URL", "posée par Vercel : le domaine de production du projet"],
  ["KAIRO_PASSERELLE", "posée par scripts/run-in-playwright.mjs dans le conteneur Docker"],
  [
    "CI",
    "posée par GitHub Actions (et transmise au conteneur Playwright) : la CI est plus stricte",
  ],
]);

// Variables NEXT_PUBLIC_ dont le nom ressemble à un secret, mais qui sont publiques PAR CONCEPTION.
// Ajouter un nom ici demande une justification en revue : c'est exactement l'erreur que ce contrôle doit attraper.
export const PUBLIQUES_PAR_CONCEPTION = new Map([
  [
    "NEXT_PUBLIC_POSTHOG_KEY",
    "clé de projet PostHog : faite pour être envoyée au navigateur, elle ne permet que d'écrire des événements",
  ],
]);

// Une ligne sans son commentaire. « https://x » n'est pas touché : il n'a pas d'espace avant « // ».
function sansCommentaire(ligne) {
  const texte = ligne.trim();
  if (texte.startsWith("//") || texte.startsWith("*") || texte.startsWith("/*")) return "";
  return ligne.replace(/\s\/\/.*$/, "");
}

// .env.example -> Map nom -> valeur. « # NOM=valeur » compte : c'est une variable FACULTATIVE documentée.
// Un commentaire ordinaire (« # Voir docs/… », « # SERVEUR SEULEMENT : … ») ne compte pas.
export function lireExemple(texte) {
  const variables = new Map();
  for (const ligne of texte.split("\n")) {
    const trouve = new RegExp(`^\\s*(?:#\\s*)?(${NOM})=(.*)$`).exec(ligne);
    if (trouve) variables.set(trouve[1], trouve[2].trim());
  }
  return variables;
}

// Le tableau du guide -> Set des noms de sa première colonne (« | `NOM` | … » ou « | `NOM` / `AUTRE` | … »).
// Un modèle comme `CELL_<RÉGION>_URL` n'est pas un nom : il est ignoré.
export function lireGuide(texte) {
  const noms = new Set();
  for (const ligne of texte.split("\n")) {
    const cellule = /^\|([^|]*)\|/.exec(ligne)?.[1];
    if (cellule === undefined) continue;
    for (const trouve of cellule.matchAll(new RegExp(`\`(${NOM})\``, "g"))) noms.add(trouve[1]);
  }
  return noms;
}

// Les variables lues par un fichier source. Trois formes :
//   process.env.NOM  et  env.NOM           (accès direct)
//   env["NOM"]                              (accès par chaîne)
//   readXxx(env, "NOM", "AUTRE")            (une fonction de lecture qui reçoit env et des noms, cf. packages/core/src/cells.ts)
// Une chaîne en majuscules ailleurs n'est PAS une variable : seuls les arguments qui suivent « env, » comptent.
// Les noms fabriqués (`CELL_${part}_URL`) ne se voient pas : ils sont documentés à la main dans .env.example.
export function variablesLues(texte) {
  const noms = new Set();
  const code = texte.split("\n").map(sansCommentaire).join("\n");

  for (const trouve of code.matchAll(new RegExp(`\\benv\\.(${NOM})\\b`, "g"))) noms.add(trouve[1]);
  for (const trouve of code.matchAll(new RegExp(`\\benv\\[\\s*["'\`](${NOM})["'\`]\\s*\\]`, "g")))
    noms.add(trouve[1]);

  for (const appel of code.matchAll(/\bread[A-Za-z]*\(\s*env\s*,([^)]*)\)/g)) {
    for (const trouve of appel[1].matchAll(new RegExp(`["'\`](${NOM})["'\`]`, "g")))
      noms.add(trouve[1]);
  }
  return noms;
}

// Un nom de secret : SECRET, PRIVATE, TOKEN, PASSWORD, ou une clé (_KEY) qui n'est ni PUBLISHABLE_KEY ni PUBLIC_KEY.
export function estNomDeSecret(nom) {
  if (/(^|_)(SECRET|PRIVATE|TOKEN|PASSWORD)(_|$)/.test(nom)) return true;
  return /_KEY$/.test(nom) && !/_(PUBLISHABLE|PUBLIC)_KEY$/.test(nom);
}

// Une variable envoyée au navigateur qui porte un nom de secret (règle 3)
export function estSecretExpose(nom) {
  return (
    nom.startsWith("NEXT_PUBLIC_") && estNomDeSecret(nom) && !PUBLIQUES_PAR_CONCEPTION.has(nom)
  );
}

// Compare tout. Renvoie une liste de problèmes, en français, SANS jamais citer une valeur.
export function verifier({ lues, exemple, guide }) {
  const problemes = [];

  for (const nom of [...lues].sort()) {
    if (VARIABLES_EXTERIEURES.has(nom)) continue;
    if (!exemple.has(nom))
      problemes.push(`${nom} est lue par le code mais absente de apps/web/.env.example`);
    if (!guide.has(nom))
      problemes.push(
        `${nom} est lue par le code mais absente du tableau de docs/guides/ENVIRONNEMENTS.md`,
      );
  }
  for (const nom of [...exemple.keys()].sort()) {
    if (!guide.has(nom))
      problemes.push(`${nom} est dans .env.example mais absente du tableau de ENVIRONNEMENTS.md`);
  }
  for (const nom of [...guide].sort()) {
    if (!exemple.has(nom))
      problemes.push(
        `${nom} est dans le tableau de ENVIRONNEMENTS.md mais absente de .env.example`,
      );
  }

  const tous = new Set([...lues, ...exemple.keys(), ...guide]);
  for (const nom of [...tous].sort()) {
    if (estSecretExpose(nom))
      problemes.push(`${nom} : nom de secret avec le préfixe NEXT_PUBLIC_ (règle 3)`);
  }
  for (const [nom, valeur] of exemple) {
    if (estNomDeSecret(nom) && !PUBLIQUES_PAR_CONCEPTION.has(nom) && valeur !== "") {
      problemes.push(`${nom} : un secret doit rester vide dans .env.example`);
    }
  }
  return problemes;
}
