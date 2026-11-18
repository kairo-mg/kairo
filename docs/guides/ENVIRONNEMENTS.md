# Environnements et secrets

## Les trois environnements

| | Local | Préproduction | Production |
| --- | --- | --- | --- |
| À quoi ça sert | Développer, tester | Vérifier ce qui est fusionné ; bêta des responsables ; démonstrations | Les vrais fidèles |
| Base | Supabase dans Docker, sur votre ordinateur | Projet Supabase `kairo-staging` (gratuit), région Canada | Projet Supabase `kairo-prod` (**Pro**), région Canada (Montréal) |
| Application | `pnpm dev` | Vercel, branche `main` (environnement Preview) | Vercel, environnement Production |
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
| `RESEND_API_KEY` | Serveur seulement | Envoi des courriels (préproduction, production). **Secret** |
| `EMAIL_FROM` | Serveur | L'expéditeur des courriels de l'application (invitations, V02-09). En local, posé par `scripts/with-supabase-env.mjs` |
| `MAILPIT_API_URL` | Serveur | **Local seulement** : Mailpit, le serveur de courriels de test de Supabase local. Refusé s'il n'est pas local ; Resend l'emporte s'il est configuré |
| `SEND_EMAIL_HOOK_SECRET` | Serveur seulement | Vérifie que l'appel du crochet vient de Supabase |
| `NEXT_PUBLIC_SENTRY_DSN` | Navigateur et serveur | Suivi des erreurs (Sentry, région **Europe** : l'adresse contient `ingest.de.sentry.io`, sinon le code l'ignore). Un DSN de navigateur n'est **pas secret** par conception : il part dans la page, d'où le préfixe `NEXT_PUBLIC_`. Absent : Sentry est éteint |
| `SENTRY_AUTH_TOKEN` | **CI / build seulement** | Envoi des cartes de sources à Sentry (pas encore utilisé). **Secret**, jamais préfixé `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_POSTHOG_KEY` | Navigateur | Mesure d'usage (avec consentement) |
| `CONTROL_PLANE_TIMEOUT_MS` | Serveur | Délai maximal des appels au plan de contrôle (V01-22), facultatif |
| `PREVIEW_COMMUNITY_HOST` | Serveur | **Preview seulement** : la communauté de test montrée par les adresses `*.vercel.app` du déploiement (V01-14) |
| `DEV_FALLBACK_HOST` | Serveur | **Local seulement** : la communauté montrée sur `localhost:3000` et `127.0.0.1:3000` (V01-09). Ignorée hors de `NODE_ENV=development` et sur Vercel |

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

Personne ne lance `supabase db push` sur la préproduction ou la production depuis son ordinateur.

## Mettre la préproduction à jour (0.2.0)

À faire **par un humain**, dans cet ordre : Claude Code n'agit jamais sur la préproduction ni sur la production (`CLAUDE.md`), et ces réglages ne passent pas par les migrations. **Les mêmes étapes serviront à la production (0.8.0).** Cocher au fur et à mesure.

**1. La base : les migrations en attente** (V01-20 à V02-10)
- [ ] `gh workflow run "Migrations vers la préproduction" --ref main`, puis `gh run watch` sur l'exécution : lire le `--dry-run` (la liste des migrations), vérifier qu'il finit en vert.
- [ ] Recoller `supabase/seed-preprod.sql` dans l'éditeur SQL (il donne maintenant sa cellule à la communauté de test, décision 24 ; il ne fait rien s'il est déjà passé).

**2. Vercel → Settings → Environment Variables, environnement « Preview » seulement**

| Variable | Valeur | Où la trouver |
| --- | --- | --- |
| `SUPABASE_SECRET_KEY` | La clé **secrète** de `kairo-staging` | Supabase → Project Settings → API Keys → *Secret keys*. **Serveur seulement** : jamais de préfixe `NEXT_PUBLIC_` (le test de V01-16 le refuse dans le code ; dans Vercel, c'est à vous d'y veiller) |
| `RESEND_API_KEY` | Une clé Resend **d'envoi seulement** (« Sending access ») | Resend → API Keys |
| `EMAIL_FROM` | `Kaïro <no-reply@VOTRE-DOMAINE>` | Un domaine **vérifié** chez Resend (étape 4) |

- [ ] Les trois variables ajoutées, puis **redéployer** l'aperçu (Deployments → Redeploy) : une variable n'est lue qu'au déploiement.
- [ ] Une copie de chaque secret dans le coffre partagé (règle 3 des secrets, plus haut).

**3. Supabase → tableau de bord de `kairo-staging`**
- [ ] **Authentication → Sign In / Providers** : « Allow new users to sign up » **désactivé** (décision 19, V02-01). *Déjà fait le 18 novembre 2026 : vérifier.*
- [ ] **Authentication → Sign In / Providers → Email** : « Email OTP Expiration » à **600** secondes ; « Minimum password length » à **12** (V02-07, V02-10).
- [ ] **Authentication → Multi-Factor** : **TOTP (App Authenticator)** activé, inscription et vérification (V02-10).
- [ ] **Authentication → Email Templates → Magic Link** : sujet « Votre code de connexion », contenu de `supabase/templates/connexion.html` (V02-07).
- [ ] **Authentication → URL Configuration → Redirect URLs** : l'adresse de chaque communauté de test suivie de `/**` (V02-07).
- [ ] **Authentication → Emails → SMTP** : brancher Resend (hôte `smtp.resend.com`, port 465, utilisateur `resend`, mot de passe = la clé Resend). Sans lui, Supabase n'envoie que quelques courriels par heure, et seulement aux membres de l'équipe Supabase.

**4. Resend**
- [ ] Ajouter et **vérifier le domaine d'envoi** (enregistrements SPF, DKIM et DMARC chez le registraire du domaine, décision 6).

**5. Vérifier sur l'aperçu de `main`**
- [ ] La page de connexion s'affiche (et non « Service indisponible ») : les migrations sont passées.
- [ ] Une connexion par code arrive dans une vraie boîte de courriel.
- [ ] Inviter, activer et se connecter avec un compte de l'administration demande d'abord un **premier super admin** dans la communauté de test : le script `pnpm admin:invite-first` n'existe pas encore (V02-09, à faire avant la 0.8.0). En attendant, on peut l'inviter par l'éditeur SQL avec `create_first_invitation` (voir la migration `invitations`).
