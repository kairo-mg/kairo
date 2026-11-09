import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import {
  DEFAULT_TIMEOUT_MS,
  assertValidTimeout,
  fetchWithTimeout,
  type Fetch,
  type SlowCallLog,
} from "./timeout";

// Le « fetch » que supabase-js attend. Dans l'application (qui a les types du DOM) c'est le vrai type de fetch ; dans ce
// paquet (qui ne les a pas) il se résout en « any ». Notre enveloppe est écrite avec un type minimal qui marche dans les
// deux situations ; la conversion se fait ici, à la frontière, et nulle part ailleurs.
type SupabaseFetch = NonNullable<
  NonNullable<Parameters<typeof createClient>[2]>["global"]
>["fetch"];

export type DbClientOptions = {
  // Délai maximal d'un appel, en millisecondes (3000 par défaut). Une opération longue (l'envoi d'une photo, plus
  // tard) demandera une valeur plus grande : c'est une option du client, pas une constante.
  timeoutMs?: number;
  // Remplace le journal des appels lents (les tests s'en servent)
  log?: (entree: SlowCallLog) => void;
  // Remplace « fetch » (les tests s'en servent)
  fetch?: Fetch;
};

// Client Supabase typé avec les types générés de la base (pnpm db:types).
// Il n'a AUCUNE session : on ne garde ni jeton ni cookie. Pour une lecture publique ou un appel de fonction,
// c'est ce qu'il faut. Les sessions des personnes connectées arrivent avec V02-01 (@supabase/ssr).
// Chaque appel a un DÉLAI MAXIMAL (V01-22) : une base qui ne répond pas devient une erreur, pas une attente infinie.
// On n'appelle pas cette fonction directement : l'adresse d'une base ne se trouve que par getCell (règle 9).
export function createDbClient(url: string, key: string, options: DbClientOptions = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  assertValidTimeout(timeoutMs);

  // « fetch » est lu au moment de l'appel (pas ici) : Next.js remplace le fetch global, et les tests aussi
  const base: Fetch =
    options.fetch ??
    ((entree, init) => (globalThis as unknown as { fetch: Fetch }).fetch(entree, init));

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: fetchWithTimeout(base, { timeoutMs, log: options.log }) as unknown as SupabaseFetch,
    },
  });
}

export type DbClient = ReturnType<typeof createDbClient>;
