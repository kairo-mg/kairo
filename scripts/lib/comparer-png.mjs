// Socle de la planche (3 décembre 2026) · Comparer deux images de MÊME taille, pixel par pixel, sans dépendance
// (règle 20) : on reçoit les pixels déjà décodés (RGBA, 4 octets par pixel ; Playwright fournit le décodeur PNG).
//
// Un pixel est « différent » si l'un de ses canaux (rouge, vert, bleu) s'écarte de plus de `seuil` (0 à 255) : de
// petits écarts d'anticrénelage ne comptent pas. Les zones masquées (matériel simulé de la planche : barre d'état,
// île, indicateur du bas, coins arrondis) ne comptent ni comme différentes ni dans le total.
//
// Rend : le nombre de pixels différents, le total comparé, le ratio, et une image des différences (RGBA) : en rouge
// ce qui diffère, la référence en gris pâle ailleurs, en bleu pâle les zones masquées.

/** @typedef {[number, number, number, number]} Rectangle x, y, largeur, hauteur */

export function dansUnMasque(x, y, masques) {
  return masques.some(([mx, my, ml, mh]) => x >= mx && x < mx + ml && y >= my && y < my + mh);
}

/**
 * @param {Uint8Array} reference pixels RGBA de la référence
 * @param {Uint8Array} application pixels RGBA de l'application
 * @param {{ largeur: number, hauteur: number, masques?: Rectangle[], seuil?: number }} options
 */
export function comparerPixels(
  reference,
  application,
  { largeur, hauteur, masques = [], seuil = 32 },
) {
  const attendu = largeur * hauteur * 4;
  if (reference.length !== attendu || application.length !== attendu) {
    throw new Error(
      `Tailles différentes : ${largeur} × ${hauteur} attendus (${attendu} octets), reçu ${reference.length} et ${application.length}`,
    );
  }
  const diff = new Uint8Array(attendu);
  let differents = 0;
  let total = 0;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const i = (y * largeur + x) * 4;
      if (dansUnMasque(x, y, masques)) {
        diff.set([200, 220, 255, 255], i);
        continue;
      }
      total++;
      const ecart = Math.max(
        Math.abs(reference[i] - application[i]),
        Math.abs(reference[i + 1] - application[i + 1]),
        Math.abs(reference[i + 2] - application[i + 2]),
      );
      if (ecart > seuil) {
        differents++;
        diff.set([230, 30, 40, 255], i);
      } else {
        // La référence en gris pâle : on voit où l'on est, et les différences ressortent
        const gris = Math.round(
          0.299 * reference[i] + 0.587 * reference[i + 1] + 0.114 * reference[i + 2],
        );
        const pale = Math.round(255 - (255 - gris) * 0.25);
        diff.set([pale, pale, pale, 255], i);
      }
    }
  }
  return { differents, total, ratio: total === 0 ? 0 : differents / total, diff };
}

// Les masques du matériel simulé d'un téléphone de la planche (402 × 874, .screen) : barre d'état et île (54 px du
// haut), indicateur du bas, et les quatre coins arrondis (rayon 55 px : hors de l'écran dans la référence).
export const MASQUES_TELEPHONE = [
  [0, 0, 402, 54],
  [134, 856, 134, 18],
  [0, 0, 55, 55],
  [347, 0, 55, 55],
  [0, 819, 55, 55],
  [347, 819, 55, 55],
];
