"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toutMarquerLu } from "./actions";

// Lot G1 · « Tout marquer comme lu » de la page des notifications (la base n'agit que sur SA liste)
export function ToutLu() {
  const t = useTranslations("admin.cloche");
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={enCours}
      onClick={() =>
        demarrer(async () => {
          await toutMarquerLu();
          router.refresh();
        })
      }
    >
      {t("toutLu")}
    </Button>
  );
}
