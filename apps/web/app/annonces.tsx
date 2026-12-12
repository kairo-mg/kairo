"use client";

import { FournisseurAnnonces } from "@kairo/ui/components/annonces";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

// Le bandeau de confirmation (vert : c'est fait, rouge : ça n'a pas marché), pour toute l'application : posé dans la
// mise en page racine, il reste à l'écran quand la page recharge ses données.
export function Annonces({ children }: { children: ReactNode }) {
  const t = useTranslations("neutre.annonces");
  return (
    <FournisseurAnnonces regionLabel={t("region")} fermerLabel={t("fermer")}>
      {children}
    </FournisseurAnnonces>
  );
}
