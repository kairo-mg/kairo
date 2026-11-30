"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { distanceTiree, doitActualiser, estUnTirer } from "../lib/tirer";
import { cn } from "../lib/utils";
import { Icon } from "./icon";

// Lot F2 · « Tirer pour actualiser », comme dans les applications du téléphone : en haut de l'écran, tirer vers le bas
// fait descendre la page avec une résistance élastique (lib/tirer.ts) ; une roue apparaît et tourne d'un demi-tour quand
// relâcher actualisera. Au relâcher, `onActualiser` (le parent recharge les données de l'écran) ; la page reste un peu
// descendue, la roue tourne, tant que `enCours` est vrai, puis remonte.
//
// - La page entière ne rebondit pas (overscroll-behavior: none, lot P4) : seul ce contenu bouge, la barre d'onglets
//   reste en place. Les écouteurs sont passifs : le défilement normal n'est jamais retenu.
// - Un geste de côté (un carrousel) ou vers le haut n'est pas un « tirer » (estUnTirer).
// - Le déplacement vient d'une variable CSS (--tirer) posée sur l'élément pendant le geste, pas de style= (règle 10).
// - Au repos, aucun déplacement n'est posé : un élément déplacé changerait le repère des éléments fixes qu'il contient.
// - « Réduire les animations » : la page ne bouge pas, la roue apparaît en haut et ne tourne pas ; l'actualisation marche.
// - Lecteurs d'écran : l'état « actualisation » est annoncé (role="status") ; le geste n'est qu'un raccourci, chaque
//   écran se recharge aussi en y revenant.
export function TirerPourActualiser({
  children,
  enCours,
  onActualiser,
  libelleEnCours,
}: {
  children: ReactNode;
  enCours: boolean;
  onActualiser: () => void;
  libelleEnCours: string;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const [geste, setGeste] = useState(false);
  const [pret, setPret] = useState(false);
  const [retour, setRetour] = useState(false);
  // Fin de l'actualisation : la page remonte en douceur (ajustement pendant le rendu, sans effet)
  const [enCoursVu, setEnCoursVu] = useState(enCours);
  if (enCours !== enCoursVu) {
    setEnCoursVu(enCours);
    if (!enCours) setRetour(true);
  }

  const occupe = useEffectEvent(() => enCours);
  const commencer = useEffectEvent(() => {
    setRetour(false);
    setGeste(true);
  });
  const terminer = useEffectEvent((actualiser: boolean) => {
    setGeste(false);
    setPret(false);
    if (actualiser) onActualiser();
    else setRetour(true);
  });

  useEffect(() => {
    const element = zone.current;
    if (!element) return;
    let depart: { x: number; y: number } | null = null;
    let tirer: boolean | null = null;
    let distance = 0;
    const poser = (valeur: number) => element.style.setProperty("--tirer", `${valeur}px`);

    // Le déplacement et la fin du toucher sont écoutés sur l'élément TOUCHÉ, pas seulement sur la zone : si cet élément
    // est remplacé pendant le geste (le squelette de l'accueil, remplacé par le contenu qui arrive), ses événements ne
    // remontent plus jusqu'à la zone, et la page resterait descendue.
    let cible: EventTarget | null = null;
    function detacher() {
      cible?.removeEventListener("touchmove", deplacement as EventListener);
      cible?.removeEventListener("touchend", relache);
      cible?.removeEventListener("touchcancel", annule);
      cible = null;
    }

    function debut(event: TouchEvent) {
      // Un geste précédent resté sans fin (cas rare) est abandonné : la page remonte
      if (depart !== null) fin(true);
      const doigt = event.touches[0];
      depart =
        event.touches.length === 1 && doigt && window.scrollY <= 0 && !occupe()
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
        if (tirer === null) return;
        if (!tirer) {
          depart = null;
          detacher();
          return;
        }
        commencer();
      }
      distance = distanceTiree(dy);
      poser(distance);
      setPret(doitActualiser(distance));
    }
    function fin(abandon: boolean) {
      const etaitUnTirer = depart !== null && tirer === true;
      depart = null;
      tirer = null;
      detacher();
      // --tirer garde sa valeur : la page part de là pour remonter (ou se poser sur la roue), en transition
      if (etaitUnTirer) terminer(!abandon && doitActualiser(distance));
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
    <div
      ref={zone}
      data-tirer={geste ? "geste" : enCours ? "actualisation" : retour ? "retour" : undefined}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget) setRetour(false);
      }}
      className={cn(
        "relative",
        geste && "translate-y-(--tirer)",
        !geste && enCours && "translate-y-14 transition-transform duration-200",
        !geste && !enCours && retour && "translate-y-0 transition-transform duration-200",
        "motion-reduce:translate-none motion-reduce:transition-none",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 flex -translate-y-full justify-center pb-2 transition-opacity motion-reduce:translate-y-2",
          geste || enCours ? "opacity-100" : "opacity-0",
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-card text-primary shadow-md">
          <Icon
            name="refresh"
            className={cn(
              "size-5 transition-transform duration-200 motion-reduce:transition-none",
              pret && "rotate-180",
              enCours && "motion-safe:animate-spin",
            )}
          />
        </span>
      </div>
      <p role="status" className="sr-only">
        {enCours ? libelleEnCours : ""}
      </p>
      {children}
    </div>
  );
}
