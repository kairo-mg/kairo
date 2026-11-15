# Montserrat

Police de la charte de Vases d'honneur pour le web (alternative officielle à Gotham, voir `docs/design/CHARTE-VASES-D-HONNEUR.md`).

- **Fichier** : `montserrat-latin-wght-normal.woff2`, police variable (graisses 100 à 900), sous-ensemble « latin » : les accents du français, de l'espagnol et de l'anglais, les guillemets et les points de suspension.
- **Origine** : paquet npm `@fontsource-variable/montserrat` 5.3.0 (Montserrat Project Authors), extrait sans exécuter de script.
- **Licence** : SIL Open Font License 1.1, dans `OFL.txt` (à conserver avec le fichier).
- **Qui l'utilise** : l'application, par `next/font/local` (`app/fonts.ts`), **sans aucun appel à Google Fonts** ; et le script de capture de la planche (`scripts/capture-planche.mjs`), qui sert ce même fichier à la planche. Un seul fichier, donc des références fidèles à l'application.
- Besoin d'un autre sous-ensemble (alphabet latin étendu) : voir `montserrat-latin-ext-wght-normal.woff2` dans le même paquet npm.
