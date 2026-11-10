// Règles 10 et 14 de CLAUDE.md, vérifiées par la CI (V01-13). Sans dépendance (règle 20).
//
// Dans un composant (.tsx), on refuse :
//   1. un hexadécimal de couleur (#fff, #006C69) ;
//   2. une VALEUR arbitraire de Tailwind entre crochets (w-[13px], text-[0.8rem], bg-[color-mix(...)]) ;
//   3. l'attribut style= ;
//   4. un texte en dur dans un attribut lu par les personnes (aria-label, title, alt, placeholder).
//
// On AUTORISE les SÉLECTEURS de variantes entre crochets, que shadcn/ui emploie légitimement : ils sont suivis de
// « : » (has-data-[icon=inline-end]:pr-2, [&_svg]:size-4, [&_svg:not([class*='size-'])]:size-4).
// Une valeur, elle, termine le nom d'une classe : elle n'est PAS suivie de « : ».
//
// Seule exception, écrite dans CLAUDE.md (règle 10) : style= dans apps/web/app/layout.tsx, pour poser les variables
// CSS du thème de la communauté. Le reste du dossier app/ n'est PAS exempté.

export const FICHIER_EXEMPTE_STYLE = "apps/web/app/layout.tsx";

// Le texte d'une ligne sans son commentaire de fin de ligne. « https://x » n'est pas touché : il n'a pas d'espace avant « // ».
function sansCommentaire(ligne) {
  const texte = ligne.trim();
  if (texte.startsWith("//") || texte.startsWith("*") || texte.startsWith("/*")) return "";
  return ligne.replace(/\s\/\/.*$/, "");
}

// Le crochet fermant qui correspond au crochet ouvrant à `debut`, en comptant les crochets imbriqués
function fermeture(texte, debut) {
  let profondeur = 0;
  for (let i = debut; i < texte.length; i++) {
    if (texte[i] === "[") profondeur++;
    else if (texte[i] === "]") {
      profondeur--;
      if (profondeur === 0) return i;
    }
  }
  return -1;
}

// Les valeurs arbitraires d'une ligne : « w-[13px] » (nom + crochets) ou une propriété « [mask-type:alpha] ».
export function valeursArbitraires(ligne) {
  const trouvees = [];
  for (let i = 0; i < ligne.length; i++) {
    if (ligne[i] !== "[") continue;
    const fin = fermeture(ligne, i);
    if (fin === -1) continue;
    const avant = ligne[i - 1];
    const apres = ligne[fin + 1];
    const contenu = ligne.slice(i + 1, fin);
    const apresUnNom = avant === "-"; // « w-[13px] » : le crochet suit le nom de la classe
    const debutDeJeton = avant === undefined || /[\s"'`]/.test(avant);
    const estPropriete = debutDeJeton && /^[a-z][a-z-]*:/.test(contenu);
    if ((apresUnNom || estPropriete) && apres !== ":") {
      // On remonte au début du jeton pour afficher « rounded-[min(...)] » en entier
      let debutJeton = i;
      while (debutJeton > 0 && !/[\s"'`]/.test(ligne[debutJeton - 1] ?? " ")) debutJeton--;
      trouvees.push(ligne.slice(debutJeton, fin + 1));
    }
    // On saute le contenu : les crochets internes d'un sélecteur ne sont pas des valeurs
    i = fin;
  }
  return trouvees;
}

const HEXA = /#[0-9a-fA-F]{3,8}\b/;
const STYLE = /(^|[\s{(])style\s*=/;
// aria-label="Fermer", title='Fermer', alt={"Fermer"}, placeholder={`Nom`} ; alt="" (image décorative) est permis
// Chaque sorte de guillemet se ferme sur elle-même (\x60 = accent grave), pour qu'une apostrophe dans "l'église" ne coupe pas le texte.
const ATTRIBUT_TEXTE =
  /\b(?:aria-label|title|alt|placeholder)\s*=\s*(?:\{\s*)?(?:"[^"$]*[A-Za-zÀ-ÿ][^"$]*"|'[^'$]*[A-Za-zÀ-ÿ][^'$]*'|\x60[^\x60$]*[A-Za-zÀ-ÿ][^\x60$]*\x60)/;

// Les infractions d'un fichier : [{ ligne, regle, extrait }]
export function controlerFichier(chemin, contenu) {
  const infractions = [];
  const lignes = contenu.split("\n");
  lignes.forEach((brute, index) => {
    const ligne = sansCommentaire(brute);
    if (ligne.trim() === "") return;
    const ajouter = (regle, extrait) =>
      infractions.push({ chemin, ligne: index + 1, regle, extrait: extrait.trim().slice(0, 100) });

    const hexa = HEXA.exec(ligne);
    if (hexa) ajouter("hexadecimal", hexa[0]);
    for (const valeur of valeursArbitraires(ligne)) ajouter("valeur-arbitraire", valeur);
    if (STYLE.test(ligne) && chemin !== FICHIER_EXEMPTE_STYLE) ajouter("style", "style=");
    const texte = ATTRIBUT_TEXTE.exec(ligne);
    if (texte) ajouter("texte-en-dur", texte[0]);
  });
  return infractions;
}
