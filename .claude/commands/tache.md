---
description: Préparer une tâche d'une fiche de version (plan, puis attente du feu vert)
---

Tâche : $ARGUMENTS

1. Trouve cette tâche dans `docs/versions/` et lis toute la fiche de sa version (objectif, détail de la tâche, critères d'acceptation, tests attendus).
2. Lis les références citées (cahier, décisions dans `docs/reference/DECISIONS.md`, `docs/reference/MODELE-DE-DONNEES.md`) et le code existant concerné.
3. Vérifie que les prérequis de la tâche sont faits ; sinon, dis-le.
4. Propose un plan :
   - fichiers à créer ou modifier ;
   - migration éventuelle (tables, colonnes, RLS, index) ;
   - schémas Zod ;
   - tests à écrire (pgTAP, Vitest, Playwright) ;
   - points de sécurité et pièges ;
   - découpage en petites étapes relisibles.
5. Signale toute contradiction avec `CLAUDE.md`, le cahier ou l'architecture.
6. **N'écris aucun code avant mon feu vert.** Demande-moi si je veux le mode « Explique-moi » (j'écris, tu guides) ou « Fais-le » (tu écris, j'explique en retour).
