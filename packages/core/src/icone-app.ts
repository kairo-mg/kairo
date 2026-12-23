import { hexVersRgb } from "./contrast";
import { hexColorSchema } from "./schemas/theme";

// L'icône de l'application installée (écran d'accueil du téléphone), dessinée en SVG puis rendue en PNG par la route
// /icone/[taille] (apps/web). Proposition C validée par Melki le 23 décembre 2026 : le logo de l'église posé en relief
// sur sa couleur principale, avec la lumière et le verre dessinés DANS l'image.
//
// Pourquoi dessiner le verre soi-même : le vrai « Liquid Glass » d'iOS 26 (icône en couches) est réservé aux apps
// natives. Pour une app installée depuis Safari, l'iPhone ne reçoit qu'une image plate, sur laquelle il pose seulement
// un léger effet de verre (une bande un peu grisée en bas). D'où aussi le logo remonté (centre à 48 %) : il reste au
// dessus de cette bande.
//
// Marque blanche (règle 8) : rien n'est propre à une église. Les couleurs viennent de SA couleur principale (éclaircie
// en haut, assombrie en bas), le logo est SON logo, avec ses couleurs à lui : le relief n'ajoute que de la lumière et
// de l'ombre, calculées sur la forme du logo (sa transparence), jamais une couleur.
//
// SÉCURITÉ : ce texte devient une image SVG. Rien de libre n'y entre : les couleurs sont relues (« #rrggbb » seulement,
// sinon on renonce au fond de couleur), et le logo n'est accepté qu'en données base64 d'un type image connu.

export const APP_ICON_VIEWBOX = 1024;

// Le logo occupe 82 % du carré (ses propres marges en plus) : assez grand pour remplir l'icône comme celles des apps
// natives, assez petit pour rester entier quand le téléphone arrondit les coins.
const LOGO = 0.82;
const CENTRE_LOGO = 0.48;
const RAYON = 230; // l'arrondi d'iOS à 1024 px, pour le bord de verre

const LOGO_EN_DONNEES = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/;

export type AppIconColors = {
  top: string;
  middle: string;
  bottom: string;
  glow: string;
};

const enHex = (rgb: readonly number[]) =>
  `#${rgb.map((canal) => Math.round(canal).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

// Mélange une couleur avec du blanc (part > 0) ou du noir (part < 0)
function melanger(hex: string, part: number): string {
  const cible = part > 0 ? 255 : 0;
  const poids = Math.abs(part);
  return enHex(hexVersRgb(hex).map((canal) => canal * (1 - poids) + cible * poids));
}

// Les teintes du fond, tirées de la couleur principale. Pour #006C69 (Vases d'honneur) : #127674 en haut, #006663 au
// milieu, #004644 en bas, et un halo #338987 derrière le logo.
export function appIconColors(primary: string): AppIconColors | null {
  if (!hexColorSchema.safeParse(primary).success) return null;
  return {
    top: melanger(primary, 0.07),
    middle: melanger(primary, -0.06),
    bottom: melanger(primary, -0.35),
    glow: melanger(primary, 0.2),
  };
}

// Le dessin complet, à la taille demandée. Sans couleur principale valide : null (la route garde le fond uni du
// thème). Sans logo : le fond seul (la route pose l'initiale de l'église par-dessus).
export function appIconSvg({
  size,
  primary,
  logo,
  glassEdge = false,
}: {
  size: number;
  primary: string | null | undefined;
  logo: string | null;
  // Le fin bord de verre suit l'arrondi d'iOS : seulement pour l'icône de l'iPhone (Android découpe en cercle)
  glassEdge?: boolean;
}): string | null {
  const couleurs = primary ? appIconColors(primary) : null;
  if (couleurs === null) return null;
  const S = APP_ICON_VIEWBOX;
  const cote = Math.round(S * LOGO);
  const x = Math.round((S - cote) / 2);
  const y = Math.round(S * CENTRE_LOGO - cote / 2);
  const logoSur = logo !== null && LOGO_EN_DONNEES.test(logo) ? logo : null;
  const image = (attributs: string) =>
    `<image href="${logoSur}" x="${x}" y="${y}" width="${cote}" height="${cote}" preserveAspectRatio="xMidYMid meet" ${attributs}/>`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${S} ${S}">`,
    "<defs>",
    `<linearGradient id="fond" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${couleurs.top}"/><stop offset="0.55" stop-color="${couleurs.middle}"/><stop offset="1" stop-color="${couleurs.bottom}"/></linearGradient>`,
    `<radialGradient id="halo" cx="0.5" cy="0.42" r="0.55"><stop offset="0" stop-color="${couleurs.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${couleurs.glow}" stop-opacity="0"/></radialGradient>`,
    '<radialGradient id="reflet" cx="0.5" cy="0" r="0.7" gradientTransform="translate(0.5 0) scale(1 0.6) translate(-0.5 0)"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.22"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>',
    '<linearGradient id="bord" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.08"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0.22"/></linearGradient>',
    // La lumière sur le logo : claire en haut, rien au milieu, sombre en bas (posée seulement là où est le logo)
    '<linearGradient id="modele" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.3"/><stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.25"/></linearGradient>',
    // Le relief : une ombre douce sous le logo, un liseré de lumière sur le haut des formes, une ombre sur le bas
    '<filter id="relief" x="-15%" y="-15%" width="130%" height="140%" color-interpolation-filters="sRGB">',
    '<feGaussianBlur in="SourceAlpha" stdDeviation="20"/><feOffset dy="18"/>',
    '<feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0.05 0 0 0 0 0.04 0 0 0 0.45 0" result="ombre"/>',
    '<feOffset in="SourceAlpha" dy="5" result="basLumiere"/><feGaussianBlur in="basLumiere" stdDeviation="3" result="basLumiere"/>',
    '<feComposite in="SourceAlpha" in2="basLumiere" operator="arithmetic" k2="1" k3="-1" result="lumiere"/>',
    '<feColorMatrix in="lumiere" type="matrix" values="0 0 0 0 1 0 0 0 0 0.97 0 0 0 0 0.85 0 0 0 0.75 0" result="lumiere"/>',
    '<feOffset in="SourceAlpha" dy="-6" result="hautOmbre"/><feGaussianBlur in="hautOmbre" stdDeviation="4" result="hautOmbre"/>',
    '<feComposite in="SourceAlpha" in2="hautOmbre" operator="arithmetic" k2="1" k3="-1" result="creux"/>',
    '<feColorMatrix in="creux" type="matrix" values="0 0 0 0 0.45 0 0 0 0 0.33 0 0 0 0 0 0 0 0 0.5 0" result="creux"/>',
    '<feMerge><feMergeNode in="ombre"/><feMergeNode in="SourceGraphic"/><feMergeNode in="lumiere"/><feMergeNode in="creux"/></feMerge>',
    "</filter>",
    logoSur ? `<mask id="forme" mask-type="alpha">${image("")}</mask>` : "",
    "</defs>",
    `<rect width="${S}" height="${S}" fill="url(#fond)"/>`,
    `<rect width="${S}" height="${S}" fill="url(#halo)"/>`,
    `<rect width="${S}" height="${S}" fill="url(#reflet)"/>`,
    logoSur ? image('filter="url(#relief)"') : "",
    logoSur
      ? `<rect x="${x}" y="${y}" width="${cote}" height="${cote}" fill="url(#modele)" mask="url(#forme)"/>`
      : "",
    glassEdge
      ? `<rect x="4" y="4" width="${S - 8}" height="${S - 8}" rx="${RAYON - 4}" fill="none" stroke="url(#bord)" stroke-width="8"/>`
      : "",
    "</svg>",
  ].join("");
}
