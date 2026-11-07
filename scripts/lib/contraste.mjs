// Calcul du contraste entre deux couleurs, selon les règles d'accessibilité WCAG 2.
// Le texte doit atteindre au moins 4,5 : 1 (AA), ou 3 : 1 s'il est « grand » (24 px et plus, ou 18,66 px et plus
// en gras). Le cahier exige 4,5 : 1 partout pour le texte (section 6.5, aînés) ; la valeur de 3 : 1 pour les
// grands textes est celle de la norme.

// Une couleur est un tableau [rouge, vert, bleu], chaque valeur de 0 à 255
function lineaire(canal) {
  const c = canal / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance([r, g, b]) {
  return 0.2126 * lineaire(r) + 0.7152 * lineaire(g) + 0.0722 * lineaire(b);
}

export function rapportContraste(couleurA, couleurB) {
  const a = luminance(couleurA);
  const b = luminance(couleurB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// « #006C69 » -> [0, 108, 105]
export function depuisHex(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    throw new Error(`Couleur invalide : ${hex}`);
  }
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

// Un texte est « grand » à partir de 24 px, ou de 18,66 px s'il est gras (700 et plus)
export function estGrandTexte(taillePx, graisse) {
  return taillePx >= 24 || (taillePx >= 18.66 && graisse >= 700);
}

export function seuilAA(taillePx, graisse) {
  return estGrandTexte(taillePx, graisse) ? 3 : 4.5;
}

// Mélange une couleur translucide sur un fond opaque
export function melanger([r, g, b], alpha, [fr, fg, fb]) {
  return [r * alpha + fr * (1 - alpha), g * alpha + fg * (1 - alpha), b * alpha + fb * (1 - alpha)];
}
