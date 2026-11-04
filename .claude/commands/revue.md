---
description: Relire la branche courante avec la grille de relecture de l'équipe
---

Relis les changements de la branche courante par rapport à `origin/main` (`git diff origin/main...HEAD`), en suivant la grille de `docs/guides/WORKFLOW-GIT.md` et la définition de « terminé » de `docs/guides/DEFINITION-OF-DONE.md`.

Vérifie en priorité :
1. **Sécurité** : chaque nouvelle table a `community_id`, `church_id`, la RLS, des politiques (avec `with check`) et des tests d'isolation ; aucune clé secrète côté navigateur ; entrées validées par Zod côté serveur ; données sensibles (notes, dons nominatifs) protégées ; fonctions `SECURITY DEFINER` avec `search_path` vide.
2. **Architecture** : pas de condition sur une communauté précise ; `getCell`, `hasModule` ; aucune couleur, aucun logo ni texte en dur ; migrations existantes non modifiées.
3. **Exactitude** : le code fait ce que demande la tâche et respecte ses critères d'acceptation.
4. **Tests** : ils prouvent vraiment les règles (un test qui ne peut pas échouer ne compte pas).
5. **Lisibilité** : noms, conventions, cas d'erreur, accessibilité.

Lance `pnpm lint`, `pnpm typecheck`, `pnpm test` et `pnpm test:db` et rapporte le résultat réel.

Présente les remarques triées : `bloquant`, `suggestion`, `question`, avec le fichier et la ligne. Termine par ce qui est bien fait. Ne modifie aucun fichier sans que je le demande.
