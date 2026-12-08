# Références de la planche v1.6

Une capture de **chacun des 51 écrans** de la planche `docs/design/planche-interne-v1.6.html`, à sa **largeur native**, avec les couleurs et la police de la **charte** de Vases d'honneur. Elles servent à construire un écran de l'application en le **comparant à l'œil** avec sa référence (méthode : `.claude/skills/fidelite-maquette/SKILL.md`).

> Ces images ne servent **jamais** de test automatique. `toHaveScreenshot` compare l'application à **sa propre** référence, une fois l'écran validé, jamais à la planche (décision du 7 novembre 2026).

## Règle

- **La planche fait foi pour la mise en page** : espacements, tailles, alignements, rayons, ombres.
- **La charte fait foi pour les couleurs et les polices** (décision 21).
- Quand les deux se contredisent, on suit la charte pour la couleur et la police, et la planche pour la mise en page.

## Les fichiers

| Fichier | Contenu |
| --- | --- |
| `<ecran>.png` | La référence d'un écran (le nom est l'identifiant de l'écran dans la planche) |
| `manifeste.json` | Pour chaque écran : appareil, dimensions, poids et empreinte `sha256`. Version de Playwright et de Chromium. Le correctif appliqué |

**Ne modifiez jamais une image à la main.** Pour la refaire : `pnpm capture:planche`.

## Les largeurs natives (pas 390 ni 1280)

La planche dessine chaque écran à une seule taille. Pour la comparaison, on utilise **la même taille d'affichage** que la référence.

| Appareil | Écrans | Taille de la référence |
| --- | --- | --- |
| Téléphone | 17 | **402 × 874 px** (la taille d'un iPhone 16 Pro) |
| Tablette | 1 | **1058 × 738 px** (l'écran, dans un cadre de 1100 × 780) |
| Ordinateur | 34 | **1320 px de large**, la hauteur varie (c'est la page entière) |

Les projets Playwright de V01-17 (iPhone 14 : 390 px, Pixel 7 : 412 px, ordinateur : 1280 px) servent aux **tests de parcours**. Pour une comparaison de fidélité, on fixe explicitement la taille de la référence (`pnpm capture:app`, voir le skill). En plus, tout écran téléphone est **vérifié à 360 px** (aucun débordement horizontal, aucun bouton coupé), sans référence.

## Le correctif de la charte

Seules **cinq variables** de la planche ont un équivalent dans la charte. Chaque valeur renvoie à sa ligne de [`CHARTE-VASES-D-HONNEUR.md`](../CHARTE-VASES-D-HONNEUR.md). Le tableau est dans `scripts/capture-planche.mjs` (`CORRECTIF`) et dans `manifeste.json`.

| Variable de la planche | Planche | Charte | Ligne de la charte |
| --- | --- | --- | --- |
| `--a-teal` (vert principal) | `#00726B` | `#006C69` | 20 (`brand-primary`), 94 |
| `--accent` (accent de la planche) | `#00726B` | `#006C69` | 20 (`brand-primary`), 94 |
| `--a-gold` (doré) | `#D1AE24` | `#CEAD1E` | 23 (`brand-secondary`), 95 |
| `--a-red` (rouge) | `#B3202C` | `#B01E29` | 34 (rouge pourpre), 96 |
| `--f-body` (police du texte) | Inter | Montserrat | 62, 98 |

**Non corrigées**, faute d'équivalent dans la charte : les teintes dérivées (`--a-teal-d`, `--a-teal-n`, `--a-teal-l`, `--a-gold-d`, `--a-gold-l`, `--a-red-l`), les gris de texte et de fond, les couleurs d'état (orange…).

## Contraste AA après le correctif

Mesuré avec `pnpm capture:planche -- --contraste` (texte courant : 4,5 : 1 au moins ; grand texte, 24 px et plus ou 18,66 px gras : 3 : 1).

| Paire | Planche | Charte | AA texte courant | AA grand texte |
| --- | --- | --- | --- | --- |
| Vert sur blanc | 5,80 : 1 | **6,27 : 1** | oui | oui |
| Blanc sur vert (bouton principal) | 5,80 : 1 | **6,27 : 1** | oui | oui |
| Vert sur teinte claire `#E3F1EF` | 5,00 : 1 | **5,40 : 1** | oui | oui |
| Vert sur gris de fond `#F3F6F5` | 5,34 : 1 | **5,77 : 1** | oui | oui |
| Rouge sur blanc | 6,65 : 1 | **6,85 : 1** | oui | oui |
| Blanc sur rouge (pastille) | 6,65 : 1 | **6,85 : 1** | oui | oui |
| Rouge sur teinte claire `#FBE9EA` | 5,68 : 1 | **5,86 : 1** | oui | oui |
| Doré sur vert foncé `#0B4F4A` | 4,39 : 1 | **4,31 : 1** | non | oui |
| **Doré sur vert `#006C69`** | 2,92 : 1 | **2,87 : 1** | **non** | **non** |
| Doré sur blanc | 2,14 : 1 | **2,18 : 1** | non | non |

**Mesure sur les 51 écrans** (2 303 textes visibles, lot V2, 3 décembre 2026) : **aucun texte sous le seuil AA.** Les 27 textes relevés avant le lot V2 (22 séparateurs « / » à 1,47 : 1, 5 petits textes gris entre 4 et 4,5 : 1) ont été corrigés dans la planche : séparateur en gris `#6B7280`, petits textes sur fond teinté en gris foncé `#3F3F46`. Côté application, les écrans d'administration n'ont plus de texte sous 4,5 : 1, sauf les boutons **désactivés** « Déjà présent » du pointage (opacité 50 %), que WCAG 1.4.3 exempte. **L'application doit atteindre 4,5 : 1 (règle 15) même là où la planche ne l'atteint pas.**

> **À décider avec l'église.** Le doré `#CEAD1E` sur le vert `#006C69` fait **2,87 : 1** : c'est **sous 3 : 1, même pour un grand titre ou une icône**. La charte (adaptations d'accessibilité) parle de « 2,9 : 1, acceptable pour les grands éléments » : c'est arrondi dans le bon sens, mais la norme exige 3 : 1. Sur le vert foncé de la planche (`#0B4F4A`), le doré fait 4,31 : 1 et convient aux grands textes. À retenir pour l'application : le doré sur fond **vert foncé** seulement, jamais sur le vert principal.

## Ce que les captures ne montrent pas

- **Le matériel simulé** est dans les images : heure « 10:06 », île dynamique et barre du bas d'un téléphone, barre de fenêtre d'un navigateur. L'application n'a rien de cela : on compare **sans en tenir compte**.
- **Les écrans qui défilent** : une référence de téléphone montre la **première page-écran** (874 px de haut) seulement.
- **Les polices de secours** : la planche demande aussi **Source Serif 4** (verset du jour, citations, pied de la carte à partager) et **Manrope** (le mot « Kaïro » des écrans de la console). Elles ne sont pas dans le dépôt : ces textes apparaissent dans une police de secours. À régler quand ces écrans seront construits.
- **Un seul état par écran** : l'état de départ de la démonstration, sans interaction.

## Comment elles sont produites

`pnpm capture:planche` lance Playwright dans l'**image Docker officielle de la même version** (`mcr.microsoft.com/playwright:v1.65.0-noble`), **sans accès réseau** :

- la planche demande ses polices à Google : on répond avec le fichier **Montserrat du dépôt** (`apps/web/app/fonts/montserrat/`, licence OFL), le même que l'application ; toute autre requête est refusée ;
- fenêtre de 1400 px (la planche ne réduit alors aucun écran), échelle 1×, thème clair, animations coupées ;
- le script refuse une capture si un écran de téléphone n'a pas exactement 402 × 874, si Montserrat n'est pas chargée, ou si la planche a réduit l'écran.

| Commande | Effet |
| --- | --- |
| `pnpm capture:planche` | Refait les 51 captures et le manifeste |
| `pnpm capture:planche -- --verifier` | Refait les captures **sans rien écrire** et les compare au manifeste (déterminisme) |
| `pnpm capture:planche -- --contraste` | Audit AA, avant et après le correctif, résultat dans `tmp/` |
| `pnpm capture:planche -- --ecrans=accueil,tableau` | Seulement ces écrans |

**Pourquoi Docker** : le rendu des polices diffère entre WSL, macOS et Linux. Une référence qui change selon la machine est pire qu'aucune référence : on ne sait plus si l'écart vient du code ou du poste.
