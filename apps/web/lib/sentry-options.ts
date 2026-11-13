import { scrubBreadcrumb, scrubEvent } from "@kairo/core";

// ---------------------------------------------------------------------------
// Les réglages de Sentry (V01-15, décision 22), à UN seul endroit : navigateur, serveur.
//
// - Sentry est en région EUROPE. Le DSN porte la région dans son adresse (« …ingest.de.sentry.io ») : un DSN d'une autre
//   région est REFUSÉ, pour qu'une erreur de copie n'envoie pas les données ailleurs. Localhost est permis (un serveur
//   de test local ne fait sortir aucune donnée).
// - Sans DSN (développement, tests, CI), Sentry est éteint : aucune requête, aucun bruit.
// - Les quatre règles de réduction des données sont appliquées avant l'envoi (packages/core/src/observability.ts).
// - Pas de mesure de performance (tracesSampleRate à 0), pas d'enregistrement de sessions, pas de journaux.
// ---------------------------------------------------------------------------

export type SentryEnv = {
  NEXT_PUBLIC_SENTRY_DSN?: string | undefined;
  VERCEL_ENV?: string | undefined;
  NODE_ENV?: string | undefined;
};

const HOTE_EUROPE = ".ingest.de.sentry.io";
const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1"]);

// Le DSN est-il accepté ? On ne renvoie JAMAIS le DSN lui-même, ni dans une erreur ni dans le journal : seulement la raison.
export function verifierDsn(brut: unknown): { ok: true } | { ok: false; raison: string } {
  if (typeof brut !== "string" || brut.trim() === "") return { ok: false, raison: "absent" };
  let url: URL;
  try {
    url = new URL(brut);
  } catch {
    return { ok: false, raison: "illisible" };
  }
  const local = HOTES_LOCAUX.has(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    return { ok: false, raison: "protocole" };
  }
  if (!local && !url.hostname.endsWith(HOTE_EUROPE)) {
    return { ok: false, raison: "region" };
  }
  return { ok: true };
}

export function sentryOptions(env: SentryEnv, avertir: (ligne: string) => void = console.warn) {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;
  const verdict = verifierDsn(dsn);
  if (!verdict.ok) {
    // « absent » est normal (développement, CI) : pas de bruit. Un DSN présent mais refusé, lui, se signale.
    if (verdict.raison !== "absent") {
      avertir(JSON.stringify({ evenement: "sentry.dsn_refuse", raison: verdict.raison }));
    }
    return null;
  }
  return {
    dsn: dsn as string,
    environment: env.VERCEL_ENV ?? env.NODE_ENV ?? "unknown",
    // Règle 1 : aucune donnée « par défaut » (adresse IP, utilisateur)
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  };
}
