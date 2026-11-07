import { getControlPlane } from "./cells";
import { toCommunity, themeRowsSchema, type Community } from "./schemas/community";
import { normalizeHost } from "./schemas/host";

// ---------------------------------------------------------------------------
// getCommunityByHost : de l'adresse que la personne a tapée à la communauté (décision 4).
//
// Le résultat est une UNION à trois cas, pas « communauté ou null » :
//   found   -> la communauté existe et elle est active ;
//   unknown -> l'adresse n'est celle d'aucune communauté active (page « Adresse inconnue ») ;
//   error   -> la base n'a pas répondu comme prévu (page 503). Une panne ne doit JAMAIS ressembler à
//              « Adresse inconnue », sinon une coupure de base afficherait que l'église n'existe pas.
// ---------------------------------------------------------------------------

export type CommunityLookup =
  { status: "found"; community: Community } | { status: "unknown" } | { status: "error" };

// Va chercher les lignes brutes pour un hôte déjà nettoyé. Elle lève une erreur si la base échoue.
export type FetchTheme = (host: string) => Promise<unknown>;

export type ResolverOptions = {
  fetchTheme: FetchTheme;
  // Combien de temps on garde une communauté trouvée (une communauté change très rarement)
  ttlMs?: number;
  // Combien de temps on garde « domaine inconnu » : plus court, pour qu'une communauté nouvellement créée
  // devienne joignable vite
  unknownTtlMs?: number;
  // Nombre maximal d'hôtes gardés en mémoire
  maxEntries?: number;
  // L'horloge, remplaçable dans les tests
  now?: () => number;
  // Appelée quand la base échoue (journal, Sentry plus tard)
  onError?: (error: unknown) => void;
};

type Cached = { value: Exclude<CommunityLookup, { status: "error" }>; expiresAt: number };

export function createCommunityResolver(
  options: ResolverOptions,
): (rawHost: unknown) => Promise<CommunityLookup> {
  const {
    fetchTheme,
    ttlMs = 60_000,
    unknownTtlMs = 10_000,
    maxEntries = 500,
    now = Date.now,
    onError,
  } = options;

  // La Map garde l'ordre d'insertion : le premier élément est le moins récemment utilisé
  const cache = new Map<string, Cached>();
  // Requêtes en cours : deux appels simultanés pour le même hôte ne font qu'une seule requête
  const inflight = new Map<string, Promise<CommunityLookup>>();

  async function lookup(host: string): Promise<CommunityLookup> {
    try {
      const parsed = themeRowsSchema.safeParse(await fetchTheme(host));
      if (!parsed.success) {
        throw new Error("Réponse inattendue de get_community_theme");
      }
      const row = parsed.data[0];
      const value: Cached["value"] = row
        ? { status: "found", community: toCommunity(row) }
        : { status: "unknown" };

      // Le résultat est gardé, et la taille reste bornée (voir le commentaire plus bas)
      cache.set(host, { value, expiresAt: now() + (row ? ttlMs : unknownTtlMs) });
      while (cache.size > maxEntries) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
      }
      return value;
    } catch (error) {
      // Une erreur n'est JAMAIS gardée : dès que la base répond de nouveau, on le voit
      try {
        onError?.(error);
      } catch {
        // Un journal qui plante ne doit pas faire planter la recherche
      }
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

    // 2. Dans le cache et pas périmé ? On le renvoie, et on le range en dernier (il vient de servir)
    const cached = cache.get(host);
    if (cached !== undefined) {
      if (cached.expiresAt > now()) {
        cache.delete(host);
        cache.set(host, cached);
        return Promise.resolve(cached.value);
      }
      cache.delete(host);
    }

    // 3. Déjà en train de la chercher ? On attend la même réponse
    const pending = inflight.get(host);
    if (pending !== undefined) {
      return pending;
    }

    // 4. Sinon on la cherche. Le nettoyage de « inflight » est attaché APRÈS l'enregistrement : si la requête
    //    échouait tout de suite, un nettoyage placé avant laisserait une réponse d'erreur coincée pour toujours.
    const request = lookup(host);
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

function logError(error: unknown): void {
  // Seulement le message : jamais l'objet entier, qui pourrait contenir une configuration
  const message = error instanceof Error ? error.message : "erreur inconnue";
  (globalThis as { console?: { error: (...args: unknown[]) => void } }).console?.error(
    `[getCommunityByHost] ${message}`,
  );
}

let resolver: ReturnType<typeof createCommunityResolver> | undefined;

export function getCommunityByHost(host: unknown): Promise<CommunityLookup> {
  resolver ??= createCommunityResolver({ fetchTheme: fetchFromControlPlane, onError: logError });
  return resolver(host);
}
