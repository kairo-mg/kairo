// Lot 31 · V07-06 · Les graphiques du tableau de bord, dessinés en SVG par le serveur (aucune bibliothèque : règle 20).
// Ici, le calcul pur : une échelle « ronde » et les coordonnées des points. Les couleurs viennent du thème (classes
// stroke-*/fill-* dans le composant, règle 10) ; ces fonctions ne rendent que des nombres.

// Un maximum d'axe « rond » au-dessus de la plus grande valeur (1, 2, 2,5 ou 5 × 10ⁿ), jamais 0
export function maximumRond(valeurs: readonly (number | null)[]): number {
  const max = Math.max(0, ...valeurs.filter((v): v is number => v !== null && Number.isFinite(v)));
  if (max <= 0) return 1;
  const puissance = 10 ** Math.floor(Math.log10(max));
  for (const pas of [1, 2, 2.5, 5, 10]) {
    if (pas * puissance >= max) return pas * puissance;
  }
  return 10 * puissance;
}

// margeCote : à gauche et à droite, plus large quand les graduations sont des montants (« 12,5 k $ »)
export type Cadre = { largeur: number; hauteur: number; marge: number; margeCote?: number };

// L'abscisse du point i sur n (n ≥ 1), dans le cadre
export function abscisse(i: number, n: number, cadre: Cadre): number {
  const cote = cadre.margeCote ?? cadre.marge;
  if (n <= 1) return cadre.largeur / 2;
  return cote + (i * (cadre.largeur - 2 * cote)) / (n - 1);
}

// L'ordonnée d'une valeur (0 en bas du cadre, maximum en haut)
export function ordonnee(valeur: number, maximum: number, cadre: Cadre): number {
  const utile = cadre.hauteur - 2 * cadre.marge;
  return cadre.hauteur - cadre.marge - (Math.max(0, valeur) / Math.max(maximum, 1e-9)) * utile;
}

// Les segments d'une ligne : une valeur absente (semaine sans culte) coupe la ligne au lieu de la faire tomber à 0
export function segments(
  valeurs: readonly (number | null)[],
  maximum: number,
  cadre: Cadre,
): string[] {
  const traits: string[] = [];
  let courant: string[] = [];
  valeurs.forEach((v, i) => {
    if (v === null) {
      if (courant.length > 0) traits.push(courant.join(" "));
      courant = [];
      return;
    }
    courant.push(
      `${abscisse(i, valeurs.length, cadre).toFixed(1)},${ordonnee(v, maximum, cadre).toFixed(1)}`,
    );
  });
  if (courant.length > 0) traits.push(courant.join(" "));
  return traits;
}
