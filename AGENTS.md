# AGENTS.md · Pour tout agent de code (Codex, etc.)

Ce dépôt est travaillé avec des agents de code. **Les règles du projet sont dans [`CLAUDE.md`](CLAUDE.md)** : elles s'appliquent à **tout** agent, pas seulement à Claude Code. Lis-le en entier avant toute modification ; ce fichier-ci n'ajoute que ce qu'un agent qui arrive doit savoir en plus.

## Par où commencer (dans cet ordre)

1. [`CLAUDE.md`](CLAUDE.md) : le produit, la stack, les commandes, les **21 règles non négociables**, ce qu'on ne fait jamais.
2. [`docs/ROADMAP.md`](docs/ROADMAP.md), section « État du projet » : la version en cours, les alertes.
3. [`docs/LOTS.md`](docs/LOTS.md) : **l'ordre de travail** jusqu'au pilote, toutes les tâches restantes regroupées en lots. Le prochain lot est le premier de la liste « Lots restants » dont les tâches sont « À faire » dans leur fiche.
4. La fiche de la version du lot : `docs/versions/vX.Y.0-*.md` (détail des tâches, critères d'acceptation, tests attendus, et la section « ce qui est fait » des lots précédents, qui montre les choix déjà faits).
5. [`docs/guides/WORKFLOW-GIT.md`](docs/guides/WORKFLOW-GIT.md) (lots, branches, demandes de fusion), [`docs/guides/SECURITE-RLS.md`](docs/guides/SECURITE-RLS.md), [`docs/guides/TESTS.md`](docs/guides/TESTS.md), [`docs/guides/CONVENTIONS.md`](docs/guides/CONVENTIONS.md), [`docs/guides/ENVIRONNEMENTS.md`](docs/guides/ENVIRONNEMENTS.md).
6. Références : [`docs/reference/DECISIONS.md`](docs/reference/DECISIONS.md), [`docs/reference/MODELE-DE-DONNEES.md`](docs/reference/MODELE-DE-DONNEES.md), [`docs/design/CHARTE-VASES-D-HONNEUR.md`](docs/design/CHARTE-VASES-D-HONNEUR.md) et la planche `docs/design/planche-interne-v1.6.html` (chaque écran).

Les procédures de Claude Code sont des fichiers Markdown lisibles par tous : [`.claude/commands/`](.claude/commands/) (`tache.md` : préparer une tâche ; `rls.md` : politiques et tests d'isolation ; `revue.md` : grille de relecture ; `cloture.md` : clôturer une version) et [`.claude/skills/fidelite-maquette/SKILL.md`](.claude/skills/fidelite-maquette/SKILL.md) (construire un écran fidèle à la planche). Suis-les comme des checklists.

## Comment l'équipe veut travailler

- **Réponds en français** ; code, fichiers, tables et variables en anglais. Melki (« Dév A ») est étudiant : explique brièvement ce que tu as fait et pourquoi (5 lignes), et signale tout ce qui contredit le cahier, l'architecture ou une règle **avant** d'agir.
- **Par lots** (`docs/LOTS.md`) : une branche `feat/lot-<n>-<thème>` depuis `main` à jour, **un commit par tâche**, une demande de fusion par lot avec une section par tâche (Quoi, Comment tester).
- **Commits et demandes de fusion au nom de Melki** : en français, format conventionnel (`feat(presences): …`, `Refs: Vxx-yy`), **sans** mention d'un agent ni ligne `Co-Authored-By`.
- **Colonne « État »** de la fiche, à chaque étape : « En cours » au début du lot, « En relecture (#N) » **dans le dernier commit, avant d'ouvrir la demande** (N = prochain numéro libre ; un commit poussé après l'ouverture relance toute la CI pour rien, et les minutes de GitHub Actions sont comptées), « Fait (#N) » après la fusion (au début du lot suivant). Ajoute aussi une section « Vxx-yy, ce qui est fait » dans la fiche, comme les lots précédents, et mets à jour `docs/reference/MODELE-DE-DONNEES.md` si le schéma change.
- **Rattrape les oublis** (une fiche, un état, une doc pas à jour) : fais-les et dis-le.
- **Tu ne fais jamais** : pousser sur `main`, fusionner une demande (Melki fusionne, règle 21), modifier une migration déjà fusionnée, toucher la préproduction ou la production (ni commande, ni tableau de bord : Melki lance le workflow « Migrations vers la préproduction » et règle Vercel et Supabase lui-même), mettre de vraies données personnelles, désactiver la RLS, un test ou une règle de lint.

## La définition de « fini » pour un lot

1. Migration (si besoin) avec RLS, **`GRANT` explicite**, déclencheur d'audit ; tests pgTAP « autorisé » et « refusé » ; **preuve par l'erreur** : affaiblir la règle en local, constater que les tests échouent, remettre.
2. Toute écriture passe par une fonction `SECURITY DEFINER` (`set search_path = ''`) ou une Server Action qui revalide avec Zod (`packages/core`) ; jamais d'écriture directe pour `authenticated`.
3. Vitest pour chaque action et fonction métier ; Playwright pour les parcours (4 projets : iphone, android, desktop, tablette) ; capture de référence `toHaveScreenshot` pour un nouvel écran validé.
4. Tout vert en local, **avec la sortie réelle** (ne jamais prétendre qu'un test passe sans l'avoir lancé) :
   ```bash
   pnpm lint && pnpm typecheck && pnpm test && pnpm controle:style && npx prettier --check .
   pnpm db:reset && pnpm test:db
   pnpm --filter @kairo/web test:e2e   # deux passages de suite sans échec
   ```
5. Demande de fusion ouverte avec `gh pr create`, CI suivie avec `gh pr checks <N> --watch` jusqu'au vert.

## Pièges connus de ce dépôt (appris en route)

- **Next.js 16** : le middleware est `apps/web/proxy.ts` ; lis `apps/web/AGENTS.md` (les API diffèrent de ta mémoire). Une Server Action ne fait pas de `redirect()` : elle rend un état, le client navigue. Modifier un cookie dans une Server Action **rafraîchit la page** : ne pas effacer un cookie dont la page dépend (voir la marque « utilisée » du cookie d'entrée, lot 5).
- **Les tests de parcours tournent contre une version construite** (`next start` sur le port 3000) : après une modification, reconstruire (`node scripts/with-supabase-env.mjs pnpm --filter @kairo/web build`, puis `start -H 0.0.0.0`) et relancer le serveur, sinon les tests voient l'ancien code.
- **Interface** : aucune couleur, taille ni police en dur, ni `style=`, ni crochets Tailwind (règle 10, `pnpm controle:style`) ; aucun texte en dur (règle 14) : `packages/i18n/messages/fr.json`, clés en camelCase sur au moins 3 niveaux (un test le vérifie) ; boutons de 44 px.
- **Clé secrète Supabase** : seulement via `apps/web/lib/supabase/admin.ts`, et chaque fichier qui l'importe doit être ajouté, justifié, à la liste de `apps/web/tests/cle-secrete.test.ts`.
- **Zod** est dans `packages/core`, pas dans `apps/web`. Les types de la base se régénèrent avec `pnpm db:types` après `pnpm db:reset`.
- **Données de test** (`supabase/seed.sql`) : toujours fictives (`*@test.local`, « Tribu 1 », « (fictif) »). Ajouter une donnée partagée peut changer les tests d'isolation existants : les mettre à jour, jamais les affaiblir.
- **L'administration ne tourne pas sur les téléphones** : un nouveau fichier de `e2e/admin/` qui ne teste que l'administration s'ajoute à `ADMINISTRATION_SEULEMENT` dans `apps/web/playwright.config.ts`.
- **Tests de parcours qui modifient des données partagées** : seulement sur le projet « desktop », et remettre l'état d'origine.
