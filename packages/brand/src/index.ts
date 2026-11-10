// ---------------------------------------------------------------------------
// La marque KAÏRO elle-même (V01-12). Pas celle d'une église.
//
// Où elle s'affiche : la console (1.1.0), le site vitrine (1.3.0) et les PDF. JAMAIS aux fidèles : leur application
// porte le nom, le logo et les couleurs de LEUR église, qui viennent de la base (V01-10, thème par rôles).
//
// Ce paquet ne contient donc aucune couleur d'église (décision 5) : ni le vert de Vases d'honneur, ni aucune autre.
// Les valeurs par défaut de l'application des fidèles (noir sur blanc, gris, bleu générique) restent dans
// apps/web/app/globals.css, leur seule source : l'église les remplace à l'exécution.
// ---------------------------------------------------------------------------

export const kairoBrand = {
  colors: {
    // Le jaune de Kaïro (valeur donnée par l'équipe, le 9 novembre 2026)
    primary: "#F2B544",
  },
  fonts: {
    // Montserrat : titres et texte. Chargée par next/font/local dans chaque application (licence OFL).
    heading: "Montserrat",
    body: "Montserrat",
  },
} as const;

export type KairoBrand = typeof kairoBrand;
