## Tâche

Vxx-yy · <titre de la tâche> (fiche : `docs/versions/vX.Y.0-….md`)

## Quoi

<!-- Ce qui change, en deux phrases. -->

## Pourquoi

<!-- Lien avec le cahier (section) ou l'architecture (décision). -->

## Comment tester

1. `pnpm db:reset`
2. Se connecter en tant que `…@test.local`
3. …

## Captures d'écran

<!-- Si l'interface change : téléphone (360 px) et ordinateur. -->

## Vérifications

- [ ] Tests ajoutés ou mis à jour, et verts en local
- [ ] Nouvelle table : `community_id`, `church_id`, RLS, politiques, tests d'isolation
- [ ] Entrées validées par Zod côté serveur
- [ ] Aucun texte en dur (tout dans `fr.json`), aucune couleur ni logo en dur
- [ ] Aucun secret, aucune donnée personnelle réelle
- [ ] Types de la base régénérés (si migration)
- [ ] Tâche cochée dans la fiche de version
- [ ] Interface conforme à la planche v1.6 (si applicable)
- [ ] Testé sur un vrai iPhone et un vrai Android (aperçu Vercel), à partir de V01-14
