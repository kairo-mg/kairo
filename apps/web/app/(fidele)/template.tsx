import type { ReactNode } from "react";
import { Actualiser } from "./actualiser";

// Le cadre de chaque écran de l'espace fidèle. Contrairement à layout.tsx (monté une fois, gardé d'un écran à l'autre),
// un template est RECRÉÉ à chaque changement d'écran (accueil, agenda, « Moi »…).
// Lot V1c · Plus d'animation d'entrée (lot P4) : comme les onglets d'une application native, l'écran apparaît d'un coup,
// sans fondu ni glissement qui donnaient une impression de clignotement.
// Changer d'onglet DANS un écran (« Moi » ?onglet=) ne change que l'adresse de recherche : le template n'est pas recréé
// (e2e/natif.spec.ts le vérifie).
// Lot F2 · « Tirer pour actualiser » enveloppe chaque écran (actualiser.tsx) ; la barre d'onglets n'est pas dedans.
export default function FideleTemplate({ children }: { children: ReactNode }) {
  return (
    <div data-ecran-fidele="">
      <Actualiser>{children}</Actualiser>
    </div>
  );
}
