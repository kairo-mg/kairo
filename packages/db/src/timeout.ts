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
export const SLOW_CALL_MS = 1000;

// Comment l'appel s'est terminé
export type CallOutcome = "ok" | "timeout" | "aborted" | "error";

// Ce qu'on écrit dans le journal : l'hôte, la durée, l'issue. JAMAIS le chemin, la requête, les en-têtes ni la clé.
export type SlowCallLog = {
  evenement: "supabase.appel_lent";
  hote: string;
  duree_ms: number;
  issue: CallOutcome;
  statut: number | null;
  delai_ms: number;
};

export type TimeoutOptions = {
  timeoutMs: number;
  // Appelée pour un appel plus long que slowMs, ou qui a expiré. Par défaut : un console.warn d'une ligne de JSON.
  log?: (entree: SlowCallLog) => void;
  slowMs?: number;
  now?: () => number;
};

// Ce paquet n'a ni les types du DOM ni ceux de Node : on déclare ici le peu dont il a besoin
type Signal = { aborted: boolean; reason?: unknown };
const globale = globalThis as unknown as {
  AbortSignal: { timeout(ms: number): Signal; any(signaux: Signal[]): Signal };
  URL: new (adresse: string) => { host: string };
  console?: { warn(...arguments_: unknown[]): void };
};

export function assertValidTimeout(timeoutMs: number): void {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new Error("Le délai maximal doit être un nombre entier de millisecondes, d'au moins 1");
  }
}

// L'hôte de l'adresse appelée (« 127.0.0.1:54321 »), et rien d'autre
function hoteDe(entree: unknown): string {
  try {
    const adresse =
      typeof entree === "string" ? entree : ((entree as { url?: string }).url ?? String(entree));
    return new globale.URL(adresse).host;
  } catch {
    return "inconnu";
  }
}

function journalParDefaut(entree: SlowCallLog): void {
  globale.console?.warn(JSON.stringify(entree));
}

export function fetchWithTimeout(base: Fetch, options: TimeoutOptions): Fetch {
  const { timeoutMs, log = journalParDefaut, slowMs = SLOW_CALL_MS, now = Date.now } = options;
  assertValidTimeout(timeoutMs);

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
      const duree = now() - debut;
      if (duree >= slowMs || issue === "timeout") {
        log({
          evenement: "supabase.appel_lent",
          hote: hoteDe(entree),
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
