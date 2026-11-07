
# Journal de développement — Kaïro

Ce fichier garde une trace simple des changements apportés au projet : **ce qu'on a fait, pourquoi et ce qu'il reste à faire**. Les nouvelles entrées sont ajoutées en haut du fichier.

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
