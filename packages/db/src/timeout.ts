// ---------------------------------------------------------------------------
// Délai maximal sur les appels à Supabase (V01-22).
//
// Sans délai, une base qui ne répond pas fait attendre le proxy et les pages SANS FIN : la personne ne voit jamais
// la page 503, seulement un écran blanc. Avec un délai, l'appel est abandonné et devient une erreur, que
// getCommunityByHost traduit en « indisponible » (503), jamais en « adresse inconnue ».
//
// AUCUNE NOUVELLE TENTATIVE AUTOMATIQUE (décision du 9 novembre 2026). Un appel qui expire a pu s'exécuter
// quand même du côté de la base : le relancer peut le faire deux fois. Sans danger pour une lecture, mais
// une écriture (un don, une présence) pourrait être enregistrée en double. On abandonne, on le dit, on ne relance pas.
// ---------------------------------------------------------------------------

// Le « fetch » dont on a besoin. Ce paquet n'a pas les types du DOM, et celui de supabase-js se résout ici en
// « any » : on décrit donc nous-mêmes le strict nécessaire (une réponse avec un code de statut, une annulation facultative).
type Init = { signal?: unknown } & Record<string, unknown>;
export type Fetch = (entree: unknown, init?: Init) => Promise<{ status: number }>;

export const DEFAULT_TIMEOUT_MS = 3000;
// Seuil par défaut d'un appel « lent ». Réglable par SUPABASE_SLOW_CALL_MS (voir slowCallThreshold).
export const SLOW_CALL_MS = 1000;
// Bornes de SUPABASE_SLOW_CALL_MS. 0 journalise TOUS les appels (mode mesure).
export const SLOW_CALL_MIN_MS = 0;
export const SLOW_CALL_MAX_MS = 30000;

// Comment l'appel s'est terminé
export type CallOutcome = "ok" | "timeout" | "aborted" | "error";

// Ce qu'on écrit dans le journal : l'hôte, le chemin NETTOYÉ, la méthode, la durée, l'issue.
// JAMAIS la chaîne de requête (?…), le fragment, les en-têtes, le corps ni la clé ; dans le chemin, tout segment qui
// ressemble à un identifiant ou à un courriel devient « :id » (voir cheminDe).
export type SlowCallLog = {
  evenement: "supabase.appel_lent";
  hote: string;
  chemin: string;
  methode: string | null;
  duree_ms: number;
  issue: CallOutcome;
  statut: number | null;
  delai_ms: number;
};

// Signalé UNE SEULE FOIS par processus quand SUPABASE_SLOW_CALL_MS est invalide. Le NOM de la variable, jamais sa valeur.
export type InvalidThresholdLog = {
  evenement: "supabase.seuil_invalide";
  variable: "SUPABASE_SLOW_CALL_MS";
  seuil_ms: number;
};

export type Env = Record<string, string | undefined>;

export type TimeoutOptions = {
  timeoutMs: number;
  // Appelée pour un appel plus long que slowMs, ou qui a expiré. Par défaut : un console.warn d'une ligne de JSON.
  log?: (entree: SlowCallLog) => void;
  // Seuil d'un appel lent. Absent : lu dans SUPABASE_SLOW_CALL_MS (1000 ms si elle est absente ou invalide).
  slowMs?: number;
  now?: () => number;
  // L'environnement où lire SUPABASE_SLOW_CALL_MS (les tests s'en servent). Par défaut : process.env.
  env?: Env;
  // Le signalement d'un seuil invalide. Par défaut : un console.warn d'une ligne de JSON.
  warn?: (entree: InvalidThresholdLog) => void;
};

// Ce paquet n'a ni les types du DOM ni ceux de Node : on déclare ici le peu dont il a besoin
type Signal = { aborted: boolean; reason?: unknown };
const globale = globalThis as unknown as {
  AbortSignal: { timeout(ms: number): Signal; any(signaux: Signal[]): Signal };
  URL: new (adresse: string) => { host: string; pathname: string };
  console?: { warn(...arguments_: unknown[]): void };
  process?: { env?: Env };
};

export function assertValidTimeout(timeoutMs: number): void {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new Error("Le délai maximal doit être un nombre entier de millisecondes, d'au moins 1");
  }
}

// Lecture de SUPABASE_SLOW_CALL_MS. Fonction PURE : elle ne journalise rien, elle dit seulement si la valeur est valide.
// Chiffres seulement (« 250 », jamais « 250ms », « -1 » ni « 1.5 »), de 0 à 30000. Absente : 1000, sans signalement.
export function slowCallThreshold(env: Env): { slowMs: number; invalide: boolean } {
  const brut = env.SUPABASE_SLOW_CALL_MS;
  if (brut === undefined) return { slowMs: SLOW_CALL_MS, invalide: false };
  if (!/^\d+$/.test(brut)) return { slowMs: SLOW_CALL_MS, invalide: true };
  const lu = Number(brut);
  if (lu < SLOW_CALL_MIN_MS || lu > SLOW_CALL_MAX_MS) {
    return { slowMs: SLOW_CALL_MS, invalide: true };
  }
  return { slowMs: lu, invalide: false };
}

// Un seuil invalide n'est signalé qu'une fois par processus : sinon, chaque client créé écrirait la même ligne.
let seuilInvalideSignale = false;

function seuilDepuis(env: Env, warn: (entree: InvalidThresholdLog) => void): number {
  const { slowMs, invalide } = slowCallThreshold(env);
  if (invalide && !seuilInvalideSignale) {
    seuilInvalideSignale = true;
    warn({
      evenement: "supabase.seuil_invalide",
      variable: "SUPABASE_SLOW_CALL_MS",
      seuil_ms: slowMs,
    });
  }
  return slowMs;
}

// L'adresse appelée, qu'on reçoive une chaîne, une URL ou une requête
function adresseDe(entree: unknown): string {
  return typeof entree === "string" ? entree : ((entree as { url?: string }).url ?? String(entree));
}

// L'hôte de l'adresse appelée (« 127.0.0.1:54321 »), et rien d'autre
function hoteDe(entree: unknown): string {
  try {
    return new globale.URL(adresseDe(entree)).host;
  } catch {
    return "inconnu";
  }
}

// Un segment qui pourrait désigner une personne ou une ligne précise : un UUID (même collé à une extension, comme
// « <uuid>.png »), une suite de chiffres, un courriel (« @ »), tout segment encodé (« % » : « %40 », « %20 »…), ou un
// jeton opaque (voir estJeton).
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
function estIdentifiant(segment: string): boolean {
  return (
    UUID.test(segment) ||
    /^\d+$/.test(segment) ||
    segment.includes("@") ||
    segment.includes("%") ||
    estJeton(segment)
  );
}

// Un jeton opaque : 20 caractères ou plus, faits seulement de [A-Za-z0-9_-], qui mêlent chiffres et lettres, ou
// majuscules et minuscules. Un nom SQL (minuscules et « _ » seulement, comme « my_account_deletion_blockers ») n'en
// est JAMAIS un : les noms de tables et de fonctions restent lisibles dans le journal.
const LONGUEUR_JETON = 20;
function estJeton(segment: string): boolean {
  if (segment.length < LONGUEUR_JETON || !/^[A-Za-z0-9_-]+$/.test(segment)) return false;
  if (/^[a-z_]+$/.test(segment)) return false;
  const chiffreEtLettre = /\d/.test(segment) && /[A-Za-z]/.test(segment);
  const casseMelee = /[a-z]/.test(segment) && /[A-Z]/.test(segment);
  return chiffreEtLettre || casseMelee;
}

// Sous « /storage/v1/object/ », le dernier segment est un nom de fichier : il peut nommer une personne. Toujours masqué.
const STOCKAGE = "/storage/v1/object/";

// Le chemin de l'adresse appelée (« /rest/v1/rpc/my_streak »), SANS hôte, chaîne de requête ni fragment, où chaque
// segment d'identifiant devient « :id ». Une adresse illisible donne « inconnu », sans planter.
function cheminDe(entree: unknown): string {
  try {
    const chemin = new globale.URL(adresseDe(entree)).pathname;
    const segments = chemin
      .split("/")
      .map((segment) => (estIdentifiant(segment) ? ":id" : segment));
    const dernier = segments.length - 1;
    if (
      chemin.startsWith(STOCKAGE) &&
      chemin.length > STOCKAGE.length &&
      segments[dernier] !== ""
    ) {
      segments[dernier] = ":id";
    }
    return segments.join("/");
  } catch {
    return "inconnu";
  }
}

// La méthode HTTP (« GET », « POST »…), prise dans les options puis dans la requête ; null si on ne la connaît pas
function methodeDe(entree: unknown, init?: Init): string | null {
  const brute = init?.method ?? (entree as { method?: unknown } | null)?.method;
  return typeof brute === "string" && /^[A-Za-z]+$/.test(brute) ? brute.toUpperCase() : null;
}

function journalParDefaut(entree: SlowCallLog | InvalidThresholdLog): void {
  globale.console?.warn(JSON.stringify(entree));
}

export function fetchWithTimeout(base: Fetch, options: TimeoutOptions): Fetch {
  const { timeoutMs, log = journalParDefaut, now = Date.now, warn = journalParDefaut } = options;
  assertValidTimeout(timeoutMs);
  const slowMs = options.slowMs ?? seuilDepuis(options.env ?? globale.process?.env ?? {}, warn);

  const enveloppe: Fetch = async (entree, init) => {
    const debut = now();
    // Deux raisons d'abandonner : le délai, ou l'annulation demandée par l'appelant. On les combine : si on
    // ignorait celle de l'appelant, une annulation légitime ne servirait plus à rien.
    const signauxAppelant = init?.signal ? [init.signal as unknown as Signal] : [];
    const signal = globale.AbortSignal.any([
      globale.AbortSignal.timeout(timeoutMs),
      ...signauxAppelant,
    ]);

    let issue: CallOutcome = "ok";
    let statut: number | null = null;
    try {
      const reponse = await base(entree, {
        ...init,
        signal,
      });
      statut = reponse.status;
      return reponse;
    } catch (erreur) {
      if ((erreur as { name?: string })?.name === "TimeoutError") issue = "timeout";
      else if (signauxAppelant[0]?.aborted) issue = "aborted";
      else issue = "error";
      throw erreur;
    } finally {
      const duree = Math.round(now() - debut);
      if (duree >= slowMs || issue === "timeout") {
        log({
          evenement: "supabase.appel_lent",
          hote: hoteDe(entree),
          chemin: cheminDe(entree),
          methode: methodeDe(entree, init),
          duree_ms: duree,
          issue,
          statut,
          delai_ms: timeoutMs,
        });
      }
    }
  };
  return enveloppe;
}
