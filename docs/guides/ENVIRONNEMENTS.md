# Environnements et secrets

## Les trois environnements

| | Local | Préproduction | Production |
| --- | --- | --- | --- |
| À quoi ça sert | Développer, tester | Vérifier ce qui est fusionné ; bêta des responsables ; démonstrations | Les vrais fidèles |
| Base | Supabase dans Docker, sur votre ordinateur | Projet Supabase `kairo-staging` (gratuit), région Canada | Projet Supabase `kairo-prod` (**Pro**), région Canada (Montréal) |
| Application | `pnpm dev` | Vercel, aperçus des branches (environnement Preview) ; le déploiement Production de `main` n'a pas de base avant 0.8.0 | Vercel, environnement Production |
| Adresse | `vdh.localhost:3000` | adresse Vercel de préproduction | domaine de l'église ou de Kaïro |
| Données | Données de test (`seed.sql`), fictives | Fictives uniquement | **Réelles** |
| Courriels | Mailpit (rien ne part vraiment) : `localhost:54324` | Resend, vers vos adresses seulement | Resend, domaine authentifié |
| Qui y touche | Chacun, librement | La CI applique les migrations | La CI, après approbation manuelle |
| Créé en | 0.1.0 | 0.0.0 / 0.1.0 | 0.8.0 |

**Le « mode formation » n'est pas un environnement** : c'est une église fictive dans la production, isolée par la RLS (cahier 4.15). Les environnements de développement et de préproduction restent réservés à l'équipe technique.

## Variables d'environnement

Le fichier `apps/web/.env.example` (versionné) liste toutes les variables **sans leur valeur**. Chacun le copie en `.env.local` (ignoré par Git).

| Variable | Côté | Rôle |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Navigateur et serveur | Adresse du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Navigateur et serveur | Clé publique (ex-« anon ») : sans danger **parce que** la RLS protège tout |
| `SUPABASE_SECRET_KEY` | **Serveur seulement** | Clé secrète (ex-« service_role ») : contourne la RLS. Usage rare et justifié |
| `CONTROL_PLANE_URL` / `CONTROL_PLANE_PUBLISHABLE_KEY` | Serveur | **Facultatives** au pilote : adresse et clé publique du plan de contrôle (décision 2). Absentes : la base `NEXT_PUBLIC_SUPABASE_*` |
| `CELL_<RÉGION>_URL` / `CELL_<RÉGION>_PUBLISHABLE_KEY` | Serveur | **Facultatives** : une cellule par région (`CELL_EU_WEST_URL` → « eu-west »), lues par `getCell`. Absentes : la cellule « ca-central » est la base `NEXT_PUBLIC_SUPABASE_*` |
| `QR_SIGNING_SECRET` | Serveur seulement | Clé des jetons HMAC des QR |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Navigateur et serveur | Clé publique des notifications Web Push (0.6.0) : publique par conception |
| `VAPID_PRIVATE_KEY` | **Serveur seulement** | Clé privée des notifications Web Push. **Secret** |
| `VAPID_SUBJECT` | Serveur | Contact de l'expéditeur des notifications (`mailto:…`) |
| `PUSH_QUEUE_SECRET` | **Serveur seulement** | Secret partagé avec la base (coffre : `push_queue_secret`) : seule la base réveille la file des notifications (`/api/push/file`, V06-18). **Secret**, 32 caractères au moins |
| `RESEND_API_KEY` | Serveur seulement | Envoi des courriels (préproduction, production). **Secret** |
| `EMAIL_FROM` | Serveur | L'expéditeur des courriels de l'application (invitations, V02-09). En local, posé par `scripts/with-supabase-env.mjs` |
| `MAILPIT_API_URL` | Serveur | **Local seulement** : Mailpit, le serveur de courriels de test de Supabase local. Refusé s'il n'est pas local ; Resend l'emporte s'il est configuré |
| `SEND_EMAIL_HOOK_SECRET` | Serveur seulement | Vérifie que l'appel du crochet vient de Supabase |
| `NEXT_PUBLIC_SENTRY_DSN` | Navigateur et serveur | Suivi des erreurs (Sentry, région **Europe** : l'adresse contient `ingest.de.sentry.io`, sinon le code l'ignore). Un DSN de navigateur n'est **pas secret** par conception : il part dans la page, d'où le préfixe `NEXT_PUBLIC_`. Absent : Sentry est éteint |
| `SENTRY_AUTH_TOKEN` | **CI / build seulement** | Envoi des cartes de sources à Sentry (pas encore utilisé). **Secret**, jamais préfixé `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_VERCEL_ENV` | Navigateur | Le nom de l'environnement (`preview`, `production`) donné par Sentry aux erreurs du navigateur (`instrumentation-client.ts` ; le serveur lit `VERCEL_ENV`). **Fournie par Vercel** quand « Automatically expose System Environment Variables » est coché : **ne pas la définir à la main**. Absente : `NODE_ENV` |
| `NEXT_PUBLIC_POSTHOG_KEY` | Navigateur | Mesure d'usage (avec consentement). **Pas encore lue par le code (à venir)** |
| `CONTROL_PLANE_TIMEOUT_MS` | Serveur | Délai maximal des appels au plan de contrôle (V01-22), facultatif |
| `SUPABASE_SLOW_CALL_MS` | Serveur | Seuil d'un appel « lent » à Supabase, en millisecondes, écrit en chiffres seulement (`1000`, jamais `1s`). Un appel au moins aussi long est journalisé (`supabase.appel_lent` : hôte, chemin sans paramètres ni identifiants, méthode, durée). De 0 à 30000. Absente : 1000. Invalide : 1000, signalé une seule fois (`supabase.seuil_invalide`). 0 journalise **tous** les appels (mode mesure) : à réserver aux mesures, à ne pas laisser en production |
| `PREVIEW_COMMUNITY_HOST` | Serveur | **Preview seulement** : la communauté de test montrée par les adresses `*.vercel.app` du déploiement (V01-14) |
| `DEV_FALLBACK_HOST` | Serveur | **Local seulement** : la communauté montrée sur `localhost:3000` et `127.0.0.1:3000` (V01-09). Ignorée hors de `NODE_ENV=development` et sur Vercel |
| `DOCKER_HOST` | Outil local seulement | Variable système Docker facultative, utilisée par le test de charge des présences : vide ou socket Unix local uniquement ; une adresse TCP distante est refusée. Aucun réglage Vercel |

`apps/web/.env.example` doit lister **chaque** variable de ce tableau, sous le même nom, et chaque variable lue par le code. Un secret y reste **toujours vide**. Un test de `pnpm test:scripts` (V01-16), lancé par la CI, le vérifie.

Les noms exacts des clés Supabase peuvent varier selon la version de leur tableau de bord : utilisez ceux qu'il affiche et gardez ce tableau à jour.

## Règles sur les secrets

1. **Jamais dans Git.** Le `.gitignore` contient `.env*.local`. Si un secret est poussé par erreur : on le **révoque immédiatement** chez le fournisseur et on en crée un nouveau (le retirer de l'historique ne suffit pas).
2. **Jamais préfixé `NEXT_PUBLIC_`** s'il est secret : ce préfixe l'envoie dans le navigateur de tout le monde.
3. Les secrets de préproduction et de production vivent dans **Vercel** (variables par environnement) et dans **GitHub** (secrets d'environnement pour la CI), et une copie dans le **coffre partagé**.
4. Préproduction et production ont des secrets **différents**.
5. Quand une personne quitte l'équipe : on change tous les secrets qu'elle connaissait.

## Le circuit des migrations

```
local (pnpm db:migration, pnpm db:reset)
   │  demande de fusion : la CI applique toutes les migrations sur une base vide + tests
   ▼
main ──► job CI « migrate-staging » ──► kairo-staging
   │
   │  à la clôture d'une version, après la bêta
   ▼
job CI « migrate-production » (déclenché à la main, approuvé) ──► kairo-prod
```

Personne ne lance `supabase db push` sur la préproduction ou la production depuis son ordinateur. Le job de production est `.github/workflows/migrate-production.yml` ; la mise en place pas à pas : [PRODUCTION.md](PRODUCTION.md) (lot 34).

## Mettre la préproduction à jour (0.2.0)

À faire **par un humain**, dans cet ordre : Claude Code n'agit jamais sur la préproduction ni sur la production (`CLAUDE.md`), et ces réglages ne passent pas par les migrations. **Les mêmes étapes serviront à la production (0.8.0).** Cocher au fur et à mesure.

> **Où regarder.** La préproduction, ce sont les **aperçus** Vercel (déploiements « Preview » des branches, `kairo-…-kairo-2aa2.vercel.app`), branchés sur `kairo-staging`. Le déploiement **« Production »** de Vercel (celui de `main`) n'a **pas de base** avant la 0.8.0 : il affiche « Service momentanément indisponible », et c'est normal (fermé par défaut).

**1. La base : les migrations en attente** (V01-20 à V02-11)
- [x] `gh workflow run "Migrations vers la préproduction" --ref main`, puis `gh run watch` sur l'exécution : lire le `--dry-run` (la liste des migrations), vérifier qu'il finit en vert. *Fait le 18 novembre 2026 (jusqu'à `aal2_required`). À refaire après chaque fusion qui contient une migration.*
- [x] Recoller `supabase/seed-preprod.sql` dans l'éditeur SQL (il donne maintenant sa cellule à la communauté de test, décision 24 ; il ne fait rien s'il est déjà passé). *Fait : communauté, église et cellule `ca-central` cohérentes.*

**2. Vercel → Settings → Environment Variables, environnement « Preview » seulement**

| Variable | Valeur | Où la trouver |
| --- | --- | --- |
| `SUPABASE_SECRET_KEY` | Une clé **secrète** de `kairo-staging`, **dédiée** (nommée `vercel-preview`) : révocable seule si elle fuit | Supabase → Project Settings → API Keys → *Secret keys*. **Serveur seulement** : jamais de préfixe `NEXT_PUBLIC_` (le test de V01-16 le refuse dans le code ; dans Vercel, c'est à vous d'y veiller). Type **Secret** |
| `RESEND_API_KEY` | Une clé Resend **d'envoi seulement** (« Sending access »), limitée au domaine d'envoi | Resend → API Keys. Type **Secret** |
| `EMAIL_FROM` | `Kaïro <noreply@notifications.othran.com>` : **avec les chevrons** `< >` autour de l'adresse | Un domaine **vérifié** chez Resend (étape 4). Sans chevrons, Resend refuse l'envoi (422) et l'invitation est annulée |
| `QR_SIGNING_SECRET` | Une clé **aléatoire** de 32 caractères au moins (par exemple `openssl rand -base64 48`), propre à la préproduction | Générée par vous ; **Secret**, Preview seulement. Sans elle, l'entrée par QR (V03-01) est fermée |

| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Une paire **propre à la préproduction** : `npx web-push generate-vapid-keys` (la clé privée est **Secret**). Changer de paire désabonne tous les appareils | Générée par vous (V06-18). Sans elle, les notifications poussées sont éteintes (la cloche marche toujours) |
| `VAPID_SUBJECT` | `mailto:` suivi d'une adresse de l'équipe | Demandé par Apple et Google pour joindre l'expéditeur |
| `PUSH_QUEUE_SECRET` | Une clé **aléatoire** de 32 caractères au moins (`openssl rand -base64 48`) | Générée par vous ; **Secret**. La **même** valeur va dans le coffre de la base (étape 3) |

- [ ] **Lot 24 (V06-18)** : les quatre variables des notifications ajoutées, puis redéployer.
- [ ] **Lot 24 (V06-18)**, Supabase → SQL Editor de `kairo-staging` : `select vault.create_secret('https://<adresse de l''aperçu stable>/api/push/file', 'push_queue_url');` puis `select vault.create_secret('<la valeur de PUSH_QUEUE_SECRET>', 'push_queue_secret');`. Sans eux, la base ne réveille pas la file : les notifications partent seulement juste après un envoi ou « On est en direct », et rien n'est reporté au matin.
- [x] Les trois variables ajoutées, puis **redéployer** l'aperçu (Deployments → Redeploy, **sans** « Use existing Build Cache ») : une variable n'est lue qu'au déploiement. *Fait le 18 novembre 2026.*
- **Piège** : pour l'environnement Preview, une variable peut être liée à **une seule branche**. Choisir **All Preview branches**, sinon les autres aperçus ne la voient pas (vu le 18 novembre 2026 : « SUPABASE_SECRET_KEY est manquante » dans le journal).
- [ ] Une copie de chaque secret dans le coffre partagé (règle 3 des secrets, plus haut).

**3. Supabase → tableau de bord de `kairo-staging`**
- [ ] **Authentication → Sign In / Providers** : « Allow new users to sign up » **désactivé** (décision 19, V02-01). *Déjà fait le 18 novembre 2026 : vérifier.*
- [ ] **Authentication → Sign In / Providers → Email** : « Email OTP Expiration » à **600** secondes ; « Email OTP Length » à **6** ; « Minimum password length » à **12** (V02-07, V02-10) ; « Confirm email » sans effet ici (pas d'inscription libre).
- [x] **Authentication → Multi-Factor** : **TOTP (App Authenticator)** activé, inscription **et** vérification (V02-10, V02-11) ; téléphone (SMS) **désactivé**.
- [ ] **Authentication → Email Templates → Magic link** (« Magic link or OTP ») : sujet « Votre code de connexion », corps = le contenu **entier** de `supabase/templates/connexion.html` (V02-07). Variables utilisées : `{{ .Token }}` (le code à 6 chiffres), `{{ .RedirectTo }}` et `{{ .TokenHash }}` (le lien) ; ne pas les renommer.
- [ ] **Authentication → URL Configuration** (V02-07) :
  - **Site URL** : l'adresse de l'aperçu de la branche en cours (`https://kairo-git-<branche>-kairo-2aa2.vercel.app`). Elle ne sert que de repli : le code donne toujours l'adresse de retour.
  - **Redirect URLs** : `https://kairo-*-kairo-2aa2.vercel.app/**` (tous les aperçus de l'équipe, et seulement eux : le suffixe `-kairo-2aa2` est réservé à l'équipe par Vercel). **Préproduction seulement** : en production, l'adresse exacte de chaque communauté suivie de `/**`, jamais de joker.
- [x] **Authentication → Emails → SMTP** : brancher Resend (hôte `smtp.resend.com`, port 465, utilisateur `resend`, mot de passe = la clé Resend). Sans lui, Supabase n'envoie que quelques courriels par heure, et seulement aux membres de l'équipe Supabase. *Fait le 18 novembre 2026.*
- [ ] **Authentication → Rate Limits** : « Rate limit for sending emails » à **30** par heure (la valeur par défaut avec un SMTP personnel est plus basse) ; le reste par défaut.

**3 bis. Le crochet d'envoi (V02-15) : production seulement, pour l'instant**
- [ ] **Pas en préproduction tant qu'il n'y a pas d'adresse stable** : les aperçus changent à chaque branche et peuvent être protégés par l'authentification de Vercel (Supabase serait refusé, plus aucun code ne partirait). La préproduction garde le modèle du tableau de bord (`connexion.html`) et le SMTP Resend.
- [ ] **En production (0.8.0)** : Supabase → Authentication → **Hooks** → **Send Email** → HTTPS, adresse `https://<domaine de l'église>/api/auth/courriel` ; **générer** le secret dans ce même écran, puis le copier dans Vercel (`SEND_EMAIL_HOOK_SECRET`, Production, type **Secret**) et dans le coffre. Redéployer, puis vérifier qu'un code de connexion arrive, au nom de l'église.

**4. Resend**
- [x] Ajouter et **vérifier le domaine d'envoi** (enregistrements SPF, DKIM et DMARC chez le registraire du domaine, décision 6). *Fait : `notifications.othran.com`, vérifié, région `eu-west-1` (Irlande).*
- [ ] **Loi 25** : Resend n'offre pas de région au Canada ; les courriels (adresse, nom, code) transitent par l'Europe. Acceptable en préproduction (données fictives) ; **à décider et à noter dans DECISIONS avant la production**, comme pour Sentry (évaluation des facteurs relatifs à la vie privée).

**5. Vérifier sur un aperçu**
- [x] La page de connexion s'affiche (et non « Service indisponible ») : les migrations sont passées. *Vérifié le 18 novembre 2026 (fidèles et administration, aux couleurs d'« Église test »).*
- [ ] Une connexion par code arrive dans une vraie boîte de courriel.
- [x] **Premier super admin** de la communauté de test. **Depuis le lot R1 (7 décembre 2026)**, par le script d'ouverture, depuis votre terminal (la clé secrète de `kairo-staging` tapée dans le terminal, jamais dans un fichier) :

  ```bash
  read -rs SUPABASE_SECRET_KEY && export SUPABASE_SECRET_KEY NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
  pnpm admin:ouvrir-eglise inviter-super-admin --eglise <uuid de l'église> --courriel <adresse> --prenom <prénom> --nom <nom> --adresse https://<adresse de la préproduction>
  pnpm admin:ouvrir-eglise nommer-pasteur-principal --eglise <uuid de l'église> --courriel <adresse de sa fiche>
  ```

  Le script affiche la cible et demande de la retaper ; `pnpm admin:ouvrir-eglise --aide` explique tout. Avant le script, la même invitation se faisait à la main dans l'éditeur SQL de `kairo-staging` (gardé pour mémoire, ne plus l'utiliser) :

  ```sql
  -- Le jeton (32 octets aléatoires, base64url, 43 caractères) n'est jamais stocké : seule son empreinte l'est.
  -- Le lien affiché n'apparaît qu'une fois : l'ouvrir dans les 72 heures, sur un aperçu de la préproduction.
  with jeton as (
    select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=') as valeur
  )
  select
    public.create_first_invitation(
      '0c000000-0000-4000-8000-000000000002',  -- Église test (seed-preprod.sql)
      'premier.admin@exemple.test',            -- À REMPLACER : votre adresse
      'Prénom',                                -- À REMPLACER
      'Nom',                                   -- À REMPLACER
      encode(sha256(convert_to(valeur, 'UTF8')), 'hex')
    ) as invitation,
    'https://kairo-git-<branche>-kairo-2aa2.vercel.app/admin/invitation?jeton=' || valeur as lien  -- À REMPLACER
  from jeton;
  ```

  Ouvrir le lien, choisir un mot de passe (12 caractères au moins), configurer la double authentification, **garder les 10 codes de secours**, puis se connecter par `/admin/connexion`.

  *Fait le 19 novembre 2026 : premier super admin d'« Église test » activé, connexion et administration vérifiées sur un aperçu.*

**Après chaque fusion qui contient une migration** : relancer `gh workflow run "Migrations vers la préproduction" --ref main` et vérifier dans le journal la ligne « Applying migration … ». Sans elle, l'aperçu tourne avec un code plus récent que sa base (vu le 18 novembre 2026 : une migration arrivée sur une branche **après** la fusion n'était pas dans `main`).
