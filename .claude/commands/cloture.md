---
description: Vérifier et préparer la clôture de la version en cours
---

Version : $ARGUMENTS (par défaut, la version en cours dans `docs/ROADMAP.md`)

1. Lis la fiche de la version. Pour chaque tâche, indique si elle est terminée (fusionnée dans `main`), reportée ou manquante. Une tâche E manquante empêche la clôture.
2. Pour chaque critère d'acceptation, dis comment il est prouvé (test, démonstration) ; lance `pnpm lint`, `pnpm typecheck`, `pnpm test` et `pnpm test:db` et rapporte le résultat réel.
3. Vérifie la définition de « terminé » pour la version (`docs/guides/DEFINITION-OF-DONE.md`).
4. Si tout est prêt, prépare **sans les appliquer** :
   - l'entrée de `CHANGELOG.md` (Ajouté, Modifié, Corrigé, Sécurité), à partir des commits ;
   - la nouvelle version dans `package.json` ;
   - la mise à jour de « État du projet » dans `docs/ROADMAP.md` (version suivante, jalon, date) ;
   - les commandes `git tag` et `gh release create` ;
   - un résumé de 5 lignes, sans jargon, pour le point d'avancement au pasteur.
5. Rappelle de remplir la section « Rétrospective » de la fiche. Attends mon accord avant de modifier quoi que ce soit.
