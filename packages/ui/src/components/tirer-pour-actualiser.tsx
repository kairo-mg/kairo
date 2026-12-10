"use client";

import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { distanceTiree, doitActualiser, estUnTirer } from "../lib/tirer";

// Lot F2, revu au lot V1c · « Tirer pour actualiser », SILENCIEUX et NATIF : en haut de l'écran, c'est le téléphone qui
// fait rebondir la page (le rebond d'iOS n'est plus bloqué, globals.css) ; ce composant ne déplace rien, n'affiche
// aucune roue et ne redessine rien pendant le geste. Il écoute seulement : un tirer franc vers le bas (seuil de
// lib/tirer.ts), relâché, appelle `onActualiser`, et les nouvelles données remplacent les anciennes sans rien masquer.
//
// - Les écouteurs sont passifs : le défilement n'est jamais retenu, le geste reste celui du téléphone.
// - Aucun état React pendant le geste (une variable locale suffit) : rien n'est recalculé à chaque mouvement du doigt.
// - Un geste de côté (un carrousel) ou vers le haut n'est pas un « tirer » (estUnTirer).
// - Lecteurs d'écran : la zone est marquée « occupée » (aria-busy) pendant l'actualisation ; chaque écran se recharge
//   aussi en y revenant, le geste n'est qu'un raccourci.
export function TirerPourActualiser({
  children,
  enCours,
  onActualiser,
}: {
  children: ReactNode;
  enCours: boolean;
  onActualiser: () => void;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const occupe = useEffectEvent(() => enCours);
  const actualiser = useEffectEvent(() => onActualiser());

  useEffect(() => {
    const element = zone.current;
    if (!element) return;
    let depart: { x: number; y: number } | null = null;
    let tirer: boolean | null = null;
    let distance = 0;

    // Le déplacement et la fin du toucher sont écoutés sur l'élément TOUCHÉ : s'il est remplacé pendant le geste, ses
    // événements ne remontent plus jusqu'à la zone.
    let cible: EventTarget | null = null;
    function detacher() {
      cible?.removeEventListener("touchmove", deplacement as EventListener);
      cible?.removeEventListener("touchend", relache);
      cible?.removeEventListener("touchcancel", annule);
      cible = null;
    }
    // Lot R3 · L'espace fidèle défile dans un cadre (data-defilement) et non plus dans la page : « en haut », c'est le haut
    // de ce cadre s'il y en a un
    const cadre = element.closest<HTMLElement>("[data-defilement]");
    const enHaut = () => (cadre ? cadre.scrollTop : window.scrollY) <= 0;
    function debut(event: TouchEvent) {
      detacher();
      const doigt = event.touches[0];
      depart =
        event.touches.length === 1 && doigt && enHaut() && !occupe()
          ? { x: doigt.clientX, y: doigt.clientY }
          : null;
      tirer = null;
      distance = 0;
      if (depart === null || !event.target) return;
      cible = event.target;
      cible.addEventListener("touchmove", deplacement as EventListener, { passive: true });
      cible.addEventListener("touchend", relache, { passive: true });
      cible.addEventListener("touchcancel", annule, { passive: true });
    }
    function deplacement(event: TouchEvent) {
      const doigt = event.touches[0];
      if (!depart || !doigt) return;
      const dx = doigt.clientX - depart.x;
      const dy = doigt.clientY - depart.y;
      if (tirer === null) {
        tirer = estUnTirer(dx, dy);
        if (tirer === false) {
          depart = null;
          detacher();
        }
        if (tirer !== true) return;
      }
      distance = distanceTiree(dy);
    }
    function fin(abandon: boolean) {
      const etaitUnTirer = depart !== null && tirer === true;
      depart = null;
      tirer = null;
      detacher();
      if (etaitUnTirer && !abandon && doitActualiser(distance)) actualiser();
      distance = 0;
    }
    function relache() {
      fin(false);
    }
    function annule() {
      fin(true);
    }
    element.addEventListener("touchstart", debut, { passive: true });
    return () => {
      element.removeEventListener("touchstart", debut);
      detacher();
    };
  }, []);

  return (
    <div ref={zone} aria-busy={enCours || undefined}>
      {children}
    </div>
  );
}
