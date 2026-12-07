# CLAUDE.md · Instructions pour Claude Code

Ce fichier est lu automatiquement par Claude Code à chaque session dans ce dépôt. Il décrit le projet, les règles qui ne se négocient pas, et la façon dont l'équipe veut travailler avec toi.

## Qui nous sommes et comment nous aider

- Deux étudiants développeurs (Melki, « Dév A », et son associé, « Dév B ») construisent Kaïro. Ils apprennent en construisant : **ton rôle est d'abord de les faire progresser, ensuite d'écrire du code.**
- Réponds **en français**. Le code, les noms de fichiers, de tables et de variables restent **en anglais** (voir `docs/guides/GLOSSAIRE.md`).
- Deux modes, choisis par la personne :
  - **« Explique-moi »** (par défaut si la demande commence par « comment », « pourquoi », « explique ») : explique le concept avec un exemple court tiré de Kaïro, propose les étapes, et laisse la personne écrire le code. Termine par une question qui vérifie la compréhension.
  - **« Fais-le »** : écris le code, puis explique en 5 lignes maximum ce que tu as fait et pourquoi, et quels fichiers ont changé.
- **Au début de chaque session**, lis la section « État du projet » de `docs/ROADMAP.md` pour savoir quelle version est en cours, puis la fiche de cette version. Situe chaque demande par rapport à elle : si elle concerne une version future ou rien du plan, dis-le avant d'agir.
- Avant de coder une tâche, lis sa fiche dans `docs/versions/` (les tâches ont un identifiant `Vxx-yy`) et respecte ses critères d'acceptation.
- Si une demande contredit le cahier des charges, l'architecture ou une règle ci-dessous, **dis-le avant d'agir** et propose l'option conforme.
- Ne prétends jamais qu'un test passe sans l'avoir lancé. Si tu ne peux pas vérifier, dis-le.

## Le produit en bref

Kaïro est une plateforme en marque blanche pour les églises. Le premier client est **Vases d'honneur Saint-Hyacinthe** (pilote livré le **31 décembre 2026**, version 1.0.0). Les fidèles voient leur église (son nom, son logo, ses couleurs) ; Kaïro est la plateforme qui la propulse.

Trois espaces dans une seule application Next.js :

| Espace | Chemin | Qui |
| --- | --- | --- |
| Fidèle (PWA, téléphone d'abord) | `/` | Membres, visiteurs |
| Administration d'une église | `/admin` | Pasteur, super admin, trésorier, accueil, responsables, média |
| Entrée par QR | `/c/[churchSlug]` | Toute personne qui scanne le code à l'église |

Documents de référence (la source de vérité, dans cet ordre) :
1. `docs/ROADMAP.md` (état du projet, toutes les versions, jalons), `docs/LOTS.md` (l'ordre de travail : les tâches restantes regroupées en lots) et `docs/TACHES.md` (sommaire de toutes les tâches détaillées) et `docs/versions/vX.Y.Z-*.md` (la fiche de la version en cours : ce qu'on construit maintenant).
2. Cahier des charges v1.7 (ce qui est promis au client).
3. `docs/reference/DECISIONS.md` (résumé des 18 décisions d'architecture v2.0).
4. `docs/reference/MODELE-DE-DONNEES.md`.
5. `docs/design/CHARTE-VASES-D-HONNEUR.md` (couleurs, polices et règles de l'église pilote) et les planches `docs/design/planche-interne-v1.6.html` (tous les écrans) et `planche-eglise-v1.6.html` (édition remise à l'église).

## Stack

Turborepo + pnpm · Next.js (App Router) + React + TypeScript strict · Tailwind CSS + shadcn/ui · Supabase (Postgres, Auth, Storage, RLS, pg_cron), région Canada (Montréal) · Zod · next-intl · Serwist (PWA) · Resend · ExcelJS · Vitest + Playwright · GitHub Actions · Vercel · Sentry · PostHog. Expo en 2027. Détail : `docs/reference/STACK.md`.

## Commandes

```bash
pnpm install                 # installer les dépendances
pnpm dev                     # lancer l'application (http://localhost:3000)
pnpm supabase start          # base locale (Docker doit tourner)
pnpm db:reset                # recréer la base locale + migrations + données de test
pnpm db:migration <nom>      # créer une nouvelle migration
pnpm db:types                # régénérer les types TypeScript de la base
pnpm lint && pnpm typecheck  # vérifications statiques
pnpm test                    # tests unitaires (Vitest)
pnpm test:db                 # tests SQL des règles RLS (pgTAP)
pnpm test:e2e                # tests de parcours (Playwright)
pnpm controle:style          # règles 10 et 14 dans les composants (la CI l'exécute)
pnpm admin:ouvrir-eglise     # premier super admin et premier pasteur principal d'une église (équipe Kaïro, --aide)
```

Si une commande n'existe pas encore, c'est qu'elle est créée dans une tâche de la version 0.1.0.

## Règles non négociables

### Sécurité et données
1. **Chaque table de données porte `community_id` et `church_id`**, et a la **RLS activée** avec des politiques qui filtrent par là. Aucune table sans RLS. Toute nouvelle table vient avec ses tests d'isolation (`supabase/tests/`) **et son `GRANT` explicite** dans sa migration : `select` pour `authenticated` si elle a des politiques de lecture, rien sinon, jamais d'écriture directe sans politique. Les droits par défaut ne sont donnés ni en local ni en préproduction (migration `explicit_table_grants`) : sans `GRANT`, la table est illisible.
2. **La sécurité est dans la base, pas dans l'interface.** Cacher un bouton ne protège rien ; la politique RLS ou la vérification serveur, si.
3. La clé secrète Supabase (`SUPABASE_SECRET_KEY`, ex-« service_role ») **n'est jamais** utilisée côté navigateur, ni dans un composant client, ni préfixée `NEXT_PUBLIC_`.
4. **Toute entrée est validée avec Zod** côté serveur (Server Action ou route), même si le formulaire valide déjà.
5. **Rien n'est effacé sans trace** : on archive (`archived_at`). Les changements sensibles sont écrits dans `audit_log` par des déclencheurs. La suppression définitive suit la procédure de la décision 16.
6. Les données sensibles (notes pastorales, dons nominatifs, Vertumètre) ont leurs propres politiques, plus strictes ; la lecture d'une note confidentielle est journalisée.
7. Identifiants **UUID** partout. Dates en **UTC** dans la base, affichées dans le fuseau de l'église. Montants en **cents** (`integer`) avec leur devise.

### Architecture
8. **Aucune condition sur une communauté précise** (`if (community === 'vdh')`). Les différences passent par des réglages (`church_settings`), des modules (`community_modules`) ou des intégrations.
9. La base d'une église se trouve **uniquement** via `getCell(church)` (`packages/core`). Aucune URL de base écrite ailleurs.
10. Le **middleware** (`proxy.ts` depuis Next 16) lit le domaine (`host`) pour trouver la communauté. Le thème (logo, couleurs) vient de la base, en variables CSS. **Aucune couleur, taille ni police en dur dans un composant** : sont interdits les hexadécimaux, les valeurs arbitraires entre crochets (`w-[13px]`) et `style=` ; l'échelle de Tailwind est permise. Un script de la CI le vérifie (V01-13). Le logo n'est jamais en dur non plus. `style=` est interdit dans tous les composants, sauf dans `app/layout.tsx` pour injecter les variables CSS du thème de la communauté. Toute autre exception passe par une demande de fusion avec justification.
11. Un module optionnel est vérifié à **trois endroits** : interface (`hasModule`), serveur (refus si inactif), RLS.
12. **Migrations uniquement** pour changer la base (`supabase/migrations`). Une migration déployée n'est **jamais** modifiée : on en écrit une nouvelle.
13. Les composants partagés vont dans `packages/ui` ; la logique métier et les schémas Zod dans `packages/core`.

### Visibilité et accès
- Seul `apps/site` (vitrine `kairo.app`) est indexable. `apps/web` et la future console envoient `X-Robots-Tag: noindex, nofollow` sur toutes les réponses ; on ne les bloque pas dans `robots.txt`.
- Aucune page d'inscription libre : administration par invitation (le premier super admin par Kaïro, les autres par l'église), fidèles par le QR tournant ou un lien d'invitation personnel. Un code QR fixe ne permet jamais de créer un compte sans validation par l'accueil.
- La discrétion n'est pas la sécurité : les comptes vérifiés, la double authentification et la RLS restent la protection.

### Console Kaïro (décision 20)
- La console (`apps/console`) ne lit **jamais** les données des fidèles : droits RLS de l'équipe sur le schéma `kairo` seulement, opérations sur le plan de données par des fonctions `SECURITY DEFINER` dédiées, journalisées, qui exigent `aal2`.
- Pas de clé secrète Supabase dans la console pour lire des données.
- L'équipe console ne modifie `apps/web`, `packages/` ou le schéma `public` que par une demande de fusion relue par l'équipe du pilote (`.github/CODEOWNERS`).

### Interface
14. **Aucun texte en dur** dans les composants : tout passe par `next-intl` (`packages/i18n/messages/fr.json`). Français seulement au pilote, mais la structure est prête pour l'anglais et l'espagnol.
15. Téléphone d'abord pour l'espace fidèle ; ordinateur et tablette pour l'administration. Boutons d'au moins 44 px, contraste d'au moins 4,5 : 1, textes lisibles pour les aînés.
16. Ton bienveillant : jamais de classement entre fidèles, jamais de badge lié aux dons, jamais de message culpabilisant après une absence.

### Qualité
17. TypeScript strict, aucun `any` sans commentaire qui le justifie.
18. Une Server Action ou une fonction métier = au moins un test. Une politique RLS = au moins un test « autorisé » et un test « refusé ».
19. Commits conventionnels en français (`feat(presences): QR tournant toutes les 30 s`). Voir `docs/guides/CONVENTIONS.md`.
20. Pas de nouvelle dépendance sans le dire et sans justifier pourquoi une solution existante ne suffit pas.
21. **Ne jamais fusionner une demande dont la CI n'est pas verte**, et toujours le vérifier avec `gh pr checks <N>`. Fusionner uniquement par `gh pr checks <N> && gh pr merge <N> --squash --delete-branch` : si une vérification est rouge ou en cours, la fusion ne part pas. GitHub ne l'impose pas sur notre offre (décision 23) : c'est notre seule barrière.

## Structure du dépôt

```
apps/web/                 Application Next.js (fidèle, admin, QR) · non indexée
apps/site/                Site vitrine kairo.app (1.3.0) · seul site indexé
apps/console/             Console Kaïro (1.1.0) · équipe Kaïro seulement · non indexée
packages/core/            Logique métier, schémas Zod, getCell, hasModule
packages/db/              Types générés de la base, clients Supabase
packages/ui/              Composants partagés (shadcn/ui)
packages/i18n/            Fichiers de traduction
packages/brand/           Jetons de la marque Kaïro, thème par défaut
supabase/migrations/      Migrations SQL horodatées
supabase/tests/           Tests pgTAP (RLS, fonctions)
supabase/seed.sql         Données de test (fictives, jamais de vraies personnes)
docs/                     Feuille de route, fiches de version, guides
```

Détail : `docs/reference/STRUCTURE-DU-DEPOT.md`.

## Commandes personnalisées

- `/explique <sujet>` : explication pédagogique, sans écrire le code à la place.
- `/tache <Vxx-yy>` : lit la fiche, propose un plan, attend le feu vert.
- `/revue` : relit la branche courante avec la grille de relecture de l'équipe.
- `/rls <table>` : écrit ou vérifie les politiques et les tests d'isolation d'une table.
- `/etat` : où en est le projet, ce qui reste dans la version en cours, ce qui bloque, et quoi faire ensuite.
- `/cloture` : vérifie qu'une version peut être close et prépare `CHANGELOG.md`, l'étiquette et la mise à jour de l'état du projet.

## Ce que tu ne fais jamais

- Pousser sur `main`, fusionner une demande, ou modifier une migration déjà fusionnée.
- Lancer une commande sur la base de **production** ou de **préproduction**.
- Mettre de vraies données personnelles dans le code, les tests ou les données de test.
- Désactiver la RLS, un test ou une règle de lint pour « faire passer ».
