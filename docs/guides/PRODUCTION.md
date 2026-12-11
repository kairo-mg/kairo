# Mettre la production en place (lot 34, V08-04 à V08-08)

Marche à suivre **pour un humain** (Melki). Claude Code n'agit jamais sur la préproduction ni sur la production (`CLAUDE.md`) : il a préparé ce guide et le job de migrations ; vous cliquez. Cochez au fur et à mesure et notez la date.

Les réglages de la préproduction sont dans [ENVIRONNEMENTS.md](ENVIRONNEMENTS.md) (« Mettre la préproduction à jour ») : la production reprend **les mêmes étapes**, avec des valeurs **différentes** (règle 4 des secrets) et trois différences, signalées par **⚠ Production**. Ne copiez jamais une valeur de la préproduction.

Ordre : **décisions → Supabase → GitHub → migrations → coffre de la base → Resend et domaine → Vercel → vérifications → sauvegarde et restauration**. La communauté et l'église réelles viennent ensuite (lot 36).

---

## 0. Trois décisions avant de commencer

- [ ] **GitHub Team ou non** (décision 23, « à revoir au plus tard avant la 0.8.0 »). Sur l'offre gratuite d'un dépôt privé, GitHub refuse la **protection de branche** et aussi les **approbateurs obligatoires** d'un environnement. Sans Team, le job de production ci-dessous fonctionne, mais **personne ne l'approuve** : la seule barrière est de taper « production ». Recommandé : **GitHub Team** (environ 4 $ US par personne et par mois), puis les étapes 2 et 3 en entier. Écrire le choix dans `docs/reference/DECISIONS.md`.
- [ ] **Resend et la Loi 25** : Resend n'a pas de région au Canada ; adresse, nom et code de connexion transitent par l'Europe (Irlande). À décider et à écrire dans `DECISIONS.md` avec l'évaluation des facteurs relatifs à la vie privée, comme pour Sentry (décision 22). Sans décision : pas de courriels réels.
- [ ] **Le domaine** : l'adresse que les fidèles ouvriront (par exemple un sous-domaine du site de l'église, ou un sous-domaine de Kaïro). Il sert à Vercel, à Supabase (adresses de retour), au crochet d'envoi et à `kairo.community_domains` (lot 36). Noter : `DOMAINE = ………………`. **Choisi le 10 décembre 2026 : `vasesdhonneur.othran.com` (décision 39).**

## 1. Supabase : le projet `kairo-prod`

- [ ] Créer le projet **`kairo-prod`**, **région Canada (Central)** `ca-central-1`, **distinct** de `kairo-staging`. Mot de passe de la base : long, aléatoire, **dans le coffre partagé** tout de suite.
- [ ] Passer l'**organisation en Pro** (sauvegardes quotidiennes gardées 7 jours, pas de mise en pause). La préproduction peut rester gratuite.
- [ ] Noter la référence du projet (dans l'adresse du tableau de bord) : `PROD_PROJECT_REF`.
- [ ] **Authentication**, les mêmes réglages que la préproduction (ENVIRONNEMENTS.md, étape 3) :
  - [ ] « Allow new users to sign up » **désactivé** (décision 19) ;
  - [ ] Email : OTP **600** s, longueur **6**, mot de passe **12** caractères au moins ;
  - [ ] Multi-Factor : **TOTP** activé (inscription et vérification), SMS désactivé ;
  - [ ] Email Templates → Magic link : sujet « Votre code de connexion », corps = `supabase/templates/connexion.html` entier (repli si le crochet tombe) ;
  - [ ] SMTP : Resend (hôte `smtp.resend.com`, port 465, utilisateur `resend`, mot de passe = une clé Resend **de production**) ;
  - [ ] Rate Limits : courriels à **30** par heure au moins (à relever pour l'import des membres, lot 36).
  - [ ] **Mots de passe fuités** (lot R7) : Authentication → Attack Protection (ou Policies) → « Prevent use of leaked passwords » **activé**. Supabase refuse alors un mot de passe déjà paru dans une fuite connue (base HaveIBeenPwned, seul un début d'empreinte est envoyé, jamais le mot de passe). Réglage de l'offre **Pro** : à faire juste après le passage en Pro. L'alerte « Leaked password protection disabled » des Advisors disparaît.
- [ ] **Fonction `rls_auto_enable`** (lot R7) : elle existe dans la **préproduction** mais dans **aucune migration** (créée par un réglage du tableau de bord, qui active la RLS sur toute nouvelle table). La production, construite par les migrations seules, ne l'aura pas : c'est voulu, notre règle 1 (RLS, politiques et tests dans la migration de chaque table) en tient lieu. **Ne pas** activer ce réglage en production : la base doit rester exactement ce que disent les migrations. Si un jour on la veut, ce sera par une migration relue.
- [ ] **⚠ Production · URL Configuration** : **Site URL** = `https://DOMAINE` ; **Redirect URLs** = `https://DOMAINE/**` **et rien d'autre** : jamais de joker `*.vercel.app` en production.
- [ ] **⚠ Production · crochet d'envoi** (V02-15, ENVIRONNEMENTS.md étape 3 bis) : **après** l'étape 6 (Vercel en ligne sur le domaine) : Authentication → Hooks → Send Email → HTTPS `https://DOMAINE/api/auth/courriel` ; générer le secret, le copier dans Vercel (`SEND_EMAIL_HOOK_SECRET`) et dans le coffre ; redéployer.
- [ ] Project Settings → API Keys : créer une clé **secrète dédiée** nommée `vercel-production` (révocable seule si elle fuit) ; noter la clé **publiable**.

## 2. GitHub : l'environnement « production »

- [ ] Settings → Environments → **New environment** : `production`.
- [ ] **Deployment branches and tags** : « Selected branches » → `main` seulement.
- [ ] **Avec GitHub Team** : « Required reviewers » = Melki et Dév B, « Prevent self-review » coché.
- [ ] **Secrets de l'environnement** (pas du dépôt) :
  - `SUPABASE_ACCESS_TOKEN` : un jeton personnel Supabase **dédié** (Account → Access Tokens, nommé `github-migrate-production`) ;
  - `SUPABASE_DB_PASSWORD` : le mot de passe de `kairo-prod` ;
  - `PROD_PROJECT_REF` : la référence de l'étape 1.

## 3. GitHub : protéger `main` (avec GitHub Team)

- [ ] Settings → Rules → Rulesets → New branch ruleset, cible `main` :
  - [ ] « Restrict deletions », « Block force pushes » ;
  - [ ] « Require a pull request before merging » : 1 approbation, « Dismiss stale approvals » ;
  - [ ] « Require status checks to pass » : les vérifications de `ci.yml` (lint, types, tests, migrations, e2e), « Require branches to be up to date » ;
  - [ ] pas de contournement (« Bypass list » vide).
- [ ] Mettre à jour la décision 23 et la règle 21 de `CLAUDE.md` : la barrière n'est plus seulement `gh pr checks`.

## 4. Les migrations (job de la CI)

- [ ] Actions → **« Migrations vers la production »** → Run workflow, branche `main`, confirmation `production`.
- [ ] (Avec Team) l'autre développeur approuve dans l'onglet de l'exécution.
- [ ] Lire l'étape « Migrations à appliquer (à blanc) » : **toutes** les migrations, de `control_plane` à la dernière, sur une base vide. Puis « Appliquer » en vert.
- [ ] Le job ne charge **aucune** donnée de test (`seed.sql`, `seed-preprod.sql` : jamais en production).
- [ ] Après chaque fusion future qui contient une migration : relancer ce job (après la préproduction, jamais avant).

## 5. Le coffre de la base (notifications poussées)

Dans le SQL Editor de `kairo-prod`, **une fois**, après l'étape 6 (il faut l'adresse définitive) :

```sql
select vault.create_secret('https://DOMAINE/api/push/file', 'push_queue_url');
select vault.create_secret('<la valeur de PUSH_QUEUE_SECRET de production>', 'push_queue_secret');
```

- [ ] Fait. C'est la seule commande SQL tapée à la main en production (un réglage, aucune donnée de personne). Les tâches planifiées (`pg_cron` : absences, anniversaires, effacement des notes restreintes, passages automatiques, notifications, occurrences des cultes) sont créées par les migrations : Database → Cron doit en lister **7**.

## 6. Resend et le domaine (SPF, DKIM, DMARC)

- [ ] Resend → Domains : ajouter le **domaine d'envoi de production** (un sous-domaine dédié, par exemple `notifications.DOMAINE`), région notée.
- [ ] Chez le registraire du domaine, les enregistrements que Resend affiche :
  - [ ] **SPF** (TXT sur le sous-domaine d'envoi, `v=spf1 include:amazonses.com ~all` ou la valeur exacte affichée) et l'enregistrement **MX** de retour ;
  - [ ] **DKIM** (TXT `resend._domainkey…`, valeur affichée) ;
  - [ ] **DMARC** (TXT `_dmarc.DOMAINE`) : commencer par `v=DMARC1; p=none; rua=mailto:<adresse de l'équipe>` ; après deux semaines de rapports propres, passer à `p=quarantine`.
- [ ] Resend affiche « Verified » pour les trois.
- [ ] Une clé Resend **d'envoi seulement**, limitée à ce domaine : `RESEND_API_KEY` de production.

## 7. Vercel : environnement Production

- [ ] Passer l'équipe en **Vercel Pro** (usage commercial, limites de fonctions, journaux plus longs).
- [ ] Settings → Domains : ajouter `DOMAINE`, créer chez le registraire l'enregistrement demandé (CNAME ou A), attendre « Valid Configuration ».
- [ ] Settings → Environment Variables, environnement **Production seulement**, valeurs **neuves** (`openssl rand -base64 48` pour chaque clé aléatoire) :

| Variable | Valeur |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | L'adresse de `kairo-prod` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sa clé publiable |
| `SUPABASE_SECRET_KEY` | La clé `vercel-production` (type **Secret**, jamais `NEXT_PUBLIC_`) |
| `QR_SIGNING_SECRET` | Aléatoire, 32 caractères au moins (**Secret**) |
| `RESEND_API_KEY` | Étape 6 (**Secret**) |
| `EMAIL_FROM` | `<Nom> <noreply@notifications.DOMAINE>`, **avec les chevrons** |
| `SEND_EMAIL_HOOK_SECRET` | Étape 1, crochet d'envoi (**Secret**) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Une paire **propre à la production** (`npx web-push generate-vapid-keys`) ; la privée en **Secret**. Ne plus jamais la changer : cela désabonne tous les appareils |
| `VAPID_SUBJECT` | `mailto:` + une adresse de l'équipe |
| `PUSH_QUEUE_SECRET` | Aléatoire (**Secret**) ; la même valeur qu'à l'étape 5 |
| `NEXT_PUBLIC_SENTRY_DSN` | Le DSN Sentry (région Europe, `ingest.de.sentry.io`) |

- [ ] **Ne pas définir** en production : `PREVIEW_COMMUNITY_HOST`, `DEV_FALLBACK_HOST`, `MAILPIT_API_URL`, `SUPABASE_SLOW_CALL_MS=0`.
- [ ] « Automatically expose System Environment Variables » coché.
- [ ] Une copie de chaque secret dans le **coffre partagé**.
- [ ] Redéployer `main` en production **sans** cache de build.

## 8. Vérifications

- [ ] `https://DOMAINE/api/sante` répond **200** (et non 503).
- [ ] `curl -sI https://DOMAINE/ | grep -i x-robots-tag` → `noindex, nofollow` (décision 19).
- [ ] Avant le lot 36, la page d'accueil affiche « Adresse inconnue » : normal, aucune communauté n'est encore reliée au domaine.
- [ ] Après le lot 36 : un code de connexion arrive dans une vraie boîte, **au nom de l'église** (crochet d'envoi), et non dans les indésirables ; en-têtes du courriel : `spf=pass`, `dkim=pass`, `dmarc=pass`.
- [ ] Une erreur volontaire apparaît dans Sentry avec l'environnement `production`.
- [ ] Un service de surveillance externe (gratuit, toutes les 5 minutes) appelle `https://DOMAINE/api/sante` et alerte l'équipe (lot P5).
- [ ] Supabase → Advisors (Security et Performance) : aucune alerte « ERROR », et plus l'alerte des mots de passe fuités.
- [ ] `curl -sI https://DOMAINE/ | grep -i content-security-policy` → la politique de `apps/web/lib/csp.ts` (lot R7), avec l'adresse de `kairo-prod` dans `connect-src` ; ouvrir quelques écrans (connexion, administration, présence avec la caméra) avec la console du navigateur ouverte : aucun message « Refused to … because it violates the Content Security Policy ».

## 9. Sauvegarde et test de restauration (V08-08)

- [ ] Database → Backups : la sauvegarde quotidienne apparaît le lendemain.
- [ ] **Avant l'import réel** : des données **fictives** en production, attendre la sauvegarde, la restaurer dans un **nouveau** projet (jamais par-dessus la production), vérifier que l'application fonctionne sur la copie, **noter la durée totale**.
- [ ] Écrire le résultat dans [INCIDENT.md](INCIDENT.md) : c'est la preuve demandée par le cahier (6.2). Supprimer ensuite le projet de copie et les données fictives (procédure de la décision 16 pour la production).

## 10. La communauté et sa première église (lot 36)

Les choix du 10 décembre 2026 : domaine `vasesdhonneur.othran.com` (décision 39), courriels par Resend en Irlande depuis `notifications.othran.com` (décision 38), GitHub sur l'offre gratuite (décision 23). Dans ce guide, `DOMAINE` = `vasesdhonneur.othran.com`.

Depuis le terminal de Melki, à la racine du dépôt à jour (`main`), **après** les étapes 1 à 8. La clé secrète est tapée dans le terminal, jamais écrite dans un fichier (une clé dédiée `ouverture-eglise` dans Supabase, révoquée après usage, est le plus sûr) :

```bash
export NEXT_PUBLIC_SUPABASE_URL=https://<PROD_PROJECT_REF>.supabase.co
read -rs SUPABASE_SECRET_KEY && export SUPABASE_SECRET_KEY
```

- [ ] Créer la communauté et sa première église (le script affiche la cible et demande de retaper son nom) :

```bash
pnpm admin:ouvrir-eglise creer-communaute --communaute vasesdhonneur --nom-communaute "Vases d'honneur" --domaine vasesdhonneur.othran.com --eglise saint-hyacinthe --nom-eglise "Vases d'honneur Saint-Hyacinthe" --ville Saint-Hyacinthe --theme scripts/themes/vases-d-honneur.json --logo <chemin du logo de l'église>
```

- [ ] Ranger les deux identifiants affichés (communauté, église) dans Bitwarden, collection « Kaïro · production ».
- [ ] `https://DOMAINE/connexion` affiche le nom et le logo de l'église (et non plus « Adresse inconnue »).
- [ ] Inviter le premier super admin (le lien s'affiche une fois, valable 72 heures, à envoyer par un canal privé) : `pnpm admin:ouvrir-eglise inviter-super-admin --eglise <id de l'église> --courriel … --prenom … --nom … --adresse https://DOMAINE`.
- [ ] Le super admin configure l'église dans l'administration (Démarrage de l'église : cultes, tribus, départements, responsables).
- [ ] Le pasteur principal s'inscrit par le QR, puis : `pnpm admin:ouvrir-eglise nommer-pasteur-principal --eglise <id de l'église> --courriel …`.
- [ ] Un autre logo plus tard : `pnpm admin:ouvrir-eglise changer-logo --communaute <id de la communauté> --logo <fichier>`.
- [ ] Les **deux contacts de confiance** de l'église (au moins), désignés par écrit par l'église, membres avec un téléphone sur leur fiche : `pnpm admin:ouvrir-eglise ajouter-contact-confiance --eglise <id de l'église> --courriel … --note "…" --operateur "…"` (décision 37, procédure dans `INCIDENT.md`). Le script avertit l'église par courriel en cas de demande : `RESEND_API_KEY` et `EMAIL_FROM` dans l'environnement du terminal.
- [ ] `unset SUPABASE_SECRET_KEY` et révoquer la clé dédiée.

## Ensuite

- L'import des membres, après le test de restauration de l'étape 9. Avant de le lancer, vérifier qu'il retrouve les fiches déjà créées par les scans du QR, sans doublon (à tester en local d'abord).
- Règle permanente : **personne ne se connecte à la base de production pour modifier des données à la main**. Toute correction passe par une migration, le job ci-dessus, ou l'application.
