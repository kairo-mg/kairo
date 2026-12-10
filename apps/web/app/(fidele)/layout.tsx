import { Suspense, type ReactNode } from "react";
import { getVisiteAFaire } from "../../lib/auth";
import { Visite } from "../visite";
import { BarreFidele } from "./barre-fidele";
import { Defilement } from "./defilement";

// Lot F · L'espace fidèle : la barre d'onglets du bas vit ICI, dans la mise en page commune, et non plus dans chaque
// page. Un layout reste monté d'un écran à l'autre : la barre ne clignote jamais et l'onglet actif change aussitôt,
// pendant que l'écran suivant se prépare.
// Lot P4 · Le passage d'un écran à l'autre est dans template.tsx (recréé à chaque écran) ; la barre reste HORS du
// template, sinon elle serait recréée elle aussi.
// Visite guidée · Posée ICI, dans la mise en page, et non dans la page d'accueil : changer les paramètres de l'adresse
// (?visite=1) remonte la page entière, alors que la mise en page reste montée ; la visite n'est montrée que sur l'accueil.
// Encore à montrer à ce compte ? Lu dans le jeton déjà vérifié (getClaims, sans appel à la base).
// Lot R3 · Les écrans défilent dans un cadre (defilement.tsx) ; la barre d'onglets est À CÔTÉ, jamais emportée par le
// rebond du téléphone.
export default async function FideleLayout({ children }: { children: ReactNode }) {
  const visite = await getVisiteAFaire("fidele");
  return (
    <>
      <Defilement>{children}</Defilement>
      <BarreFidele />
      <Suspense fallback={null}>
        <Visite espace="fidele" aFaire={visite} />
      </Suspense>
    </>
  );
}
