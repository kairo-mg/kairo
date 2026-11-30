"use client";

import { TirerPourActualiser } from "@kairo/ui/components/tirer-pour-actualiser";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useTransition } from "react";

// Lot F2 · « Tirer pour actualiser » sur les écrans de l'espace fidèle (template.tsx) : le serveur renvoie les données
// de l'écran (router.refresh), sans recharger la page ; ce qui est saisi dans un champ reste en place. La roue tourne
// tant que la nouvelle version n'est pas affichée (useTransition).
export function Actualiser({ children }: { children: ReactNode }) {
  const t = useTranslations("fidele.actualiser");
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <TirerPourActualiser
      enCours={enCours}
      onActualiser={() => demarrer(() => router.refresh())}
      libelleEnCours={t("enCours")}
    >
      {children}
    </TirerPourActualiser>
  );
}
