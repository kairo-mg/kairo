import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/sentry-options";

// Sentry côté navigateur. Next remplace « process.env.NEXT_PUBLIC_… » à la compilation : l'accès doit être écrit en toutes lettres.
const options = sentryOptions({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
  NODE_ENV: process.env.NODE_ENV,
});
if (options !== null) Sentry.init(options);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
