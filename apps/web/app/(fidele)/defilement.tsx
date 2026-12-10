"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Lot R3 · Le cadre qui défile dans l'espace fidèle, comme une application native (YouVersion) : SEUL le contenu défile
// et rebondit (rebond du téléphone gardé, décision 33) ; la barre d'onglets est hors de ce cadre et ne bouge jamais.
// Avant, c'est la page entière qui défilait : sur iPhone, son rebond emportait la barre, et le doigt tombait sur un
// onglet en défilant (test du 6 décembre 2026). La page elle-même ne défile plus (globals.css, html:has([data-defilement])).
//
// Le navigateur ne retrouve la position que pour la page entière : ici, le cadre s'en charge. Chaque adresse garde sa
// position ; au retour (bouton « Précédent » ou geste), elle est remise dès que le contenu est assez haut (il peut
// arriver après un squelette), sauf si la personne touche l'écran entre-temps. Aller vers un autre écran le remet en
// haut (Next, layout-router).
const ATTENTE_MAX_MS = 2_000;

export function Defilement({ children }: { children: ReactNode }) {
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cadre = zone.current;
    if (!cadre) return;
    const positions = new Map<string, number>();
    const adresse = () => location.pathname + location.search;
    let image = 0;
    let restauration = 0;

    function defile() {
      if (restauration || image) return;
      image = requestAnimationFrame(() => {
        image = 0;
        if (cadre) positions.set(adresse(), cadre.scrollTop);
      });
    }
    function arreterRestauration() {
      cancelAnimationFrame(restauration);
      restauration = 0;
    }
    function retour() {
      arreterRestauration();
      const cible = positions.get(adresse()) ?? 0;
      const debut = performance.now();
      const essayer = () => {
        if (!cadre) return;
        if (cadre.scrollHeight - cadre.clientHeight >= cible) {
          cadre.scrollTop = cible;
          if (Math.abs(cadre.scrollTop - cible) <= 1) return arreterRestauration();
        }
        if (performance.now() - debut > ATTENTE_MAX_MS) return arreterRestauration();
        restauration = requestAnimationFrame(essayer);
      };
      restauration = requestAnimationFrame(essayer);
    }

    cadre.addEventListener("scroll", defile, { passive: true });
    cadre.addEventListener("touchstart", arreterRestauration, { passive: true });
    cadre.addEventListener("wheel", arreterRestauration, { passive: true });
    window.addEventListener("popstate", retour);
    return () => {
      cancelAnimationFrame(image);
      arreterRestauration();
      cadre.removeEventListener("scroll", defile);
      cadre.removeEventListener("touchstart", arreterRestauration);
      cadre.removeEventListener("wheel", arreterRestauration);
      window.removeEventListener("popstate", retour);
    };
  }, []);

  return (
    <div
      ref={zone}
      data-defilement=""
      className="fixed inset-0 overflow-y-auto overscroll-x-none overscroll-y-contain"
    >
      {children}
    </div>
  );
}
