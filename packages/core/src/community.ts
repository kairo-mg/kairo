import { z } from "zod";
import { getControlPlane } from "./cells";
import {
  toCommunity,
  themeRowSchema,
  themeRowsSchema,
  type Community,
  type ThemeRow,
} from "./schemas/community";
import { normalizeHost } from "./schemas/host";

// ---------------------------------------------------------------------------
// getCommunityByHost : de l'adresse que la personne a tapée à la communauté (décision 4).
//
// Le résultat est une UNION à trois cas, pas « communauté ou null » :
//   found   -> la communauté existe et elle est active ;
//   unknown -> l'adresse n'est celle d'aucune communauté active (page « Adresse inconnue ») ;
//   error   -> la base n'a pas répondu comme prévu (page 503). Une panne ne doit JAMAIS ressembler à
//              « Adresse inconnue », sinon une coupure de base afficherait que l'église n'existe pas.
//
// Lot P1 (hors plan, mesures du 25 novembre 2026) : sur Vercel, le proxy et les pages tournent dans des processus
// séparés, donc le cache en mémoire ne servait presque jamais (72 appels à get_community_theme pour 77 lectures de
// « persons »), et un appel lent dans une rafale dépassait le délai : page 503 servie à tort. Deux ajouts :
//   1. un CACHE PARTAGÉ facultatif (le Runtime Cache de Vercel, branché par apps/web) entre toutes les instances
//      d'une région : une seule recherche par domaine et par minute ;
//   2. la DERNIÈRE RÉPONSE POSITIVE CONNUE, servie si la base échoue (10 minutes au plus). Jamais une réponse
//      « inconnu », jamais une communauté que la base vient de dire inconnue ou désactivée.
// ---------------------------------------------------------------------------

export type CommunityLookup =
  { status: "found"; community: Community } | { status: "unknown" } | { status: "error" };

// Va chercher les lignes brutes pour un hôte déjà nettoyé. Elle lève une erreur si la base échoue.
export type FetchTheme = (host: string) => Promise<unknown>;

// Le cache partagé, réduit à ce dont on a besoin. Aucune dépendance à Vercel ici : packages/core est aussi importé
// par des composants du navigateur. ttl en SECONDES (comme le Runtime Cache).
export type SharedCommunityCache = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, options: { ttl: number }): Promise<void>;
  delete(key: string): Promise<void>;
};

export type ResolverOptions = {
  fetchTheme: FetchTheme;
  // Combien de temps une communauté trouvée est « fraîche » (une communauté change très rarement)
  ttlMs?: number;
  // Combien de temps on garde « domaine inconnu » : plus court, pour qu'une communauté nouvellement créée
  // devienne joignable vite. Jamais partagé, jamais servi en cas de panne.
  unknownTtlMs?: number;
  // Combien de temps APRÈS sa fraîcheur une communauté trouvée peut encore être servie si la base échoue
  staleMaxMs?: number;
  // Nombre maximal d'hôtes gardés en mémoire
  maxEntries?: number;
  // Le cache partagé entre instances (facultatif : absent en local, en CI et dans les tests qui ne le donnent pas)
  shared?: SharedCommunityCache;
  // Au-delà de ce délai, une lecture ou une écriture du cache partagé est abandonnée : on fait comme s'il était vide
  sharedTimeoutMs?: number;
  // L'horloge, remplaçable dans les tests
  now?: () => number;
  // Appelée quand la base échoue (journal, Sentry plus tard)
  onError?: (error: unknown) => void;
  // Appelée quand on sert la dernière valeur connue à cause d'une panne
  onStale?: (host: string) => void;
};

// Ce qui est écrit dans le cache partagé. Le domaine est RÉÉCRIT dans la valeur et revérifié à la lecture : une clé
// mal formée ou une collision ne peut jamais servir la communauté d'un domaine à un autre. La ligne brute est
// revalidée par le même schéma que la réponse de la base.
const SHARED_VERSION = 1;
const sharedEntrySchema = z.object({
  v: z.literal(SHARED_VERSION),
  host: z.string(),
  row: themeRowSchema,
  freshUntil: z.number().finite(),
});

export function sharedCommunityKey(host: string): string {
  return `communaute:v${SHARED_VERSION}:${host}`;
}

type Found = Extract<CommunityLookup, { status: "found" }>;
type Cached = {
  value: Exclude<CommunityLookup, { status: "error" }>;
  freshUntil: number;
  // Jusqu'à quand la valeur peut encore servir en cas de panne (égal à freshUntil pour « inconnu »)
  staleUntil: number;
};

// Ce paquet n'a ni les types de Node ni ceux du DOM (voir community.integration.test.ts) : on déclare les deux minuteries.
const minuteries = globalThis as unknown as {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
};

// Une promesse qui abandonne au bout de ms (résout undefined) : le cache partagé ne doit jamais ralentir une page
function withTimeout<T>(work: () => Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise<T | undefined>((resolve) => {
    const timer = minuteries.setTimeout(() => resolve(undefined), ms);
    let promise: Promise<T>;
    try {
      promise = work();
    } catch {
      minuteries.clearTimeout(timer);
      resolve(undefined);
      return;
    }
    promise.then(
      (value) => {
        minuteries.clearTimeout(timer);
        resolve(value);
      },
      () => {
        minuteries.clearTimeout(timer);
        resolve(undefined);
      },
    );
  });
}

function safely(callback: (() => void) | undefined): void {
  try {
    callback?.();
  } catch {
    // Un journal qui plante ne doit pas faire planter la recherche
  }
}

export function createCommunityResolver(
  options: ResolverOptions,
): (rawHost: unknown) => Promise<CommunityLookup> {
  const {
    fetchTheme,
    ttlMs = 60_000,
    unknownTtlMs = 10_000,
    staleMaxMs = 600_000,
    maxEntries = 500,
    shared,
    sharedTimeoutMs = 200,
    now = Date.now,
    onError,
    onStale,
  } = options;

  // La Map garde l'ordre d'insertion : le premier élément est le moins récemment utilisé
  const cache = new Map<string, Cached>();
  // Requêtes en cours : deux appels simultanés pour le même hôte ne font qu'une seule requête
  const inflight = new Map<string, Promise<CommunityLookup>>();

  function remember(host: string, entry: Cached): void {
    cache.delete(host);
    cache.set(host, entry);
    while (cache.size > maxEntries) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  function rememberFound(host: string, row: ThemeRow, freshUntil: number): Found {
    const value: Found = { status: "found", community: toCommunity(row) };
    remember(host, { value, freshUntil, staleUntil: freshUntil + staleMaxMs });
    return value;
  }

  // Lit le cache partagé. Tout ce qui n'est pas une entrée valide POUR CE DOMAINE vaut « rien ».
  async function readShared(host: string): Promise<z.infer<typeof sharedEntrySchema> | null> {
    if (!shared) return null;
    const raw = await withTimeout(() => shared.get(sharedCommunityKey(host)), sharedTimeoutMs);
    const parsed = sharedEntrySchema.safeParse(raw);
    if (!parsed.success || parsed.data.host !== host) return null;
    return parsed.data;
  }

  async function writeShared(host: string, row: ThemeRow, freshUntil: number): Promise<void> {
    if (!shared) return;
    const entry = { v: SHARED_VERSION, host, row, freshUntil };
    const ttl = Math.ceil((ttlMs + staleMaxMs) / 1000);
    await withTimeout(() => shared.set(sharedCommunityKey(host), entry, { ttl }), sharedTimeoutMs);
  }

  async function forgetShared(host: string): Promise<void> {
    if (!shared) return;
    await withTimeout(() => shared.delete(sharedCommunityKey(host)), sharedTimeoutMs);
  }

  async function lookup(host: string, memoryStale: Cached | undefined): Promise<CommunityLookup> {
    // 1. Le cache partagé : une valeur fraîche évite la base ; une valeur périmée sert de secours
    const fromShared = await readShared(host);
    if (fromShared && fromShared.freshUntil > now()) {
      // Jamais plus frais que ttlMs à partir de maintenant, quoi que dise l'entrée (horloges, valeur aberrante)
      return rememberFound(host, fromShared.row, Math.min(fromShared.freshUntil, now() + ttlMs));
    }

    // 2. La base
    try {
      const parsed = themeRowsSchema.safeParse(await fetchTheme(host));
      if (!parsed.success) {
        throw new Error("Réponse inattendue de get_community_theme");
      }
      const row = parsed.data[0];
      if (row) {
        const freshUntil = now() + ttlMs;
        await writeShared(host, row, freshUntil);
        return rememberFound(host, row, freshUntil);
      }
      // La base dit « inconnu » : c'est la vérité, même si une ancienne valeur existait (domaine désactivé).
      // On oublie la valeur de secours partout, pour qu'une panne plus tard ne la ressuscite pas.
      const value: Cached["value"] = { status: "unknown" };
      const freshUntil = now() + unknownTtlMs;
      remember(host, { value, freshUntil, staleUntil: freshUntil });
      if (fromShared) await forgetShared(host);
      return value;
    } catch (error) {
      safely(() => onError?.(error));

      // 3. Panne : la dernière réponse POSITIVE connue, si elle n'a pas plus de staleMaxMs de retard
      const instant = now();
      const candidates: { community: Community; staleUntil: number }[] = [];
      if (memoryStale?.value.status === "found" && memoryStale.staleUntil > instant) {
        candidates.push({
          community: memoryStale.value.community,
          staleUntil: memoryStale.staleUntil,
        });
      }
      if (fromShared && fromShared.freshUntil + staleMaxMs > instant) {
        candidates.push({
          community: toCommunity(fromShared.row),
          staleUntil: fromShared.freshUntil + staleMaxMs,
        });
      }
      // La plus récente des deux
      const best = candidates.sort((a, b) => b.staleUntil - a.staleUntil)[0];
      if (best) {
        safely(() => onStale?.(host));
        return { status: "found", community: best.community };
      }
      // Une erreur n'est JAMAIS gardée : dès que la base répond de nouveau, on le voit
      return { status: "error" };
    }
  }

  return function getCommunityByHost(rawHost) {
    // 1. On nettoie l'adresse. Une adresse invalide est « inconnue » SANS interroger la base :
    //    n'importe qui peut envoyer n'importe quoi dans l'en-tête host.
    const host = normalizeHost(rawHost);
    if (host === null) {
      return Promise.resolve({ status: "unknown" });
    }

    // 2. En mémoire et encore frais ? On le renvoie, et on le range en dernier (il vient de servir).
    //    Périmé mais encore utilisable en secours ? On le garde de côté pour la suite.
    const cached = cache.get(host);
    let memoryStale: Cached | undefined;
    if (cached !== undefined) {
      const instant = now();
      if (cached.freshUntil > instant) {
        remember(host, cached);
        return Promise.resolve(cached.value);
      }
      if (cached.staleUntil > instant) {
        memoryStale = cached;
      } else {
        cache.delete(host);
      }
    }

    // 3. Déjà en train de la chercher ? On attend la même réponse
    const pending = inflight.get(host);
    if (pending !== undefined) {
      return pending;
    }

    // 4. Sinon on la cherche. Le nettoyage de « inflight » est attaché APRÈS l'enregistrement : si la requête
    //    échouait tout de suite, un nettoyage placé avant laisserait une réponse d'erreur coincée pour toujours.
    const request = lookup(host, memoryStale);
    inflight.set(host, request);
    void request.finally(() => inflight.delete(host));
    return request;
  };
}

// ---------------------------------------------------------------------------
// Version branchée sur le plan de contrôle : elle n'appelle QUE la fonction publique get_community_theme,
// jamais les tables du schéma kairo.
// ---------------------------------------------------------------------------
const fetchFromControlPlane: FetchTheme = async (host) => {
  const { data, error } = await getControlPlane().rpc("get_community_theme", { p_host: host });
  if (error) {
    throw new Error(`get_community_theme a échoué (${error.code || "sans code"})`);
  }
  return data;
};

const consoleGlobale = (
  globalThis as {
    console?: { error: (...args: unknown[]) => void; warn: (...args: unknown[]) => void };
  }
).console;

function logError(error: unknown): void {
  // Seulement le message : jamais l'objet entier, qui pourrait contenir une configuration
  const message = error instanceof Error ? error.message : "erreur inconnue";
  consoleGlobale?.error(`[getCommunityByHost] ${message}`);
}

function logStale(host: string): void {
  // Un domaine n'est pas une donnée personnelle ; rien d'autre n'est écrit
  consoleGlobale?.warn(JSON.stringify({ evenement: "communaute.derniere_valeur", hote: host }));
}

let resolver: ReturnType<typeof createCommunityResolver> | undefined;
let sharedCache: SharedCommunityCache | undefined;

// Branche le cache partagé (apps/web le fait sur Vercel, côté serveur seulement). À appeler AVANT la première
// recherche : le résolveur est créé une seule fois par processus.
export function setSharedCommunityCache(cache: SharedCommunityCache | undefined): void {
  // Idempotent : plusieurs modules du même processus peuvent le brancher, le cache en mémoire n'est pas perdu
  if (cache === sharedCache) return;
  sharedCache = cache;
  resolver = undefined;
}

export function getCommunityByHost(host: unknown): Promise<CommunityLookup> {
  resolver ??= createCommunityResolver({
    fetchTheme: fetchFromControlPlane,
    shared: sharedCache,
    onError: logError,
    onStale: logStale,
  });
  return resolver(host);
}
