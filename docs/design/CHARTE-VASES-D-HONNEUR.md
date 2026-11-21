# Thème de Vases d'honneur, d'après sa charte graphique

| | |
| --- | --- |
| Source | « La nouvelle charte de l'église Vases d'Honneur », © 2020, 224 pages (fichier `Charte_graphique_VH_2021.pdf`) |
| Pages utilisées | 52 à 57 (couleurs), 38 à 42 (typographie), 61 (icônes), 166 à 177 (web et digital), 24 à 30 (logo) |
| Statut | Extrait par l'équipe Kaïro le 26 octobre 2026. **Couleurs validées oralement par le pasteur** (décision reçue le 6 novembre 2026, voir la décision 21) ; une trace écrite est demandée avant le gel du 13 décembre. **Logo provisoire** : celui de la maquette (PNG), le vrai (SVG) est attendu au lancement |
| Confidentiel | La charte appartient à l'église. **Le PDF ne va pas dans Git** (114 Mo : GitHub refuse les fichiers de plus de 100 Mo) ; il reste dans le coffre ou le dossier partagé de l'équipe |

## Règle d'architecture

Ces couleurs sont **celles d'un client**, pas celles de Kaïro. Elles vont **dans la base** (thème de la communauté, via `seed.sql` au pilote), jamais dans le code (décision 5). Le code ne connaît que des rôles de couleur : `brand-primary`, `brand-secondary`, `surface-muted`, etc.

Quand la charte imprimée et la charte web donnent deux valeurs différentes pour la même couleur (exemple : vert `#006C67` imprimé, `#006C69` web), **on prend la valeur web**.

## Couleurs de base (niveau 1)

| Rôle dans Kaïro | Nom dans la charte | Hex (web) | Usage selon la charte | Contraste avec le blanc |
| --- | --- | --- | --- | --- |
| `brand-primary` | Vert VH (vert sarcelle), Pantone 7719 C | `#006C69` | Couleur identitaire, présente sur tous les écrans ; grands titres ; boutons principaux | 6,3 : 1 ✅ |
| `brand-primary-light` | Vert sarcelle clair | `#128C7E` | Complément, états de survol, illustrations | 4,1 : 1 ⚠️ grands textes seulement |
| `brand-primary-dark` | Vert sarcelle foncé | `#075E54` | Fonds sombres, en-têtes, texte vert sur fond clair | 7,7 : 1 ✅ |
| `brand-secondary` | Jaune doré, Pantone 7752 C | `#CEAD1E` | Toujours avec le vert ou sur fond vert : titres sur fond vert, mise en lumière, icônes | 2,2 : 1 ❌ jamais en texte sur blanc |
| `surface-muted` | Warm Grey, Pantone Warm Gray 1 C | `#D6D1CE` | Fonds de blocs, modules distincts, champs de formulaire ; **jamais pour du texte** | — |
| `surface` | Blanc | `#FFFFFF` | Couleur dominante, en équilibre avec le vert | — |
| `text-body` | Gris de texte web | `#6D6E71` | Corps de texte sur le web (remplace le noir) | 5,1 : 1 ✅ |

## Couleurs d'accentuation (niveau 2)

Réservées aux illustrations, à l'affichage de données et aux graphiques du tableau de bord. **Jamais seules, au plus deux par écran**, toujours en complément du vert.

| Nom | Hex (web) | Texte blanc dessus (exigé par la charte) |
| --- | --- | --- |
| Rouge pourpre (rouge du logo) | `#B01E29` | 6,9 : 1 ✅ |
| Rose fuchsia | `#E60065` | 4,6 : 1 ✅ |
| Bleu | `#009ADE` | 3,2 : 1 ❌ |
| Bleu turquoise | `#06A7B5` | 2,9 : 1 ❌ |
| Orange | `#EC8001` | 2,7 : 1 ❌ |
| Vert anis | `#B1C431` | 1,9 : 1 ❌ |

## Couleurs de fonctionnalité (niveau 3)

| Sens | Hex charte | Remarque |
| --- | --- | --- |
| Positif, enregistrer, oui | `#32C832` | Contraste 2,2 : 1 avec le blanc : à utiliser en fond de pastille avec texte foncé, ou remplacer par le vert VH pour les boutons |
| Négatif, supprimer, erreur | `#CD3C14` | 4,9 : 1 ✅ |
| Neutre, information, nouveau | `#527EDB` | 3,9 : 1 ⚠️ grands textes ou icônes seulement |
| Avertissement | `#FFCC00` | Toujours avec texte foncé |

## Proportions et équilibre (pages 55, 172)

- **80 % de couleurs de base** (blanc, vert, doré, warm grey, dont au moins 40 % de vert), **20 % d'accentuation**.
- Titres en vert sur fond clair ; en jaune doré ou en blanc sur fond vert.
- Boutons en vert, jaune ou blanc selon le fond ; étiquettes en vert.
- Texte aligné à gauche, sauf étiquettes et légendes sous des images rondes.
- Style « flat design » : formes simples, aplats, peu d'ombres.

## Typographie (pages 38 à 42, 174)

| Usage | Charte | Ce que nous utilisons | Pourquoi |
| --- | --- | --- | --- |
| Titres, navigation, boutons, corps de texte (web) | Gotham ScreenSmart (Gotham SSm) | **Montserrat** (Google Fonts, gratuite) | La charte désigne elle-même Montserrat comme alternative web officielle. Gotham demande une licence web payante (Hoefler & Co) |
| Corps de texte imprimé | Sentinel | Non utilisé | Réservé aux imprimés par la charte |
| Lettrine des sous-marques | Script (« Hamster » ou similaire) | Non utilisé | Logos uniquement |

- Grands titres et sous-titres : approche serrée (`letter-spacing` négatif léger), interligne serré.
- Si l'église achète un jour la licence web de Gotham SSm, on la branche dans le thème sans toucher au code des écrans.

## Icônes (page 61)

La charte demande les icônes de la famille **Font Awesome** sur le digital comme sur l'imprimé. shadcn/ui utilise par défaut **Lucide**, d'un style proche (trait simple). **À décider avec l'église** : Lucide partout (plus simple, recommandé) ou Font Awesome Free dans l'espace fidèle. On ne mélange jamais deux familles sur un même écran.

## Logo (pages 24 à 30)

- Monogramme VH (fusion du V et du H), appellation « Vases d'Honneur », en vert et doré.
- Interdits : changer la police, réarranger, incliner, poser sur une image chargée ou un motif.
- **À obtenir de l'église** : le logo en **SVG** (vectoriel) en versions couleur, blanche et monochrome, le monogramme seul (icône de l'application), et le logo de l'assemblée de Saint-Hyacinthe s'il existe (sous-marque, page 108). Un PDF ou une capture ne suffit pas.

## Accessibilité : nos adaptations, à faire valider par l'église

La charte demande elle-même un contraste suffisant (page 171). Le cahier exige au moins 4,5 : 1 pour le texte (section 6.5, aînés). Les adaptations suivantes en découlent :

1. Le **jaune doré** n'est jamais utilisé comme couleur de texte ou de bouton avec texte blanc. Sur fond vert, il sert aux grands titres et aux icônes (contraste 2,9 : 1, acceptable pour les grands éléments seulement).
2. Sur les couleurs d'accentuation claires (bleu, turquoise, orange, anis), le texte est **foncé** au lieu de blanc, ou ces couleurs restent réservées aux graphiques sans texte dessus.
3. Le **vert de fonctionnalité** `#32C832` est remplacé par le vert VH pour les boutons « Enregistrer ».
4. Le texte sur fond **warm grey** est en vert foncé ou en noir, pas en gris `#6D6E71` (3,4 : 1).
5. Sur petit écran et appareil tactile, les **saisies** ont un plancher de 16 px avec la taille racine habituelle (`text-base`), au lieu des 13–15 px de la planche. Cette adaptation après le signalement sur iPhone 16 Pro évite les petites saisies et garde le zoom manuel disponible. Les titres, libellés et couleurs suivent les rôles existants ; la date d’un enfant peut occuper une ligne entière pour rester lisible.

## Écart avec la planche v1.6

La planche utilise des valeurs proches mais pas identiques. **Le code suit la charte**, pas la planche :

| Rôle | Planche v1.6 | Charte (web) |
| --- | --- | --- |
| Vert principal | `#00726B` | `#006C69` |
| Doré | `#D1AE24` | `#CEAD1E` |
| Rouge | `#B3202C` | `#B01E29` |
| Police des titres | Montserrat | Montserrat ✅ |
| Police du texte | Inter | Montserrat |

La prochaine version de la planche reprendra les valeurs de la charte.

## Valeurs pour `seed.sql` (thème de la communauté)

```json
{
  "brand-primary": "#006C69",
  "brand-primary-light": "#128C7E",
  "brand-primary-dark": "#075E54",
  "brand-secondary": "#CEAD1E",
  "surface": "#FFFFFF",
  "surface-muted": "#D6D1CE",
  "text-body": "#6D6E71",
  "text-strong": "#1D1D1F",
  "accents": ["#B01E29", "#E60065", "#009ADE", "#06A7B5", "#EC8001", "#B1C431"],
  "success": "#006C69",
  "danger": "#CD3C14",
  "info": "#527EDB",
  "warning": "#FFCC00",
  "font-heading": "Montserrat",
  "font-body": "Montserrat"
}
```

`text-strong` (titres de cartes, montants) est une proposition de l'équipe pour garantir la lisibilité ; la charte réserve le noir au corps de texte imprimé.
