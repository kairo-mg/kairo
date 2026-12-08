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
- [ ] Aucun secret, aucune donnée personnelle réelle ; aucun fichier `.env*.local` ni clé dans le diff
- [ ] Nouvelle variable d'environnement : ajoutée à `apps/web/.env.example` et à `docs/guides/ENVIRONNEMENTS.md` ; secrète = sans préfixe `NEXT_PUBLIC_` et vide dans `.env.example`
- [ ] Nouvelle dépendance : dite et justifiée ci-dessus (règle 20, CONVENTIONS §8)
- [ ] Types de la base régénérés (si migration)
- [ ] Migration : après la fusion, lancer **« Migrations vers la préproduction »** (`gh workflow run "Migrations vers la préproduction" --ref main`), sinon la préproduction tourne avec un code plus récent que sa base
- [ ] Colonne « État » de la fiche de version : « En relecture (#N) », puis « Fait (#N) » après la fusion
- [ ] Commits conventionnels en français, avec `Refs: Vxx-yy`
- [ ] Interface conforme à la planche v1.6 (si applicable)
- [ ] Testé sur un vrai iPhone et un vrai Android (aperçu Vercel), à partir de V01-14
