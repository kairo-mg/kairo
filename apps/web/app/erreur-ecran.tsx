"use client";

import * as Sentry from "@sentry/nextjs";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";

// L'écran d'erreur d'un espace (fidèle, administration) : une erreur dans UNE page ne remplace plus toute l'application
// (global-error.tsx) ; la barre d'onglets ou le menu restent là, et « Réessayer » relit la page sans tout recharger.
// L'erreur part à Sentry (le serveur la signale déjà par instrumentation.ts ; ici, celles du navigateur).
export function ErreurEcran({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("neutre.erreur");
  const router = useRouter();

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-5 py-16 text-center"
    >
      <Icon name="alert-circle" className="size-10 text-muted-foreground" />
      <h1 className="text-title font-semibold text-foreground">{t("titre")}</h1>
      <p className="text-copy text-muted-foreground">{t("texte")}</p>
      <Button
        type="button"
        onClick={() =>
          // Relire les données du serveur PUIS remonter l'écran (recommandation de Next pour une erreur serveur)
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        <Icon name="refresh" />
        {t("reessayer")}
      </Button>
    </div>
  );
}
