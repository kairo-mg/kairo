# Kaïro

Plateforme en marque blanche pour les communautés d'églises : présences par code QR, suivi pastoral, messages ciblés, dons et agenda, aux couleurs de chaque communauté.

> **Dépôt privé et confidentiel.** Code et documentation appartiennent à Kaïro. Ne pas partager.

| | |
| --- | --- |
| Version actuelle | voir [`CHANGELOG.md`](CHANGELOG.md) |
| Pilote | Vases d'honneur Saint-Hyacinthe, lancement le 31 décembre 2026 (1.0.0) |
| Équipe | Melchisedek Gogoua · associé |

## Démarrer en local

Prérequis : Node.js LTS, pnpm, Docker Desktop, Git. Le pas-à-pas complet est dans [`docs/versions/v0.0.0-preparation.md`](docs/versions/v0.0.0-preparation.md).

```bash
git clone git@github.com:<organisation>/kairo.git
cd kairo
pnpm install
cp apps/web/.env.example apps/web/.env.local   # puis compléter
pnpm supabase start
pnpm db:reset
pnpm dev                                       # http://localhost:3000
```

## Documentation

Tout commence par [`docs/00-LISEZ-MOI.md`](docs/00-LISEZ-MOI.md), puis la [feuille de route](docs/ROADMAP.md).
