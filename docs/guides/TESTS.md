# Tests

Un test est une **preuve** qu'une règle est respectée, qui se relance toute seule à chaque modification. Dans Kaïro, les tests les plus importants ne vérifient pas l'interface : ils vérifient que **personne ne voit ce qu'il ne doit pas voir**.

## Les trois niveaux

| Niveau | Outil | Ce qu'on teste | Où | Commande |
| --- | --- | --- | --- | --- |
| Base de données | pgTAP | Politiques RLS, fonctions SQL, contraintes, déclencheurs | `supabase/tests/*.sql` | `pnpm test:db` |
| Unitaire | Vitest | Logique métier, schémas Zod, utilitaires | `*.test.ts` à côté du fichier | `pnpm test` |
| Parcours | Playwright | Un utilisateur réel fait une tâche de bout en bout | `apps/web/e2e/*.spec.ts` | `pnpm test:e2e` |

Proportion visée : beaucoup de tests de base et unitaires (rapides), peu de parcours (lents), mais **un parcours par fonction essentielle**.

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
- **Noms inventés uniquement.** Jamais de vraie personne de l'église, même « juste pour essayer ».
- Les tests pgTAP se connectent « en tant que » une personne en définissant le JWT de la session (voir [SECURITE-RLS.md](SECURITE-RLS.md)).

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
