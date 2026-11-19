---
description: Écrire ou vérifier les politiques RLS et les tests d'isolation d'une table
---

Table : $ARGUMENTS

1. Lis `docs/guides/SECURITE-RLS.md` (règles, modèles, matrice des accès) et la ligne de cette table dans `docs/reference/MODELE-DE-DONNEES.md`.
2. Lis la migration qui crée la table et les politiques existantes.
3. Établis, sous forme de tableau, qui doit pouvoir `select`, `insert`, `update`, `delete` (rôle par rôle, plus « autre église » et « non connecté »), avec la référence au cahier (sections 3 et 8). Signale toute ambiguïté au lieu de la trancher seul.
4. Si les politiques manquent ou sont incomplètes : propose une **nouvelle migration** (ne modifie jamais une migration fusionnée) qui utilise `has_role`, `in_scope`, `current_person_id`, avec `with check` sur `insert` et `update`, et `aal2` pour les données sensibles. Vérifie aussi le **`GRANT` explicite** de la table (`select` pour `authenticated` si elle a des politiques de lecture, rien sinon) : sans lui, la table est illisible sur Supabase hébergé, et maintenant en local aussi.
5. Écris les tests pgTAP dans `supabase/tests/` : au moins un cas autorisé et un cas refusé par rôle concerné, et l'isolation entre les deux églises des données de test.
6. Lance `pnpm test:db` et montre le résultat réel.
7. Explique-moi en 5 lignes les choix faits, pour que je puisse les justifier en relecture.
