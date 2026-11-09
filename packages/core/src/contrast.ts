// Contraste entre deux couleurs, selon les règles d'accessibilité WCAG 2.
// Le texte doit atteindre au moins 4,5 : 1 (le cahier l'exige partout, section 6.5, pour les aînés) ; un grand
// texte (24 px et plus, ou 18,66 px gras) au moins 3 : 1.
// Servira aussi à la console en 2027, pour refuser une couleur illisible à la création d'une communauté.
//
// (scripts/lib/contraste.mjs répète ce calcul pour les scripts de développement, qui ne peuvent pas importer du
// TypeScript : un test des deux côtés vérifie les mêmes valeurs connues.)

export type Rgb = readonly [number, number, number];

const HEX = /^#[0-9a-fA-F]{6}$/;

export const BLANC = "#FFFFFF";
export const NOIR = "#000000";

// « #006C69 » -> [0, 108, 105]
export function hexVersRgb(hex: string): Rgb {
  if (!HEX.test(hex)) {
    throw new Error(`Couleur invalide : ${hex}`);
  }
  const lire = (debut: number) => Number.parseInt(hex.slice(debut, debut + 2), 16);
  return [lire(1), lire(3), lire(5)];
}

function lineaire(canal: number): number {
  const c = canal / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexVersRgb(hex);
  return 0.2126 * lineaire(r) + 0.7152 * lineaire(g) + 0.0722 * lineaire(b);
}

export function contrastRatio(couleurA: string, couleurB: string): number {
  const a = luminance(couleurA);
  const b = luminance(couleurB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// La couleur du texte à poser SUR un fond : blanc ou noir, selon celle qui se lit le mieux.
// Le bouton principal d'une communauté prend ainsi son texte tout seul : un fond clair donne du noir.
export function readableForeground(fond: string): typeof BLANC | typeof NOIR {
  return contrastRatio(fond, BLANC) >= contrastRatio(fond, NOIR) ? BLANC : NOIR;
}
