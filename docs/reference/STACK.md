# La stack de Kaïro

Une stack choisie pour être **compréhensible par deux étudiants**, **assez solide pour un vrai SaaS**, et **réutilisable** pour vos projets suivants. Source : architecture v2.0, annexe A.

## Vue d'ensemble

```
                 Téléphone (PWA)        Ordinateur (administration)
                        │                        │
                        └──────────┬─────────────┘
                                   ▼
        Vercel ── Next.js (App Router, React, TypeScript)
                   │  middleware : domaine → communauté → thème
                   │  Server Components : lecture
                   │  Server Actions : écriture, validées par Zod
                   ▼
        Supabase (Canada, Montréal)
           ├─ Auth : comptes, sessions, double authentification
           ├─ Postgres : données + RLS (la sécurité est ici)
           ├─ Storage : photos (compartiment privé)
           └─ pg_cron : alertes d'absence, statuts, effacements
                   │
                   ├──► Resend : courriels au nom de chaque communauté
                   └──► Web Push : notifications
        Sentry (erreurs) · PostHog (usage, avec consentement) · GitHub Actions (CI)
```

## Chaque outil, son rôle, et pourquoi lui

| Couche | Outil | Rôle dans Kaïro | Pourquoi lui | Alternative écartée |
| --- | --- | --- | --- | --- |
| Langage | **TypeScript** (strict) | Tout le code | Les erreurs de type sont trouvées avant l'exécution ; un seul langage du navigateur à la base | JavaScript seul : trop d'erreurs silencieuses |
| Monorepo | **Turborepo + pnpm** | Un dépôt, plusieurs paquets (web, mobile en 2027, paquets partagés) | Partager types, traductions et logique avec l'application mobile sans les copier | Plusieurs dépôts : divergence |
| Application | **Next.js** (App Router) + **React** | Espace fidèle, administration, entrée par QR | Front et back dans le même projet ; rendu serveur rapide ; très documenté | Front et API séparés : deux projets à maintenir |
| Interface | **Tailwind CSS + shadcn/ui** | Styles et composants | Rapide, cohérent, accessible ; le code des composants vous appartient | Bibliothèque fermée : difficile à personnaliser par église |
| Validation | **Zod** | Valider chaque saisie, côté navigateur et serveur | Un seul schéma, deux usages, et des types générés automatiquement | Validation manuelle : oublis |
| Traductions | **next-intl** | Aucun texte en dur | Prêt pour l'anglais et l'espagnol sans toucher au code | — |
| PWA | **Serwist** | Installation, cache, notifications | Successeur maintenu de next-pwa, fait pour Next.js | Application native dès le pilote : trop long |
| Base | **PostgreSQL** (Supabase) | Toutes les données | Relationnel (personnes, appartenances, groupes), robuste, standard | NoSQL : les relations de Kaïro s'y prêtent mal |
| Sécurité | **RLS** | Chaque rôle ne voit que son périmètre | La règle est dans la base : aucun écran ne peut la contourner | Contrôles seulement dans le code : une erreur suffit à exposer des données |
| Connexion | **Supabase Auth** + `@supabase/ssr` | Comptes, sessions, TOTP | Intégré à la RLS (`auth.uid()`), double authentification incluse | Auth maison : risqué |
| Fichiers | **Supabase Storage** | Photos de profil | Privé, URL signées, mêmes règles d'accès | — |
| Tâches planifiées | **pg_cron** | Alertes du dimanche, statuts, effacements | Dans la base, au plus près des données | Serveur de tâches séparé : un service de plus |
| Courriels | **Resend** | Invitations, connexion, annonces | Simple, bon taux de délivrance, expéditeur par communauté | Envoi intégré de Supabase : limité aux tests |
| Exports | **ExcelJS** | Présences et dons en Excel | Génère de vrais fichiers .xlsx côté serveur | CSV : moins pratique pour la gestionnaire |
| Tests | **Vitest**, **Playwright**, **pgTAP** | Logique, parcours, sécurité de la base | Rapides, standards, intégrés à la CI | — |
| CI | **GitHub Actions** | Vérifier chaque demande de fusion, appliquer les migrations | Gratuit, dans GitHub | — |
| Hébergement | **Vercel** | Héberger Next.js, aperçus par demande de fusion | Fait par les créateurs de Next.js, zéro configuration | Serveur à gérer soi-même : exploitation lourde |
| Erreurs | **Sentry** | Être prévenu d'une erreur avant l'église | Standard, gratuit au début | — |
| Usage | **PostHog** | Comprendre l'usage, sans données personnelles | Respectueux, avec consentement | — |
| Mobile (2027) | **Expo** (React Native) + EAS | Applications des stores | Réutilise React, TypeScript et les paquets partagés | Natif Swift et Kotlin : deux codes de plus |

## Versions

Utilisez la **dernière version stable** de chaque outil au moment de l'installation (0.1.0), puis figez-les dans `pnpm-lock.yaml`. Notez ici les versions majeures retenues :

| Outil | Version retenue |
| --- | --- |
| Node.js | *à remplir en 0.1.0* |
| Next.js | |
| React | |
| Supabase CLI | |
| Tailwind CSS | |

Mise à jour des dépendances : une fois par mois, dans une demande de fusion dédiée (`chore(deps): …`), jamais la semaine d'un jalon.

## Ce que cette stack vous apprend (et que vous réutiliserez)

Elle couvre tout ce dont un SaaS a besoin : front, back, API, base relationnelle, sécurité multi-clients, authentification forte, tâches planifiées, courriels, notifications, fichiers, tests, CI/CD, hébergement, surveillance. Une fois Kaïro construit, vous pourrez démarrer n'importe quel SaaS (Aplomb, un outil de paie…) sur la même base.
