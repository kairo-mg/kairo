# Source Serif 4

Police à empattements de la planche v1.6 pour les citations bibliques (verset du jour : `--f-serif` de la planche). Ajoutée le 3 décembre 2026, quand Melki a choisi d'être fidèle à la planche à 100 %.

- **Fichier** : `source-serif-4-latin-wght-normal.woff2`, police variable (graisses 200 à 900), sous-ensemble « latin ».
- **Origine** : paquet npm `@fontsource-variable/source-serif-4` 5.3.1 (Adobe), extrait sans exécuter de script. Aucune dépendance ajoutée : seul ce fichier est copié.
- **Licence** : SIL Open Font License 1.1, dans `OFL.txt` (à conserver avec le fichier).
- **Qui l'utilise** : l'application, par `next/font/local` (`app/fonts.ts`), **sans aucun appel à Google Fonts** ; et le script de capture de la planche (`scripts/capture-planche.mjs`), qui sert ce même fichier à la planche. Un seul fichier, donc des références fidèles à l'application.
