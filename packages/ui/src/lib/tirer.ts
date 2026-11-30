// Lot F2 · Le calcul du geste « tirer pour actualiser » (composant tirer-pour-actualiser.tsx), à part pour être testé.
//
// La page suit le doigt avec une résistance croissante, comme le rebond d'iOS : elle avance vite au début, puis de
// moins en moins, sans jamais dépasser DISTANCE_MAX. Au-delà de SEUIL_ACTUALISER, relâcher actualise l'écran ; pendant
// l'actualisation, la page reste descendue de DISTANCE_TENUE (la roue reste visible). Distances en pixels CSS.
export const DISTANCE_MAX = 120;
export const SEUIL_ACTUALISER = 64;
export const DISTANCE_TENUE = 56;
// En deçà, on ne sait pas encore si le doigt tire vers le bas ou fait défiler de côté (un carrousel)
export const SEUIL_DECISION = 8;

const RESISTANCE = 0.55;

// La distance parcourue par la page pour un doigt descendu de `doigt` pixels
export function distanceTiree(doigt: number): number {
  if (!Number.isFinite(doigt) || doigt <= 0) return 0;
  return DISTANCE_MAX * (1 - 1 / ((doigt * RESISTANCE) / DISTANCE_MAX + 1));
}

export function doitActualiser(distance: number): boolean {
  return distance >= SEUIL_ACTUALISER;
}

// Le geste est-il un « tirer vers le bas » ? null tant que le doigt n'a pas assez bougé pour le dire.
export function estUnTirer(dx: number, dy: number): boolean | null {
  if (Math.abs(dx) < SEUIL_DECISION && Math.abs(dy) < SEUIL_DECISION) return null;
  return dy > 0 && dy > Math.abs(dx);
}
