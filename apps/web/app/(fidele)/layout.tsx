import type { ReactNode } from "react";
import { BarreFidele } from "./barre-fidele";

// Lot F · L'espace fidèle : la barre d'onglets du bas vit ICI, dans la mise en page commune, et non plus dans chaque
// page. Elle reste à l'écran d'un onglet à l'autre (rien ne clignote, l'onglet actif change aussitôt), pendant que la
// page suivante se prépare (loading.tsx : un squelette s'affiche dès le toucher).
export default function FideleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* Une petite entrée à chaque écran (coupée si l'on réduit les animations) */}
      <div className="motion-safe:animate-entree">{children}</div>
      <BarreFidele />
    </>
  );
}
