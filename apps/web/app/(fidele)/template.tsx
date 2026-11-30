import type { ReactNode } from "react";
import { Actualiser } from "./actualiser";

// Lot P4 · Le passage d'un écran à l'autre de l'espace fidèle. Contrairement à layout.tsx (monté une fois, gardé d'un
// écran à l'autre), un template est RECRÉÉ à chaque changement d'écran (accueil, agenda, « Moi »…) : son animation joue
// donc à chaque fois. Elle ne retarde rien : 120 ms, en partant d'une opacité de 0,6 (jamais 0). Rien si le téléphone
// demande de réduire les animations (motion-safe:).
// Changer d'onglet DANS un écran (« Moi » ?onglet=) ne change que l'adresse de recherche : le template n'est pas recréé
// (e2e/natif.spec.ts le vérifie).
// Lot F2 · « Tirer pour actualiser » enveloppe chaque écran (actualiser.tsx) ; la barre d'onglets n'est pas dedans.
export default function FideleTemplate({ children }: { children: ReactNode }) {
  return (
    <div data-ecran-fidele="" className="motion-safe:animate-changement-ecran">
      <Actualiser>{children}</Actualiser>
    </div>
  );
}
