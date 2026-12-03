import localFont from "next/font/local";

// Montserrat : la police de la charte de Vases d'honneur pour le web. Le fichier est dans le dépôt
// (avec sa licence OFL), donc l'application ne fait AUCUN appel à Google Fonts : pas de fuite d'adresse IP
// vers un tiers, et un rendu identique partout. La police choisie par la communauté viendra de la base
// (V01-10, V01-20) ; ici on charge seulement le fichier et on expose une variable CSS.
export const montserrat = localFont({
  src: "./fonts/montserrat/montserrat-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-montserrat",
  display: "swap",
});

// Socle de la planche (décision 31) : Source Serif 4, la police des citations bibliques de la planche (verset du jour).
// Même principe que Montserrat : le fichier est dans le dépôt (licence OFL), aucun appel à Google Fonts.
export const sourceSerif = localFont({
  src: "./fonts/source-serif-4/source-serif-4-latin-wght-normal.woff2",
  weight: "200 900",
  variable: "--font-source-serif",
  display: "swap",
});
