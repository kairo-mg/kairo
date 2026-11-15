"use client";

import * as Sentry from "@sentry/nextjs";
import { DEFAULT_LOCALE, loadMessages } from "@kairo/i18n";
import { useEffect } from "react";
import "./globals.css";

// Dernier filet : une erreur de rendu dans le layout racine. Cette page REMPLACE le layout, donc elle n'a ni next-intl
// ni thème : on lit les textes français directement dans les messages (règle 14), et on signale l'erreur à Sentry.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  const t = loadMessages(DEFAULT_LOCALE).neutre.erreur;
  return (
    <html lang={DEFAULT_LOCALE}>
      <body>
        <main className="flex min-h-dvh items-center justify-center p-6">
          <div className="max-w-md space-y-3">
            <h1 className="text-2xl font-semibold text-neutral-900">{t.titre}</h1>
            <p className="text-base text-neutral-700">{t.texte}</p>
          </div>
        </main>
      </body>
    </html>
  );
}
