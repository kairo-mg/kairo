import type { ReactNode } from "react";
import { BarreFidele } from "./barre-fidele";

// Lot F · L'espace fidèle : la barre d'onglets du bas vit ICI, dans la mise en page commune, et non plus dans chaque
// page. Un layout reste monté d'un écran à l'autre : la barre ne clignote jamais et l'onglet actif change aussitôt,
// pendant que l'écran suivant se prépare.
// Lot P4 · Le passage d'un écran à l'autre est dans template.tsx (recréé à chaque écran) ; la barre reste HORS du
// template, sinon elle serait recréée elle aussi.
export default function FideleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <BarreFidele />
    </>
  );
}
