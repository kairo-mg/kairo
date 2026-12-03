"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "./button";
import { cn } from "../lib/utils";

// Visite guidée des boutons · Une suite de courtes étapes, chacune posée sur un bouton de l'écran (un sélecteur CSS,
// souvent [data-visite="…"]) ou au milieu de l'écran (cible: null). Écrite maison, sans dépendance (règle 20).
//  - Le bouton visé est mis en lumière par l'attribut data-visite-actif (la règle CSS est dans globals.css : aucun
//    style= ici, règle 10) ; la carte se place du côté opposé, pour ne jamais le cacher.
//  - Une étape dont le bouton n'existe pas ou n'est pas visible (rôle, module, petit écran) est sautée.
//  - Échap ou « Passer » ferme ; le focus va à la carte, puis revient où il était.
//  - Une fois terminée ou passée : la clé `cleStockage` est posée sur l'appareil et `onFin` prévient l'application
//    (qui s'en souvient pour le compte). `forcee` l'ouvre même déjà vue (l'application la relance en changeant `key`).
//  - La carte est rendue dans <body> (portail) : un parent animé (passage d'un écran à l'autre) crée un contexte
//    d'empilement qui la glisserait sous la barre d'onglets fixe.
export type EtapeVisite = { cible: string | null; titre: string; texte: string };

type Props = {
  etapes: EtapeVisite[];
  /** Le serveur dit si le compte ne l'a pas encore vue */
  aFaire: boolean;
  /** Ouvrir même déjà vue (« Revoir la visite guidée ») */
  forcee?: boolean;
  cleStockage: string;
  libelles: {
    visite: string;
    suivant: string;
    precedent: string;
    passer: string;
    terminer: string;
    progression: (etape: number, total: number) => string;
  };
  onFin?: () => void;
};

function lireStockage(cle: string): boolean {
  try {
    return window.localStorage.getItem(cle) !== null;
  } catch {
    return false;
  }
}

function ecrireStockage(cle: string) {
  try {
    window.localStorage.setItem(cle, "1");
  } catch {
    // Navigation privée, stockage bloqué : le compte s'en souviendra quand même (onFin)
  }
}

function cibleVisible(selecteur: string): HTMLElement | null {
  const element = document.querySelector<HTMLElement>(selecteur);
  if (element === null) return null;
  const boite = element.getBoundingClientRect();
  return boite.width > 0 && boite.height > 0 ? element : null;
}

// Le rang de la prochaine étape montrable à partir de `depuis`, dans le sens `pas` ; null s'il n'y en a plus
export function etapeMontrable(
  etapes: EtapeVisite[],
  depuis: number,
  pas: 1 | -1,
  visible: (selecteur: string) => boolean,
): number | null {
  for (let i = depuis; i >= 0 && i < etapes.length; i += pas) {
    const cible = etapes[i]?.cible;
    if (cible === null || (cible !== undefined && visible(cible))) return i;
  }
  return null;
}

export function VisiteGuidee({
  etapes,
  aFaire,
  forcee = false,
  cleStockage,
  libelles,
  onFin,
}: Props) {
  const [rang, setRang] = useState<number | null>(null);
  const [enHaut, setEnHaut] = useState(false);
  const carte = useRef<HTMLDivElement>(null);
  const focusAvant = useRef<HTMLElement | null>(null);
  const titreId = useId();
  const texteId = useId();
  const visible = useCallback((s: string) => cibleVisible(s) !== null, []);

  // À l'ouverture de l'écran : forcée, sinon seulement si le compte ET l'appareil ne l'ont pas vue
  useEffect(() => {
    if (!forcee && (!aFaire || lireStockage(cleStockage))) return;
    const premier = etapeMontrable(etapes, 0, 1, visible);
    if (premier === null) return;
    focusAvant.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setRang(premier);
    // Une seule fois, à l'ouverture de l'écran
  }, []);

  const fermer = useCallback(() => {
    setRang(null);
    ecrireStockage(cleStockage);
    onFin?.();
    focusAvant.current?.focus();
  }, [cleStockage, onFin]);

  // L'étape en cours : mise en lumière du bouton, carte du côté opposé, focus sur la carte, Échap pour fermer
  useEffect(() => {
    if (rang === null) return;
    const selecteur = etapes[rang]?.cible ?? null;
    const element = selecteur === null ? null : cibleVisible(selecteur);
    const placer = () => {
      if (element === null) return setEnHaut(false);
      const boite = element.getBoundingClientRect();
      setEnHaut(boite.top + boite.height / 2 > window.innerHeight / 2);
    };
    if (element !== null) {
      // position: relative seulement pour un élément qui n'est pas déjà placé (fixed, absolute, sticky)
      const statique = window.getComputedStyle(element).position === "static";
      element.setAttribute("data-visite-actif", statique ? "statique" : "");
      const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      element.scrollIntoView({ block: "nearest", behavior: reduit ? "auto" : "smooth" });
    }
    placer();
    carte.current?.focus();
    const clavier = (event: KeyboardEvent) => {
      if (event.key === "Escape") fermer();
    };
    window.addEventListener("resize", placer);
    document.addEventListener("keydown", clavier);
    return () => {
      element?.removeAttribute("data-visite-actif");
      window.removeEventListener("resize", placer);
      document.removeEventListener("keydown", clavier);
    };
  }, [rang, etapes, fermer]);

  if (rang === null) return null;
  const etape = etapes[rang];
  if (etape === undefined) return null;
  const precedente = rang > 0 ? etapeMontrable(etapes, rang - 1, -1, visible) : null;
  const suivante = etapeMontrable(etapes, rang + 1, 1, visible);
  const montrables = etapes.filter((e) => e.cible === null || visible(e.cible));
  const position = montrables.indexOf(etape) + 1;

  return createPortal(
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4",
        etape.cible === null
          ? "inset-y-0 items-center"
          : enHaut
            ? "top-0 pt-safe"
            : "bottom-0 pb-safe",
      )}
    >
      <div
        ref={carte}
        role="dialog"
        aria-modal="false"
        aria-roledescription={libelles.visite}
        aria-labelledby={titreId}
        aria-describedby={texteId}
        tabIndex={-1}
        className="pointer-events-auto my-4 flex w-full max-w-md flex-col gap-3 rounded-card border border-card-line bg-card p-5 text-foreground shadow-lg focus-visible:outline-none"
      >
        <span className="text-meta font-semibold text-muted-foreground">
          {libelles.progression(position, montrables.length)}
        </span>
        <h2 id={titreId} className="text-item font-bold">
          {etape.titre}
        </h2>
        <p id={texteId} className="text-small leading-normal text-muted-foreground">
          {etape.texte}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {suivante !== null ? (
            <Button type="button" variant="ghost" onClick={fermer}>
              {libelles.passer}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {precedente !== null && (
              <Button type="button" variant="outline" onClick={() => setRang(precedente)}>
                {libelles.precedent}
              </Button>
            )}
            {suivante !== null ? (
              <Button type="button" onClick={() => setRang(suivante)}>
                {libelles.suivant}
              </Button>
            ) : (
              <Button type="button" onClick={fermer}>
                {libelles.terminer}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
