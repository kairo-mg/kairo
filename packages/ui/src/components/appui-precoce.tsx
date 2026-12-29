"use client";

import { useEffect, useEffectEvent, useId, useRef, useSyncExternalStore } from "react";

const sansAbonnement = () => () => undefined;

// Réseau lent : la page est affichée, mais React n'est pas encore chargé, et un appui sur un bouton serait perdu.
// Le navigateur sait pourtant agir seul sur un bouton qui porte popovertarget : il ouvre un témoin invisible. Dès que
// React est prêt, on lit le témoin et on fait ce que l'appui demandait. Le bouton reste le même élément du début à la
// fin : un doigt posé pendant le chargement et levé après compte aussi.
// Navigateur sans popover (avant iOS 17) : rien ne change, il faut appuyer de nouveau.
export function useAppuiPrecoce(ouvrir: () => void) {
  const id = useId();
  const temoin = useRef<HTMLSpanElement>(null);
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const rejouer = useEffectEvent(ouvrir);

  useEffect(() => {
    const element = temoin.current;
    if (element === null || !("popover" in HTMLElement.prototype)) return;
    if (!element.matches(":popover-open")) return;
    element.hidePopover();
    rejouer();
  }, []);

  return {
    // À poser sur le bouton
    attributs: pret ? {} : ({ popoverTarget: id, popoverTargetAction: "show" } as const),
    // À rendre à côté du bouton
    temoin: <span ref={temoin} id={id} popover="manual" className="hidden" />,
  };
}
