import { createServerClient, type CookieOptionsWithName, type SetAllCookies } from "@supabase/ssr";
import type { Database } from "./database.types";
import {
  DEFAULT_TIMEOUT_MS,
  assertValidTimeout,
  fetchWithTimeout,
  type Fetch,
  type SlowCallLog,
} from "./timeout";

// ---------------------------------------------------------------------------
// Client Supabase AVEC SESSION (V02-01) : la personne connectée, lue et écrite dans des cookies.
//
// - Un client PAR REQUÊTE, jamais partagé : il porte les cookies d'UNE personne.
// - On ne l'appelle pas directement : l'application passe par apps/web/lib/supabase (qui demande l'adresse de la
//   cellule à packages/core, règle 9).
// - Clé PUBLIQUE seulement (règle 3) : la session donne les droits de la personne, et la RLS décide du reste.
// ---------------------------------------------------------------------------

// Ce que @supabase/ssr attend pour lire et écrire les cookies de la requête et de la réponse
export type SessionCookies = {
  getAll: () => { name: string; value: string }[];
  setAll: SetAllCookies;
};

export type SessionClientOptions = {
  // Cookie « Secure » (HTTPS seulement). Faux uniquement en local (localhost, *.localhost), en HTTP.
  secure: boolean;
  // V02-16 · La signature du NAVIGATEUR de la personne (en-tête User-Agent). Sans elle, Supabase Auth enregistre celle
  // du serveur qui l'appelle, et « Mes appareils » ne reconnaît aucun appareil. Pour l'affichage seulement : elle vient
  // du navigateur et ne décide de rien. Coupée à 512 caractères.
  userAgent?: string | null;
  timeoutMs?: number;
  log?: (entree: SlowCallLog) => void;
  fetch?: Fetch;
};

// Les règles des cookies de session. Elles ne se négocient pas :
//   - HttpOnly : le JavaScript de la page ne peut PAS lire le jeton. Une faille XSS ne vole donc pas la session.
//     Conséquence voulue : la connexion et la déconnexion se font côté serveur (Server Actions), jamais dans le
//     navigateur. Un client navigateur, s'il en faut un, n'a pas de session (la clé publique, rien de plus).
//   - Pas d'attribut Domain : le cookie appartient à l'adresse EXACTE (vdh.kairo.app). Une session ouverte sur
//     une communauté n'est jamais envoyée à une autre (décision 4, une communauté = un domaine).
//   - SameSite=Lax : le cookie ne part pas avec un formulaire posté depuis un autre site.
//   - Path=/ : toute l'application.
export function sessionCookieOptions(secure: boolean): CookieOptionsWithName {
  return { path: "/", sameSite: "lax", httpOnly: true, secure };
}

// Les SessionClientOptions de supabase-js attendent un « fetch » ; voir client.ts pour cette conversion
type SupabaseFetch = NonNullable<
  NonNullable<Parameters<typeof createServerClient>[2]>["global"]
>["fetch"];

export function createSessionClient(
  url: string,
  publishableKey: string,
  cookies: SessionCookies,
  options: SessionClientOptions,
) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  assertValidTimeout(timeoutMs);
  const base: Fetch =
    options.fetch ??
    ((entree, init) => (globalThis as unknown as { fetch: Fetch }).fetch(entree, init));

  return createServerClient<Database>(url, publishableKey, {
    cookies: { getAll: cookies.getAll, setAll: cookies.setAll },
    cookieOptions: sessionCookieOptions(options.secure),
    // Même délai maximal que les autres clients (V01-22) : une base qui ne répond pas devient une erreur
    global: {
      fetch: fetchWithTimeout(base, { timeoutMs, log: options.log }) as unknown as SupabaseFetch,
      ...(options.userAgent ? { headers: { "User-Agent": options.userAgent.slice(0, 512) } } : {}),
    },
  });
}

export type SessionClient = ReturnType<typeof createSessionClient>;
