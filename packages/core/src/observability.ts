// ---------------------------------------------------------------------------
// Réduction des données envoyées à Sentry (V01-15, décision 22).
//
// Sentry est en région EUROPE (pas de région canadienne) : tout ce qui lui part quitte le Canada. On envoie donc le
// MINIMUM, et on retire le reste AVANT l'envoi. Quatre règles :
//   1. Aucune donnée « par défaut » : pas d'adresse IP, pas d'utilisateur (sendDefaultPii: false, et `user` retiré) ;
//   2. Ni cookies, ni en-têtes, ni corps de requête, ni paramètres d'adresse (?…, #…) : un jeton de QR ou un courriel
//      peuvent s'y trouver ;
//   3. Les textes (messages d'erreur, fil d'Ariane) sont filtrés : courriels, numéros de téléphone, jetons, clés ;
//   4. Seuls les identifiants UUID de la communauté et de l'église PEUVENT accompagner une erreur, jamais une personne
//      (liste fermée d'étiquettes, valeur vérifiée). Aucun code ne les pose encore : l'hôte de la requête, conservé, identifie
//      déjà la communauté (essai du 9 novembre 2026 : les erreurs de rendu n'ont pas l'étiquette posée par le layout).
//
// LIMITE, dite franchement : un NOM de personne dans un message d'erreur ne se reconnaît pas avec une expression
// régulière. La vraie protection est de ne JAMAIS mettre un nom, un courriel ou un numéro dans un message d'erreur
// ou dans une valeur de journal (règle de code, à relire en revue).
//
// Ce fichier ne dépend pas du SDK de Sentry : des fonctions pures sur des objets, donc testables sans réseau.
// ---------------------------------------------------------------------------

type Objet = Record<string, unknown>;

const estObjet = (valeur: unknown): valeur is Objet =>
  typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Les seules étiquettes d'identification permises, et elles doivent contenir un UUID
export const SENTRY_IDENTITY_TAGS = ["community_id", "church_id"] as const;

// Étiquettes techniques que le SDK pose lui-même, sans rapport avec une personne
const TECHNICAL_TAGS = new Set([
  "runtime",
  "runtime.name",
  "handled",
  "mechanism",
  "level",
  "transaction",
  "browser",
  "browser.name",
  "os",
  "os.name",
  "release",
  "environment",
]);

// Contextes techniques conservés (navigateur, système, version d'exécution, lien avec la trace)
const TECHNICAL_CONTEXTS = new Set(["browser", "os", "runtime", "trace"]);

// ---- Les textes ------------------------------------------------------------------------------------------------

const MOTIFS: readonly (readonly [RegExp, string])[] = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[courriel]"],
  [/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, "[jeton]"], // jeton JWT (session Supabase)
  [/Bearer\s+\S+/gi, "Bearer [jeton]"],
  [/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, "[clé]"], // clés Supabase
  [/\+?\d[\d\s().-]{7,}\d/g, "[numéro]"], // numéro de téléphone (huit chiffres et plus, avec séparateurs)
];

// Un UUID n'est pas un numéro de téléphone : on le met de côté, on filtre le reste, puis on le remet tel quel
const UUID_DANS_TEXTE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;

export function scrubText(texte: string): string {
  // split avec un groupe de capture : les éléments de rang impair sont les UUID, qu'on ne touche pas
  return texte
    .split(UUID_DANS_TEXTE)
    .map((morceau, rang) =>
      rang % 2 === 1
        ? morceau
        : MOTIFS.reduce(
            (resultat, [motif, remplacement]) => resultat.replace(motif, remplacement),
            morceau,
          ),
    )
    .join("");
}

// Une adresse sans ses paramètres (« ?… ») ni son ancre (« #… »). Une adresse relative est coupée de la même façon.
export function scrubUrl(adresse: string): string {
  const fin = adresse.search(/[?#]/);
  const sansParametres = fin === -1 ? adresse : adresse.slice(0, fin);
  return scrubText(sansParametres);
}

// ---- Le fil d'Ariane ------------------------------------------------------------------------------------------

// Ce qu'on garde d'un pas du fil d'Ariane : sa sorte, sa date, une adresse sans paramètres, une méthode, un code
const DONNEES_GARDEES = ["url", "method", "status_code", "from", "to"] as const;

export function scrubBreadcrumb<T extends object>(source: T): T | null {
  const pas = source as Objet; // les types du SDK sont des interfaces, sans signature d'index
  const categorie = typeof pas.category === "string" ? pas.category : "";
  // Les messages de console et les clics (sélecteurs, textes) peuvent contenir n'importe quoi : on les abandonne
  if (categorie === "console" || categorie.startsWith("ui.")) return null;

  const propre: Objet = { ...pas };
  if (typeof propre.message === "string") propre.message = scrubText(propre.message);
  if (estObjet(propre.data)) {
    const gardees: Objet = {};
    for (const cle of DONNEES_GARDEES) {
      const valeur = propre.data[cle];
      if (typeof valeur === "string") gardees[cle] = scrubUrl(valeur);
      else if (typeof valeur === "number") gardees[cle] = valeur;
    }
    propre.data = gardees;
  }
  return propre as T;
}

// ---- L'événement ----------------------------------------------------------------------------------------------

function scrubException(exception: unknown): unknown {
  if (!estObjet(exception) || !Array.isArray(exception.values)) return exception;
  return {
    ...exception,
    values: exception.values.map((valeur) => {
      if (!estObjet(valeur)) return valeur;
      const propre: Objet = { ...valeur };
      if (typeof propre.value === "string") propre.value = scrubText(propre.value);
      if (estObjet(propre.stacktrace) && Array.isArray(propre.stacktrace.frames)) {
        // Les variables locales d'une fonction peuvent contenir n'importe quelle donnée : on ne les envoie jamais
        propre.stacktrace = {
          ...propre.stacktrace,
          frames: propre.stacktrace.frames.map((cadre) => {
            if (!estObjet(cadre)) return cadre;
            return Object.fromEntries(Object.entries(cadre).filter(([cle]) => cle !== "vars"));
          }),
        };
      }
      return propre;
    }),
  };
}

function scrubRequest(requete: unknown): Objet | undefined {
  if (!estObjet(requete)) return undefined;
  // On ne garde que la méthode et l'adresse sans paramètres. Ni cookies, ni en-têtes, ni corps, ni paramètres, ni env.
  const propre: Objet = {};
  if (typeof requete.method === "string") propre.method = requete.method;
  if (typeof requete.url === "string") propre.url = scrubUrl(requete.url);
  return propre;
}

function scrubTags(etiquettes: unknown): Objet | undefined {
  if (!estObjet(etiquettes)) return undefined;
  const gardees: Objet = {};
  for (const [cle, valeur] of Object.entries(etiquettes)) {
    if ((SENTRY_IDENTITY_TAGS as readonly string[]).includes(cle)) {
      if (typeof valeur === "string" && UUID_RE.test(valeur)) gardees[cle] = valeur;
    } else if (TECHNICAL_TAGS.has(cle) && typeof valeur === "string") {
      gardees[cle] = scrubText(valeur);
    }
  }
  return gardees;
}

function scrubContexts(contextes: unknown): Objet | undefined {
  if (!estObjet(contextes)) return undefined;
  return Object.fromEntries(
    Object.entries(contextes).filter(([cle]) => TECHNICAL_CONTEXTS.has(cle)),
  );
}

// L'événement à envoyer à Sentry. Renvoie un objet NEUF : l'événement reçu n'est pas modifié.
export function scrubEvent<T extends object>(source: T): T {
  const evenement = source as Objet; // les types du SDK sont des interfaces, sans signature d'index
  // Tout ce qu'on ne recopie pas explicitement ci-dessous est supprimé : `user`, `extra`, `server_name`, `modules`...
  const propre: Objet = {};
  for (const cle of [
    "event_id",
    "timestamp",
    "platform",
    "level",
    "release",
    "environment",
    "sdk",
    "type",
    "dist",
  ]) {
    if (cle in evenement) propre[cle] = evenement[cle];
  }
  if (typeof evenement.message === "string") propre.message = scrubText(evenement.message);
  if (typeof evenement.transaction === "string")
    propre.transaction = scrubText(evenement.transaction);
  if ("exception" in evenement) propre.exception = scrubException(evenement.exception);

  const requete = scrubRequest(evenement.request);
  if (requete !== undefined) propre.request = requete;
  const etiquettes = scrubTags(evenement.tags);
  if (etiquettes !== undefined) propre.tags = etiquettes;
  const contextes = scrubContexts(evenement.contexts);
  if (contextes !== undefined) propre.contexts = contextes;

  if (Array.isArray(evenement.breadcrumbs)) {
    propre.breadcrumbs = evenement.breadcrumbs
      .map((pas) => (estObjet(pas) ? scrubBreadcrumb(pas) : null))
      .filter((pas) => pas !== null);
  }
  return propre as T;
}
