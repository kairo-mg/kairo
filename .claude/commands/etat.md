---
description: Où en est le projet et quoi faire ensuite
---

1. Lis la section « État du projet » de `docs/ROADMAP.md` et la fiche de la version en cours dans `docs/versions/`.
2. Regarde l'historique récent (`git log --oneline -20`), les branches ouvertes et, si `gh` est disponible, les demandes de fusion et les tickets ouverts (`gh pr list`, `gh issue list`).
3. Réponds en français, en 10 lignes maximum :
   - version en cours et jalon suivant, avec le nombre de jours restants ;
   - tâches terminées, en cours, à faire (par identifiant `Vxx-yy`), en distinguant E, S et P ;
   - retard estimé par rapport aux dates de la fiche, et si la règle d'alerte de la feuille de route s'applique ;
   - ce qui bloque (relecture en attente, information de l'église manquante, CI rouge) ;
   - la prochaine tâche recommandée pour chacun (Dév A, Dév B), en respectant les prérequis.
4. Si « État du projet » ne correspond pas à ce que montrent Git et les tickets, signale l'écart. Ne modifie aucun fichier.
