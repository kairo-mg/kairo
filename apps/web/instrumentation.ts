import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/sentry-options";

// Sentry côté serveur : appelé une fois au démarrage. Sans DSN, rien n'est installé.
export function register() {
  const options = sentryOptions({
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    VERCEL_ENV: process.env.VERCEL_ENV,
    NODE_ENV: process.env.NODE_ENV,
  });
  if (options !== null) Sentry.init(options);
}

// Les erreurs de rendu serveur et des routes : passent par beforeSend, donc par la réduction des données
export const onRequestError = Sentry.captureRequestError;
