# Journal de développement — Kaïro

Ce fichier garde une trace simple des changements apportés au projet : **ce qu'on a fait, pourquoi et ce qu'il reste à faire**. Les nouvelles entrées sont ajoutées en haut du fichier.

## 14 novembre 2026 — Sync avec main et création de dev/kgv

**Pourquoi ?**

Récupérer les dernières mises à jour de `main` tout en gardant ma configuration Docker. Je voulais aussi avoir ma propre branche de développement pour travailler et sauvegarder mes changements.

**Ce que j'ai fait**

- Correction du formatage de `compose.yaml` avec Prettier.
- Merge de `main` dans `chore/docker-dev` via la PR #52.
- Renommage de `chore/docker-dev` en `dev/kgv`, en local et sur GitHub.
- Configuration du tracking avec `origin/dev/kgv`.

**Ce que j'ai vérifié**

- Prettier valide le formatage de `compose.yaml`.
- `docker compose config` ne signale aucune erreur.
- `git status` confirme que la branche est à jour et que le working tree est clean.

**Ce qu'il reste à faire**

- Retester le démarrage Docker avec les nouvelles mises à jour de `main`.
- Commencer les tâches de la v0.2.0, notamment `V02-02` (persons, memberships et member_roles).

**Branche :** `dev/kgv` — **Sync terminée**

---

## 7 novembre 2026 — Ajout de Docker

**Pourquoi ?**

Pour que chaque développeur puisse lancer Kaïro avec le même environnement, sans installer Node.js et pnpm séparément sur son ordinateur.

**Ce que j'ai fait**

- Ajout du `Dockerfile` pour préparer l'environnement Next.js.
- Ajout de `compose.yaml` pour démarrer l'application.
- Ajout de `.dockerignore` pour exclure les fichiers inutiles ou sensibles.

**Ce que j'ai testé**

- Docker construit et démarre le conteneur `kairo-web-dev`.
- Le site répond sur **http://localhost:3000**. La page est blanche pour l'instant, c'est normal.

**Branche :** `chore/docker-dev` — **Commit et pushed**

Signé < KGV />
