# Historique des versions

Toutes les modifications notables de Kaïro sont listées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) · Versionnage : [SemVer](https://semver.org/lang/fr/).

## [Non publié]

## [0.1.0] - 2026-11-17 · Socle technique

### Ajouté
- Documentation de l'équipe : feuille de route, fiches de version 0.0.0 à 2.2.0, guides et références
- Monorepo pnpm + Turborepo, TypeScript strict, ESLint et Prettier ; paquets `core`, `db`, `ui`, `i18n` et `brand` (V01-01, V01-02)
- Application `apps/web` : Next.js (App Router), Tailwind 4 et shadcn/ui (V01-03)
- Supabase local et scripts `db:*` (V01-04)
- Plan de contrôle (schéma `kairo` : communautés, églises, domaines, modules) et fonction publique du thème par domaine (V01-05)
- Territoires et réglages d'église (V01-06)
- Données de test fictives : Vases d'honneur Saint-Hyacinthe et une église de test ; compartiment des logos (V01-07)
- `getCell`, `getControlPlane` et `getCommunityByHost` dans `packages/core` (V01-08)
- Proxy qui reconnaît la communauté par son domaine ; pages « Adresse inconnue » et « Indisponible » (V01-09)
- Thème dynamique : couleurs et logo lus depuis la base, en variables CSS ; jetons de structure (V01-10)
- Références de la planche v1.6, skill `fidelite-maquette` et captures de l'application (V01-21)
- Délai maximal sur les appels à Supabase, réglable par `CONTROL_PLANE_TIMEOUT_MS` (V01-22)
- Traductions avec next-intl : français actif, anglais et espagnol prévus ; page « Page introuvable » (V01-11)
- Jetons de la marque Kaïro dans `packages/brand` (V01-12)
- Intégration continue GitHub Actions : installation, lint, types, tests, migrations ; contrôle des règles 10 et 14 (V01-13)
- Déploiement Vercel : aperçu par demande de fusion, migrations de préproduction par la CI (V01-14)
- Suivi des erreurs avec Sentry, région Europe (V01-15, décision 22)
- Fichiers du projet remis à jour : `.env.example`, guide des environnements, gabarits GitHub ; test qui garde le code, `.env.example` et le guide d'accord (V01-16)
- Thème de Vases d'honneur selon sa charte : variables de shadcn/ui reliées aux rôles du thème, polices de la communauté (`font-heading`, `font-body`) par une liste fermée, thème complet dans les données de test (V01-20)
- Page de connexion des fidèles, vide, aux couleurs de l'église ; tests de parcours Playwright (iPhone, Android, ordinateur) et premières captures de référence, dans la CI (V01-17)

### Corrigé
- Migrations de préproduction par la CI : cible distante et confirmation automatique (V01-14)

### Sécurité
- RLS activée sur toutes les tables du plan de contrôle, fermées par défaut (V01-05)
- `X-Robots-Tag: noindex, nofollow` sur toutes les réponses de `apps/web` (V01-09)
- Communauté de repli limitée à `localhost` en développement, communauté d'aperçu limitée aux adresses Vercel du déploiement (V01-09, V01-14)
- Sentry : aucune donnée personnelle par défaut ; cookies, en-têtes d'authentification, paramètres d'URL, courriels et numéros retirés avant l'envoi ; DSN d'une autre région refusé (V01-15)
- Aucune valeur de police venue de la base n'entre dans le CSS de la page : un mot d'une liste fermée, traduit par le code (V01-20)
- Aucun secret préfixé `NEXT_PUBLIC_`, aucun secret rempli dans `.env.example`, vérifié par un test (V01-16)
- Décision 19 vérifiée sur l'application lancée : `noindex` sur toute réponse, fichiers statiques compris ; la connexion ne montre rien de l'église au-delà de son nom et de son logo (V01-19)

<!--
Modèle pour chaque version :

## [0.1.0] - 2026-11-01 · Socle technique

### Ajouté
- …

### Modifié
- …

### Corrigé
- …

### Sécurité
- …
-->
