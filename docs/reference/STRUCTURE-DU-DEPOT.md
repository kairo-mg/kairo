# Structure du dépôt

Arborescence cible à la fin du pilote. Les dossiers apparaissent au fil des versions.

```
kairo/
├── CLAUDE.md                        instructions pour Claude Code
├── README.md
├── CHANGELOG.md                     historique des versions (Keep a Changelog)
├── package.json                     scripts racine, version de l'application
├── pnpm-workspace.yaml
├── turbo.json
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                   lint, types, tests, migrations sur base vide, build
│   │   ├── migrate-staging.yml      migrations vers la préproduction (sur main)
│   │   └── migrate-production.yml   migrations vers la production (manuel, approuvé)
│   ├── CODEOWNERS                   relecteurs obligatoires par dossier
│   ├── pull_request_template.md
│   └── ISSUE_TEMPLATE/
│       ├── tache.md
│       └── bogue.md
├── .claude/
│   └── commands/                    /explique, /tache, /revue, /rls
│
├── apps/
│   ├── site/                        vitrine kairo.app (1.3.0) · seul site indexé
│   ├── console/                     console Kaïro (1.1.0) · équipe Kaïro · non indexée
│   └── web/                         Next.js · noindex
│       ├── proxy.ts                 (ex-middleware, Next 16) domaine → communauté, en-têtes de sécurité
│       ├── app/
│       │   ├── layout.tsx           thème de la communauté (variables CSS)
│       │   ├── (neutre)/            pages neutres : adresse inconnue (404), indisponible (503)
│       │   ├── (fidele)/            espace fidèle : accueil, agenda, presence, eglise, moi (layout : barre du bas)
│       │   ├── (auth)/              connexion des fidèles
│       │   ├── c/[churchSlug]/      entrée par QR : inscription, présence
│       │   ├── admin/
│       │   │   ├── connexion/       connexion de l'administration
│       │   │   ├── invitation/      activation d'un compte invité
│       │   │   ├── (espace)/        fideles, presences, suivi, groupes, messages,
│       │   │   │                    direct, agenda, dons, tableau, reglages, acces
│       │   │   └── layout.tsx       barre du haut + menu en barre d'icônes
│       │   ├── cal/[token]/         flux iCalendar personnel
│       │   └── api/v1/              routes (crochet d'envoi, webhooks, exports)
│       ├── components/              composants propres à l'application
│       ├── lib/                     clients Supabase, utilitaires serveur
│       ├── e2e/                     tests Playwright
│       ├── public/
│       └── .env.example
│
├── packages/
│   ├── core/                        logique métier, sans Next.js
│   │   ├── src/schemas/             schémas Zod (inscription, messages, dons…)
│   │   ├── src/cells.ts             getCell(church)
│   │   ├── src/modules.ts           registre des modules, hasModule()
│   │   ├── src/qr.ts                jetons HMAC tournants
│   │   └── src/*.test.ts
│   ├── db/                          types générés de la base, aides de requêtes
│   ├── ui/                          composants partagés (shadcn/ui), gabarit admin
│   ├── i18n/
│   │   └── messages/                fr.json, en.json, es.json
│   └── brand/                       jetons de la marque Kaïro (jaune, Montserrat) : console, site, PDF, jamais les fidèles
│
├── supabase/
│   ├── config.toml
│   ├── migrations/                  AAAAMMJJHHMMSS_description.sql (jamais modifiées)
│   ├── tests/                       pgTAP : RLS, isolation, fonctions
│   │   └── _helpers.sql             authenticate_as(), etc.
│   ├── seed.sql                     données de test fictives
│   └── functions/                   fonctions Edge si nécessaire
│
└── docs/                            ce dossier
    ├── ROADMAP.md
    ├── versions/
    ├── guides/
    ├── reference/
    └── incidents/                   comptes rendus d'incident
```

## Où mettre quoi

| Je veux… | Je le mets dans… |
| --- | --- |
| Un écran | `apps/web/app/…/page.tsx` |
| Un composant utilisé par un seul écran | à côté de l'écran, ou `apps/web/components/` |
| Un composant utilisé par l'administration et la future console | `packages/ui` |
| Une règle métier (calcul, validation) | `packages/core` + son test |
| Une écriture en base | Server Action (`actions.ts` à côté de l'écran) qui appelle `packages/core` |
| Un changement de structure de la base | `supabase/migrations/` (nouvelle migration) |
| Une règle de sécurité | Politique RLS dans une migration + test dans `supabase/tests/` |
| Un texte visible | `packages/i18n/messages/fr.json` |
| Une couleur ou une police de Kaïro | `packages/brand` |
| Une couleur d'une église | En base (`communities`), jamais dans le code |
