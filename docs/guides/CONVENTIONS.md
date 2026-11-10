# Conventions de l'équipe

Ces règles existent pour que le code de l'un soit lisible par l'autre (et par vous dans six mois). En cas de doute, on suit ce document ; pour le changer, on ouvre une demande de fusion qui le modifie.

## 1. Langues

| Quoi | Langue | Exemple |
| --- | --- | --- |
| Code : variables, fonctions, fichiers, tables, colonnes | **Anglais** | `membership.status`, `absentMembers()` |
| Textes de l'interface | **Français**, dans `fr.json` | `"home.greeting": "Bonjour {firstName}"` |
| Commentaires dans le code | Français, courts, qui disent **pourquoi** (pas quoi) | `// Tolérance d'une fenêtre : le téléphone peut avoir 20 s de retard` |
| Commits, demandes de fusion, tickets | Français, préfixe en anglais | `feat(presences): QR tournant toutes les 30 s` |
| Documentation | Français | Ce dossier |

Le passage des mots de l'église aux noms du code est dans le [glossaire](GLOSSAIRE.md). Utilisez toujours le même mot pour la même chose.

## 2. Nommage

| Élément | Règle | Exemple |
| --- | --- | --- |
| Tables SQL | anglais, `snake_case`, **pluriel** | `pastoral_notes`, `group_members` |
| Colonnes | `snake_case` ; dates en `_at` (horodatage) ou `_on` (date seule) ; booléens en `is_` / `has_` | `archived_at`, `donated_on`, `is_visitor` |
| Clés étrangères | `<table au singulier>_id` | `church_id`, `membership_id` |
| Fonctions SQL | verbe ou nom explicite, `snake_case` | `absent_members()`, `has_role()` |
| Politiques RLS | `<table>_<action>_<qui>` | `pastoral_notes_select_author` |
| Migrations | horodatage + description | `20261103140000_persons_memberships.sql` |
| Variables et fonctions TypeScript | `camelCase` | `getCommunityByHost` |
| Types et composants React | `PascalCase` | `MemberCard`, `MembershipStatus` |
| Fichiers de composants | `kebab-case.tsx` | `member-card.tsx` |
| Schémas Zod | suffixe `Schema` | `registrationIdentitySchema` |
| Clés de traduction | `espace.ecran.element` | `admin.members.filters.status` |
| Routes | français pour les URL visibles des utilisateurs, anglais pour les API | `/admin/fideles`, `/api/v1/attendances` |

## 3. TypeScript et React

- `strict` partout ; pas de `any` sans un commentaire `// any : <raison>`.
- **Server Components par défaut.** `"use client"` seulement si le composant a besoin d'interactivité (état, événements, API du navigateur).
- Les mutations passent par des **Server Actions** qui : 1) valident avec Zod, 2) vérifient les droits, 3) appellent la base, 4) renvoient un résultat typé `{ ok: true, data } | { ok: false, error }`. Jamais d'exception non attrapée vers l'utilisateur.
- La logique métier va dans `packages/core` (testable sans Next.js) ; les composants restent minces.
- Pas de requête Supabase dans un composant client pour des données sensibles : on passe par le serveur.
- Formatage automatique par Prettier, au moment du commit (hook) et dans la CI.

## 4. SQL et base de données

- Une migration = un changement cohérent, relu comme du code. **Jamais modifiée après fusion.**
- Chaque nouvelle table : `id uuid primary key default gen_random_uuid()`, `community_id`, `church_id` (sauf plan de contrôle), `created_at timestamptz default now()`, RLS activée, politiques, index sur les clés étrangères, déclencheur d'audit si la table est métier, tests pgTAP.
- Les règles importantes vivent **dans la base** (contraintes, index uniques, déclencheurs), pas seulement dans le code.
- Argent en `integer` (cents) + `currency`. Dates en `timestamptz` (UTC).
- Après chaque migration : `pnpm db:types` et commit des types générés.

## 5. Commits

Format des [commits conventionnels](https://www.conventionalcommits.org/fr/) :

```
<type>(<portée>): <description à l'impératif, en minuscules>

[corps facultatif : pourquoi ce changement]

Refs: V04-03
```

| Type | Quand |
| --- | --- |
| `feat` | Nouvelle fonctionnalité visible |
| `fix` | Correction de bogue |
| `refactor` | Restructuration sans changement de comportement |
| `test` | Ajout ou correction de tests |
| `docs` | Documentation |
| `chore` | Outils, dépendances, configuration |
| `ci` | Intégration continue |
| `perf` | Performance |
| `db` | Migration de base de données |

Portées courantes : `auth`, `inscription`, `fiches`, `groupes`, `presences`, `suivi`, `statuts`, `messages`, `direct`, `agenda`, `pwa`, `moi`, `dons`, `tableau`, `admin`, `plateforme`.

Un changement incompatible ajoute `!` (`feat(api)!: …`) et un paragraphe `BREAKING CHANGE:`.

## 6. Branches

`<type>/<ID>-<description-courte>` : `feat/V04-03-qr-tournant`, `fix/V08-03-scan-ios`, `docs/V00-06-documentation`. Une branche = une tâche. Elle vit peu de temps (idéalement moins de 3 jours).

**Fusion sans protection de `main`** (décision du 9 novembre 2026). Le dépôt est privé sur l'offre gratuite de GitHub, qui ne permet pas de protéger `main`. En attendant, c'est à nous de tenir la règle :

- On ne fusionne une demande de fusion que si les **trois tâches** de la CI (Vérifications, Base de données, Captures de la planche) sont **vertes** et que l'autre développeur l'a relue.
- Jamais de `git push` sur `main`.
- Si `main` devient rouge, la première personne qui le voit **répare avant toute autre fusion** (par une demande de fusion, ou un retour en arrière de la dernière fusion).
- Quand la protection devient possible, on exige les trois tâches et une relecture dans les réglages (tâche V00-03).

## 7. Versions et étiquettes

- Versionnage sémantique (voir [ROADMAP §1](../ROADMAP.md#1-comment-lire-un-numéro-de-version)).
- À la clôture d'une version : mise à jour de `CHANGELOG.md`, de la version dans `package.json`, puis :

```bash
git checkout main && git pull
git tag -a v0.4.0 -m "v0.4.0 · Présences"
git push origin v0.4.0
gh release create v0.4.0 --notes-file <extrait du CHANGELOG>
```

- `CHANGELOG.md` suit le format [Keep a Changelog](https://keepachangelog.com/fr/) : sections `Ajouté`, `Modifié`, `Corrigé`, `Sécurité`, `Retiré`.
- Les notes visibles par les fidèles (« Quoi de neuf ») sont écrites à part, en langage simple : pas de jargon, pas de numéro de ticket.

## 8. Dépendances

Avant d'ajouter un paquet : est-il maintenu (mise à jour récente) ? Largement utilisé ? Sa licence permet-elle un usage commercial ? Une solution existante du projet suffit-elle ? La réponse va dans la description de la demande de fusion.
