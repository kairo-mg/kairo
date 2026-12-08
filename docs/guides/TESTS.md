# Tests

Un test est une **preuve** qu'une règle est respectée, qui se relance toute seule à chaque modification. Dans Kaïro, les tests les plus importants ne vérifient pas l'interface : ils vérifient que **personne ne voit ce qu'il ne doit pas voir**.

## Les trois niveaux

| Niveau | Outil | Ce qu'on teste | Où | Commande |
| --- | --- | --- | --- | --- |
| Base de données | pgTAP | Politiques RLS, fonctions SQL, contraintes, déclencheurs | `supabase/tests/*.sql` | `pnpm test:db` |
| Unitaire | Vitest | Logique métier, schémas Zod, utilitaires | `*.test.ts` à côté du fichier | `pnpm test` |
| Parcours | Playwright | Un utilisateur réel fait une tâche de bout en bout | `apps/web/e2e/*.spec.ts` | `pnpm test:e2e` |

Proportion visée : beaucoup de tests de base et unitaires (rapides), peu de parcours (lents), mais **un parcours par fonction essentielle**.

## Lancer les tests de parcours (V01-17)

Ils tournent **toujours dans l'image Docker de Playwright**, sur trois moteurs : `iphone` (WebKit), `android` et `desktop` (Chromium, 1280 px). Le projet `tablette` (768 px) ne prend que les tests de `e2e/admin/`. L'application doit **déjà tourner** sur la machine :

```bash
pnpm supabase start && pnpm db:reset
node scripts/with-supabase-env.mjs pnpm --filter @kairo/web build
node scripts/with-supabase-env.mjs pnpm --filter @kairo/web start    # dans un autre terminal
pnpm test:e2e
```

- **`next start`, pas `next dev`**, quand une capture est en jeu : `next dev` ajoute son indicateur à l'écran, et la capture ne correspondrait plus à celle de la CI.
- **Captures de référence** (`toHaveScreenshot`) : rangées dans `apps/web/e2e/__captures__/<fichier>/<projet>/`. Une capture absente est créée en local ; en CI, elle fait échouer le test. Après un changement **voulu** de l'écran : `pnpm test:e2e -- --update-snapshots`, puis regarder chaque image avant de la commettre. On n'en refait jamais une pour « faire passer » un test.
- **Le relais** (`apps/web/e2e/relais.ts`) : dans le conteneur, les navigateurs envoient `*.localhost` vers le conteneur lui-même. Le relais renvoie les ports 3000 (application) et 54321 (Supabase) vers la machine, sans changer l'en-tête `Host`.
- **L'administration ne tourne pas sur les téléphones** (24 novembre 2026) : les fichiers de `e2e/admin/` qui ne testent QUE l'administration sont exclus des projets `iphone` et `android` (`ADMINISTRATION_SEULEMENT` dans `playwright.config.ts`) ; l'administration est faite pour l'ordinateur et la tablette (règle 15). Un fichier de `admin/` qui teste aussi une page des fidèles reste sur les téléphones. **Un nouveau fichier qui ne teste que l'administration s'ajoute à cette liste.**
- **Les mêmes comptes, en parallèle** : plusieurs tests connectent `pasteur@`, `superadmin@`… en même temps ; quand un compte valide sa double authentification, Supabase coupe ses autres connexions en cours. `seConnecterAdmin` recommence alors jusqu'à trois fois, après un délai au hasard. Un test qui enchaîne plusieurs connexions complètes est marqué `test.slow()`.
- **En CI, les tests de parcours ne tournent que sur les demandes de fusion**, pas après la fusion dans `main` (ils viennent de passer sur la demande) : les minutes de GitHub Actions sont comptées (offre gratuite, 2 000 par mois).
- **Rien ne sort** : la fixture `apps/web/e2e/fixtures.ts` refuse toute requête vers un autre hôte que `localhost`, `*.localhost` ou `127.0.0.1`. Importez toujours `test` et `expect` depuis `./fixtures`, jamais depuis `@playwright/test`.

## Ce qu'on teste obligatoirement

| Quand vous ajoutez… | Tests attendus |
| --- | --- |
| Une table | RLS : au moins un test « autorisé » et un test « refusé » par rôle concerné ; isolation entre les deux églises |
| Une fonction SQL | Ses cas normaux, ses cas limites, et un appel par un rôle non autorisé |
| Une Server Action | Validation refusée (mauvaises données), droits refusés, succès |
| Un schéma Zod | Une donnée valide, et chaque règle qui rejette |
| Un calcul (série, absences, indicateurs) | Un tableau de cas : entrée → résultat attendu |
| Une fonction essentielle (inscription, pointage, message, don) | Un parcours Playwright |
| Un bogue corrigé | Un test qui échouait avant la correction |

## Données de test

- `supabase/seed.sql` crée toujours le même monde, connu de tous : la communauté « Vases d'honneur », l'église Saint-Hyacinthe, une église test, et une personne par rôle avec un courriel prévisible (`pasteur@test.local`, `tresorier@test.local`…).
- **Double authentification des comptes de test** (V02-11) : les comptes de l'administration ont un facteur TOTP vérifié avec la clé **fictive** `KAIROTESTLOCALKAIROTESTLOCALKAIR` ; les tests de parcours calculent le code (`e2e/totp.ts`, aides dans `e2e/admin/aides.ts`). Elle n'existe que dans la base locale.
- **Noms inventés uniquement.** Jamais de vraie personne de l'église, même « juste pour essayer ».
- Les tests pgTAP se connectent « en tant que » une personne avec les aides de `supabase/tests/_helpers.sql` (V02-05) : `select tests.authenticate_as('pasteur@test.local');` (la session est en `aal2` par défaut ; passer `'aal1'` pour simuler un mot de passe sans le code, V02-11), puis `select tests.clear_authentication();`. Les comptes de test sont listés en tête de la section « Une personne par rôle » de `seed.sql`. Pour deux églises d'une même communauté : `multi@test.local` (média à Saint-Hyacinthe, super admin à « Vases d'honneur Montréal », V02-13). Voir aussi [SECURITE-RLS.md](SECURITE-RLS.md).
- **Un test d'isolation se prouve par l'erreur** : affaiblir la politique dans un fichier temporaire, vérifier que des tests échouent, puis supprimer le fichier. Un test qui reste vert quand la sécurité est cassée ne protège rien.

## Écrire un bon test

- **Un test = une règle**, avec un nom qui la décrit : `"un responsable de tribu ne voit pas les fiches d'une autre tribu"`.
- Structure **Préparer → Agir → Vérifier**.
- Pour les calculs, écrivez les tests **avant** le code (la série, les absences) : vous clarifiez la règle avant de la programmer.
- Un test qui échoue au hasard (« flaky ») est réparé ou supprimé tout de suite : on ne s'habitue pas au rouge.

## Exemple de tableau de cas (série de présences)

| Situation (12 dernières semaines) | Série attendue |
| --- | --- |
| Présent chaque semaine | 12 |
| Présent, absent la semaine dernière, présent cette semaine | 1 |
| Absence signalée la semaine dernière (réglage : ne coupe pas) | 12 |
| Présent dans une autre église Vases d'honneur une semaine | 12 |
| Pause voyage de 2 semaines | 12 (les semaines en pause ne comptent ni pour ni contre) |
| Seulement le direct en ligne | 0 |
| Série désactivée par l'église | aucune lampe affichée |
