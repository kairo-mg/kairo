---
name: fidelite-maquette
description: Construire un écran de Kaïro fidèle à la planche de maquettes v1.6. À utiliser dès qu'on crée ou modifie un écran (page, composant visible) : référence de la planche, composants shadcn/ui thémés, capture de l'application, comparaison à l'œil, vérification à 360 px, clavier, contraste AA, 100dvh et safe-area.
---

# Fidélité à la maquette

La **planche** (`docs/design/planche-interne-v1.6.html`) fait foi pour la **mise en page**. La **charte** (`docs/design/CHARTE-VASES-D-HONNEUR.md`) fait foi pour les **couleurs et les polices** (décision 21). Quand elles se contredisent : charte pour la couleur et la police, planche pour le reste. Ni Figma, ni Storybook, ni skill de design externe.

La comparaison avec la planche se fait **à l'œil**, sur des captures. `toHaveScreenshot` compare l'application à **sa propre** référence, une fois l'écran validé : jamais à la planche.

## Règles qui ne se négocient pas

- **Aucune couleur, taille ni police en dur dans un composant** (règle 10) : pas d'hexadécimal, pas de valeur arbitraire entre crochets (`w-[13px]`), pas de `style=`. L'échelle de Tailwind est permise. Les couleurs et polices de la communauté viennent de la base (variables CSS du thème).
- **Aucun texte en dur** : tout passe par `fr.json` (règle 14).
- **Cibles tactiles de 44 px au moins**, contraste de **4,5 : 1 au moins** (3 : 1 pour un grand texte) (règle 15).
- **Pas de mode sombre** : l'application n'en a pas (celui de la planche ne concerne que la planche).
- **Ton bienveillant** : jamais de classement, de badge lié aux dons, de message culpabilisant (règle 16).

## Pour chaque écran

1. **Ouvrir la référence.** Repérer l'identifiant de l'écran dans `docs/design/reference/manifeste.json`, puis lire `docs/design/reference/<ecran>.png` (outil Read : il affiche l'image). Noter sa taille native :

   | Appareil | Taille de la référence |
   | --- | --- |
   | Téléphone | 402 × 874 px |
   | Tablette | 1058 × 738 px |
   | Ordinateur | 1320 px de large (page entière) |

2. **Lire le code de l'écran dans la planche** pour les valeurs exactes (espacements, tailles, rayons, ombres) : chercher `id:'<ecran>'` dans le fichier pour trouver la fonction `scr...` qui le dessine.
3. **Construire** avec les composants **shadcn/ui thémés** de `@kairo/ui` et les jetons du thème. Pour mobile : `min-h-dvh` (jamais `100vh`), et le bas de page protégé par la zone sûre (`safe-area-inset-bottom`), définie **une fois** comme utilitaire dans le CSS du thème, pas comme valeur arbitraire dans un composant.
4. **Lancer l'application et la capturer à la taille de la référence** :

   ```bash
   pnpm dev                                  # dans un autre terminal
   pnpm capture:app -- --url http://vdh.localhost:3000/<route> --nom <ecran> --largeur 402 --hauteur 874
   pnpm capture:app -- --url http://vdh.localhost:3000/admin/<route> --nom <ecran> --largeur 1320 --hauteur 900 --plein
   ```

   La capture est écrite dans `tmp/captures/<ecran>-<largeur>.png` (dossier ignoré par Git). Le script ne visite **que** `localhost` et `*.localhost`.
5. **Comparer à l'œil** : ouvrir la référence et la capture l'une après l'autre. Chercher les écarts d'**espacement**, de **taille de texte**, d'**alignement**, de **rayon**, de **débordement**. **Ne pas tenir compte** du matériel simulé de la planche (heure « 10:06 », île dynamique, barre du bas, barre de fenêtre du navigateur), des polices de secours (Source Serif 4 et Manrope ne sont pas dans le dépôt) et des couleurs dérivées non corrigées. Corriger, recapturer, recommencer jusqu'à ce qu'il ne reste aucun écart visible.
6. **Vérifier** :
   - **À 360 px** (écrans téléphone, sans référence) : `pnpm capture:app -- --url <adresse> --nom <ecran> --verifier-360`. Aucun débordement horizontal, aucun bouton coupé ni texte de bouton tronqué. Le script sort en erreur sinon.
   - **Au clavier** : Tab parcourt les éléments dans l'ordre visuel, le focus est toujours visible, Entrée et Espace activent les boutons, Échap ferme un panneau.
   - **Contraste AA** : 4,5 : 1 (3 : 1 grand texte). **La planche elle-même ne l'atteint pas partout** (27 textes sur 2 383) : l'application doit l'atteindre quand même. Le doré `#CEAD1E` ne va **jamais** sur le vert principal `#006C69` (2,87 : 1) ni sur du blanc ; seulement sur un vert foncé, pour de grands textes. Voir `docs/design/reference/LISEZ-MOI.md`.
   - **Zones tactiles** de 44 px, **`100dvh`** et **zone sûre** sur mobile.
7. **Joindre les captures à la demande de fusion** : les captures « après » (`tmp/captures/`). GitHub n'accepte pas leur téléversement par la ligne de commande : les glisser dans la description, ou les prendre dans l'artefact de la CI. Les captures « avant » sont un artefact de la CI (V01-13).
8. **Une fois l'écran validé**, ajouter un `toHaveScreenshot` pour cet écran (projets Playwright de V01-17) : la référence de l'application est produite **dans l'image Docker de Playwright**, pas sur le poste.

## Commandes

| Commande | Effet |
| --- | --- |
| `pnpm capture:planche` | Refait les 52 références de la planche (Docker, sans réseau) |
| `pnpm capture:planche -- --verifier` | Vérifie qu'elles n'ont pas changé |
| `pnpm capture:planche -- --contraste` | Audit AA de la planche, avant et après le correctif de la charte |
| `pnpm capture:app -- --url … --nom … --largeur … --hauteur …` | Capture l'application locale |
| `pnpm capture:app -- … --verifier-360` | Vérification à 360 px |

Docker doit tourner. L'application doit écouter sur toutes les interfaces (c'est le cas de `next dev` et `next start`).

## Ce que cette méthode ne fait pas

- Elle ne remplace pas un essai sur un **vrai iPhone et un vrai Android** (case du modèle de demande de fusion, à partir de V01-14) : WebKit sous Linux n'est pas Safari.
- Elle ne compare pas au pixel : l'œil juge la fidélité, le test automatique garde la non-régression.
