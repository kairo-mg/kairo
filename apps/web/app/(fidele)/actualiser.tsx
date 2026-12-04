"use client";

import { TirerPourActualiser } from "@kairo/ui/components/tirer-pour-actualiser";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useEffectEvent, useTransition } from "react";

// Au retour dans l'application après ce délai (téléphone rangé, autre application), l'écran se met à jour tout seul
const RETOUR_APRES_MS = 60_000;

// Lot F2, revu au lot V1c · Les écrans de l'espace fidèle se mettent à jour SANS ROUE, comme une application native :
// - tirer vers le bas en haut de l'écran (le rebond est celui du téléphone) ;
// - revenir dans l'application après une minute ou plus.
// Le serveur renvoie les données de l'écran (router.refresh), sans recharger la page : l'ancien contenu reste affiché
// jusqu'à l'arrivée du nouveau (useTransition), et ce qui est saisi dans un champ reste en place.
export function Actualiser({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const actualiser = () => demarrer(() => router.refresh());
  const auRetour = useEffectEvent(actualiser);

  useEffect(() => {
    let cacheLe: number | null = null;
    function visibilite() {
      if (document.visibilityState === "hidden") {
        cacheLe = Date.now();
      } else if (cacheLe !== null) {
        if (Date.now() - cacheLe >= RETOUR_APRES_MS) auRetour();
        cacheLe = null;
      }
    }
    document.addEventListener("visibilitychange", visibilite);
    return () => document.removeEventListener("visibilitychange", visibilite);
  }, []);

  return (
    <TirerPourActualiser enCours={enCours} onActualiser={actualiser}>
      {children}
    </TirerPourActualiser>
  );
}
