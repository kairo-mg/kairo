# Kaïro

Plateforme en marque blanche pour les communautés d'églises : inscriptions et présences par QR code, suivi pastoral, messages ciblés, dons et agenda, aux couleurs de chaque communauté.

> **Projet Kaïro — code propriétaire.** Ne pas redistribuer le code ou la documentation sans accord de l'équipe.

|                  |                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------- |
| Version actuelle | Voir [`CHANGELOG.md`](CHANGELOG.md)                                                  |
| Pilote           | Vases d'honneur Saint-Hyacinthe — lancement prévu le 31 décembre 2026 (`v1.0.0`) |
| Équipe          | Melchisedek Gogoua (Dév A) · KGV (Dév B)                                           |

## Démarrer en local

Deux options sont disponibles pour lancer l'application web.

### Option 1 — Avec Node.js et pnpm

**Prérequis :** Git, Node.js 24+, pnpm et Docker Desktop (pour Supabase local). Le code vient principal du (`main`). Donc si vous avez pris le code actuel depuis la branche main. Mieux vaut prendre la route ci-dessous :

```bash
git clone https://github.com/kairo-mg/kairo.git
cd kairo
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm supabase start
pnpm db:reset
pnpm dev
```

Compléter les variables de `apps/web/.env.local` avec les valeurs de `pnpm supabase status` et les paramètres nécessaires. L'application est accessible sur **http://localhost:3000**.

### Option 2 — Avec Docker (application web)

**Prérequis :** Git et Docker Desktop.

```bash
git clone https://github.com/kairo-mg/kairo.git
cd kairo
docker compose up --build
```

- `Dockerfile` prépare l'environnement Node.js 24 et pnpm.
- `compose.yaml` démarre le service web `kairo-web-dev` sur **http://localhost:3000** et synchronise le code local avec le conteneur.
- `.dockerignore` exclut les dépendances, les fichiers générés et les fichiers d'environnement du build.

Pour arrêter le service :

```bash
docker compose down
```

**À savoir :** cette configuration Docker démarre **Next.js uniquement**. Supabase local doit être lancé séparément pour les fonctionnalités qui utilisent la base de données. L'accès à Supabase depuis le conteneur doit être configuré et testé : `127.0.0.1` dans un conteneur ne désigne pas l'ordinateur hôte. Le démarrage web a été testé le 7 novembre ; un test complet après la synchronisation avec `main` reste à faire.

La page d'accueil peut être blanche pour le moment : les écrans de connexion sont prévus dans la roadmap.

## Vérifications avant une Pull Request

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
```

Ces commandes vérifient respectivement le formatage (Prettier), les règles de code (ESLint), les types (TypeScript) et les tests automatisés. Les vérifications de base de données et d'intégration sont également exécutées par la CI.

## Journal de développement

Le fichier [`DEVLOG.md`](DEVLOG.md) retrace les grandes mises à jour : **ce qui a changé, pourquoi, ce qui a été testé et ce qu'il reste à faire**. Les entrées les plus récentes sont en haut.

La configuration Docker a été ajoutée le **7 novembre 2026** sur `chore/docker-dev`, puis conservée lors de la synchronisation avec `main` et du renommage de cette branche en `dev/kgv`.

## Documentation

- [Bien démarrer avec Kaïro](docs/00-LISEZ-MOI.md)
- [Roadmap et jalons](docs/ROADMAP.md)
- [Préparation de l&#39;environnement](docs/versions/v0.0.0-preparation.md)
- [Environnements et variables](docs/guides/ENVIRONNEMENTS.md)
- [Workflow Git](docs/guides/WORKFLOW-GIT.md)
