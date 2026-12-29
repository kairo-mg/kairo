# Lots de travail jusqu'au pilote

L'ordre de travail de toutes les tâches restantes jusqu'au pilote (1.0.0, 31 décembre 2026), regroupées en **lots** (règles : [`guides/WORKFLOW-GIT.md`](guides/WORKFLOW-GIT.md), « Travailler par lots »). La fiche de chaque version reste la source de vérité pour le détail, les critères d'acceptation et la colonne « État » ; ce fichier dit **dans quel ordre** et **avec quoi** chaque tâche part.

*Mis à jour le 26 novembre 2026. Lots 9 à 11 faits (#97 à #99), lot 12 fait (#100), lot 13 fait (#101), lot 14 fait (#102), lot 15 fait (#103), lot 16 fait (#104), lot 17 fait (#105), lot 18 fait (#106) : 0.5.0 complète ; stabilisation des tests faite (#107) ; lot 19 fait (#108), lot 20 fait (#109), lot 21 fait (#110), lot 22 fait (#111), lot 23 fait (#112), lot 24 fait (#113), lot 25 fait (#114), lot 26 fait (#115), lot 27 reporté pour l'instant, lot 28 fait (#116), lot 29 fait (#117) ; lot F (fluidité, hors plan) fait (#118), lot 30 fait (#119) ; lot M (mesure de fluidité, hors plan) fait (#120), lot 31 fait (#121), lot 32 (facultatif) reporté pour l'instant, lot 33 fait (#122) ; lot P1 (performance, hors plan) fait (#124), lot P4 fait (#125), lot P2 fait pour P2-01 à P2-04 (#126), lot P3 en relecture pour l'accueil, l'agenda et « Moi » (#127), lots P6, P7, P5 et la suite de P2 et P3 à suivre.*

## Les règles d'un lot, en bref

- Un thème cohérent, **une seule version**, environ **8 h estimées au plus**, **trois migrations au plus**.
- **Sujet sensible** (🔒 : RLS d'une nouvelle donnée personnelle, enfants, notes pastorales, dons nominatifs, consentements, suppression Loi 25) : seul ou en petit lot.
- Une branche `feat/lot-<n>-<thème>`, **un commit par tâche** (`Refs: Vxx-yy`), une demande de fusion, CI verte (règle 21).
- Colonne « État » de la fiche : « En cours » → « En relecture (#N) » → « Fait (#N) ».
- Après la fusion : lancer le workflow « Migrations vers la préproduction », puis vérifier son journal.

## Où on en est

*Mis à jour le 5 décembre 2026.* Les lots 1 à 33 du plan sont faits (0.3.0 à 0.7.0, et la préparation de la bêta), ainsi que les lots hors plan F, M, P1 à P7, D, E1 à E5, F2, G1, G2, H1 et H2, le mode formation (#146), la visite guidée (#147), le démarrage guidé (#148) et **le lot V** (finition visuelle, #150 à #155, décisions 31 à 36). **La liste « avant le gel » est finie** : clôtures 0.2.0 à 0.7.0 préparées dans `CHANGELOG.md` (étiquettes posées par Melki), tests instables corrigés à la cause. Reste : la migration `printed_church_code` et la branche `preprod`, Supabase et Vercel en Pro, les tests sur iPhone, **le lot R (retours des tests du 6 décembre, ajouté le 7 décembre)**, puis la production (lot 34) et la stabilisation (lots 35 à 38). Reportés après le pilote : le reste du lot 27, l'écran « Abonnement et facturation » (V07-13, repris par V14-11 en 1.4.0) et les 4 points de « Mon compte » (V12-24, 1.2.0).

## Lots faits

| Lot | Version | Tâches | Demande |
| --- | --- | --- | --- |
| A | 0.2.0 | V02-15, V02-16 | #84 |
| 1 | 0.3.0 | V03-10, V03-14 | #85 |
| 2 | 0.3.0 | V03-11, V03-13 | #86 |
| 3 | 0.3.0 | V03-08, V03-09, V03-12 | #87 |
| 4 | 0.3.0 | V03-01 | #88 |
| 5 🔒 | 0.3.0 | V03-02, V03-03, V03-04 | #89 |
| 6a 🔒 | 0.3.0 | V03-05 | #90 |
| 6b | 0.3.0 | V03-06, V03-07, V03-15 | #92 |
| 7 🔒 | 0.4.0 | V04-01, V04-02, V04-14 | #94 |
| 8 | 0.4.0 | V04-03, V04-04, V04-05 | #96 |
| 9 | 0.4.0 | V04-06, V04-07, V04-08 | #97 |
| 10 | 0.4.0 | V04-10, V04-11, V04-12, V04-13 | #98 |
| 11 | 0.4.0 | V04-09 | #99 |
| 12 🔒 | 0.5.0 | V05-03, V05-04 | #100 |
| 13 🔒 | 0.5.0 | V05-16, V05-17 | #101 |

Avant le 19 novembre (passage aux lots), chaque tâche avait sa demande de fusion (#29 à #83).

## Lots restants

Légende : **E** essentielle · **S** souhaitable · **P** préparatoire · 🔒 sujet sensible · *(facultatif)* : lot de tâches S, à faire seulement si le calendrier le permet.

La 0.3.0 a toutes ses tâches fusionnées ; sa clôture formelle reste à préparer (`/cloture`).

La 0.4.0 a toutes ses tâches fusionnées (#94 à #99) ; sa clôture formelle reste à préparer.

### 0.5.0 · Suivi pastoral et statuts

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 14 | Absences | V05-01 alerte d'absence (`pg_cron`) (E) · V05-02 notifications aux responsables de tribu (E) · V05-15 absence ou voyage signalé (E) | 8 h | Ton bienveillant (règle 16) |
| 15 | Fidèles à suivre et statuts | V05-05 écran « Fidèles à suivre » (E) · V05-06 historique des statuts (E) · V05-07 `newcomer` → `assembly` après 90 jours (E) | 7 h | |
| 16 | Parcours vers membre | V05-08 page « Statuts et parcours » (E) · V05-09 officialisation par le pasteur principal (E) · V05-14 « membre adulte » à 18 ans (P) | 6 h | |
| 17 | Archiver | V05-10 archiver une fiche, restauration (E) · V05-13 panneau « Archiver ou supprimer » (E) | 5 h | |
| 18 🔒 | Supprimer (Loi 25) | V05-11 anonymisation journalisée, `legal_hold` (E) · V05-12 effacement des dossiers échus (E) | 5 h | Décision 16 |

### 0.6.0 · Espace fidèle

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 19 | Gabarit et accueil | V06-01 navigation du bas (E) · V06-02 accueil « Bonjour » (E) · V06-03 verset du jour (E) | 8 h | |
| 20 🔒 | Messages (base) | V06-04 centre de notifications (E) · V06-05 `messages`, audience Zod (E) · V06-08 consentement aux courriels, désabonnement LCAP (E) | 7 h | Consentement |
| 21 | Envoi des messages | V06-06 écran d'envoi, compteur de destinataires (E) · V06-07 liste figée, file d'envoi (E) | 8 h | |
| 22 | Annonces, anniversaires, direct | V06-09 annonces côté fidèle (E) · V06-10 rappel des anniversaires (E) · V06-11 plateformes et bouton du direct (E) · V06-12 notification et page Direct (E) | 8 h | |
| 23 | Agenda | V06-13 partager (E) · V06-14 agenda semaine/mois, filtres (E) · V06-15 prochain programme, .ics (E) | 7 h | |
| 24 | PWA et notifications | V06-17 PWA Serwist (E) · V06-18 Web Push, heures calmes (E) · V06-19 aide « Installer l'application » (E) | 8 h | |
| 25 (#114, fait) | Carte et série | V06-20 carte de membre (E) · V06-21 série de présences (E) · V06-27 tables des badges (P) | 7 h | Jamais de classement ni de badge lié aux dons (règle 16) |
| 26 🔒 (#115, fait) | « Moi » | V06-22 parcours du mois (E) · V06-25 fiche modifiable, enregistrés (E) · V06-26 réglages, téléchargement des données, **suppression du compte** (E) | 8 h | Loi 25 |
| 27 *(facultatif, repris plus tard)* | Confort | V06-16 flux iCalendar (S) · V06-23 photo de profil (S) · V06-24 carte en image (S) · V06-28 « Donner mon avis » (S, fait avec V08-02, #122) | 9 h | V06-16, V06-23 et V06-24 reportées après le pilote (V12-22) |

### 0.7.0 · Dons et pilotage · gel des fonctionnalités le 13 décembre

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 28 🔒 (#116, fait) | Dons (base) | V07-01 catégories et modes (E) · V07-02 `donations` en cents (E) · V07-03 RLS des dons (E) · V07-15 tables vides 2027 (P) | 7 h | Dons nominatifs verrouillés (règle 6) |
| 29 🔒 (#117, fait) | Saisie et exports | V07-04 saisie des quêtes et dons nominatifs (E) · V07-09 exports Excel journalisés (E) | 7 h | |
| 30 (#119, fait) | Tableau de bord | V07-08 vues SQL agrégées (E) · V07-05 indicateurs clés (E) · V07-07 filtres (E) | 8 h | Vues sans données personnelles |
| 31 (#121, fait) | Graphiques et « À faire » | V07-06 graphiques (E) · V07-10 « À faire cette semaine » (E) | 8 h | |
| 32 (fait, sauf V07-13) | Démarrage et formation | V07-11 démarrage guidé (S, #148) · V07-12 mode formation (S, #146) · V07-13 écran « Abonnement » (S) | 8 h | V07-13 reportée en 1.4.0 : elle devient V14-11, branchée sur la facturation de la console (décision de Melki, 3 décembre 2026) |
| — | Revue du gel | V07-14 (E, réunion, A et B) | 1 h | Pas de code |

### 0.8.0 · Bêta

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 33 (#122, fait) | Préparer la bêta | V08-01 comptes et guide (E) · V08-02 collecte des retours (E) · V08-13 script d'import, fichier fictif (E) | 6 h | |
| 34 | Production | V08-04 Supabase Pro et Vercel Pro (E) · V08-05 domaine (E) · V08-06 courriels, SPF/DKIM/DMARC (E) · V08-07 migrations par la CI avec approbation (E) · V08-08 sauvegardes et test de restauration (E) | 8 h | **Les tableaux de bord sont faits par Melki** ; un agent prépare les scripts et la marche à suivre |
| 35 | Revues | V08-09 revue de sécurité (E) · V08-10 accessibilité, téléphone d'entrée de gamme (E) · V08-11 politique de confidentialité (E) · V08-12 procédure d'incident (E) | 7 h | |
| — | Corrections | V08-03 problèmes bloquants et importants (E, A et B) | 10 h | Au fil des retours, en petits lots de corrections |

### 1.0.0 · Pilote

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 36 | Mise en place de l'église | V10-01 prérequis (E) · V10-02 configurer l'église réelle (E) · V10-03 import des membres (E) · V10-04 premier super admin (E) | 6 h | En production : par Melki, jamais par un agent |
| 37 | Formation et répétition | V10-05 formation (E) · V10-06 écran du QR à l'accueil, affiches (E) · V10-07 répétition générale (E) · V10-08 plan du jour J (E) · V10-09 « Quoi de neuf » (S) | 8 h | |
| 38 | Lancement | V10-10 lancement (E) · V10-11 surveillance (E) · V10-12 étiquette `v1.0.0`, bilan (E) | 6 h | |

### Hors plan · Lot F, fluidité (#118, fait)

Demandé par Melki le 25 novembre 2026 après un essai sur iPhone (« pas fluide comme une application ») ; aucune tâche des fiches ne le couvrait. Ce qui est fait :

- **La barre du bas ne se redessine plus** : les pages fidèles passent dans le groupe de routes `app/(fidele)/` (les adresses ne changent pas), dont la mise en page porte la barre. L'onglet touché prend aussitôt la couleur active et son icône pulse pendant que la page se prépare (`useLinkStatus`).
- **Les lectures en parallèle** sur l'accueil (7 à la fois, puis 2) et dans « Moi » (3), au lieu de les enchaîner.
- **Les écrans déjà visités restent prêts 30 secondes** dans le navigateur (`experimental.staleTimes.dynamic`) ; une action vide ce cache (`router.refresh`).
- **« Enregistrer » change tout de suite** (`useOptimistic`), puis le serveur confirme ; refus : retour à l'état d'avant, avec le message.
- **Le toucher** : pas de rectangle gris, pas de délai de double-toucher, un léger enfoncement des onglets et des boutons, une entrée de 180 ms à chaque écran ; **rien de tout cela si le téléphone demande de réduire les animations** (`motion-safe:`, `motion-reduce:`).
- **Écarté après essai** : des squelettes `loading.tsx`. Next.js envoie alors la page avant de savoir si elle est permise : une page refusée répondait 200 au lieu de 404, une redirection se faisait dans le navigateur (décision 19 et 26 tests en échec). Le retour au toucher de la barre les remplace.
- **Reste à faire par Melki (tableau de bord Vercel)** : placer les fonctions près de la base (Vercel → Settings → Functions → région la plus proche de Montréal, la base `kairo-staging` étant en `ca-central-1`) ; aucun réglage de région n'est dans le dépôt. Et essayer l'application **installée sur l'écran d'accueil**, pas dans un onglet de Safari.

### Hors plan · Lot M, mesure de fluidité (#120, fait)

Demandé par Melki le 25 novembre 2026, à la suite du lot F : savoir où part le temps de l'accueil (2,35 à 2,57 s sur iPhone, application installée, alors que le SQL ne prend que 1 à 32 ms). Ce qui est fait :

- **Le journal des appels lents dit lequel** : `supabase.appel_lent` (packages/db/src/timeout.ts) ajoute le **chemin nettoyé** (ex. `/rest/v1/rpc/my_streak`, sans requête ni hôte ; identifiants, courriels, segments encodés, jetons et noms de fichiers de Storage masqués en `:id`) et la méthode. La règle de V01-22 (« jamais le chemin ») est révisée, note datée dans la fiche 0.1.0. **Seuil réglable** par `SUPABASE_SLOW_CALL_MS` (0 à 30000, défaut 1000 ; une valeur invalide revient au défaut, signalée une seule fois ; 0 journalise tout, pour mesurer).
- **Corrections d'un audit** (autorisées par Melki) :
  - « Église » : seulement les départements de SON église et SES adhésions (un pasteur voyait « Membre » partout), en un seul aller-retour.
  - Le fuseau de l'église vient de `my_member_card` (et non plus du verset du jour, qui sans verset retombait sur l'heure UTC du serveur) ; les dates des messages, notifications, enregistrés, de la fiche, des données et des messages de l'administration sont affichées à l'heure de l'église ; nom de l'église sur la page Direct.
  - En-têtes de sécurité (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, plus d'`X-Powered-By`) ; délai de 15 s pour les exports Excel ; la cellule de la communauté au lieu de « ca-central » écrit en dur (messages) ; `--skip-vault` dans la migration vers la préproduction ; variables documentées.
- **Mesures locales** (base Docker sur la même machine, construction de production, `SUPABASE_SLOW_CALL_MS=0`, fidèle de test, médiane de 3) :

  | Écran | Réponse du serveur | Chaîne d'appels | Rendu (estimé) | Appels |
  | --- | --- | --- | --- | --- |
  | Accueil | 90 ms | 53 ms (5 étapes l'une après l'autre) | 37 ms | 15 (somme 164 ms) |
  | « Église » | 43 ms | 13 ms (2 étapes) | 30 ms | 4 |
  | Accueil, démarrage à froid du serveur | 580 ms | 255 ms | 325 ms | 19 |

  Dans le navigateur, l'accueil se charge en 306 ms (dont 200 après l'arrivée de la page). Aucune vérification de session par le réseau à chaque requête ; `get_community_theme` est appelé deux fois de suite quand son cache de 60 s expire (proxy, puis page).
- **Ce que ça dit** : en local, le serveur répond vite ; les 2,4 s mesurées sur iPhone viennent donc de ce qui n'existe pas ici : la distance entre Vercel et Supabase multipliée par les 5 à 7 étapes successives de l'accueil, et les démarrages à froid. À confirmer sur l'aperçu avec `SUPABASE_SLOW_CALL_MS=50` et les journaux Vercel.
- **Reste à faire** (rapport de la demande de fusion) : une fonction SQL unique pour l'accueil, `<Suspense>` après les vérifications d'accès, le préchargement des onglets ; et, de l'audit : la règle pour un fidèle de plusieurs églises, l'église vérifiée à l'envoi de chaque formulaire de l'administration, les allers-retours en série de l'administration, la clé ES256 en local, une fonction `my_home_church` (migration) qui ferait gagner un aller-retour à chaque page fidèle. `CELLULE_FILE_PUSH` reste « ca-central » au pilote : à boucler sur les cellules en 2027.

### Hors plan · Lots P1 à P7, performance (à faire avant la bêta 0.8.0)

Décidé par Melki le 25 novembre 2026 : tout faire avant le gel du 13 décembre. Ces lots ne créent aucune fonctionnalité ; ils rendent l'application rapide et sûre. **Une session par lot**, qui lit cette section puis `CLAUDE.md`, et rien d'autre de cette conversation.

**Constats mesurés le 25 novembre 2026** (journaux Supabase `edge_logs` et journaux Vercel, préproduction, depuis 17 h 30 UTC) :

- Fonctions Vercel en **`yul1`** (720 appels sur 742 venus de Montréal) ; clé JWT Supabase déjà **ECC P-256** (`getClaims` vérifie sur place).
- Appel « chaud » chez Supabase : tables simples 15 à 20 ms en médiane ; fonctions de l'accueil 60 à 95 ms (`my_notifications` 94, `current_live_session` 82, `my_streak` 69, `verse_of_the_day` 69, `my_saved_items` 67, `my_messages` 61) ; plus environ 35 ms de trajet. L'accueil fait 5 à 7 étapes successives.
- **Appels « à froid » et rafales** : après quelques minutes sans trafic, ou quand plusieurs requêtes arrivent ensemble (préchargements), les premiers appels prennent 0,3 à 2,7 s. Le 25 novembre à 18:24:47 UTC, `get_community_theme` a dépassé le délai de 3 s : **page « indisponible » (503)** servie à tort.
- `get_community_theme` est appelé à chaque requête (72 appels pour 77 `persons`) : le cache en mémoire n'est pas partagé entre le proxy et les pages sur Vercel. `/.well-known/jwks.json` est téléchargé à chaque nouvelle instance (47 fois).
- `OPTIONS /` et `HEAD /` exécutent tout l'accueil (7 appels à Supabase).
- Administration : `verifierAccesAdmin` fait 3 étapes, puis rôles et modules, avant les données de la page.
- Champs de saisie à 14 px (`text-copy`) : Safari zoome la page au toucher. Aucun `overscroll-behavior`.
- iPhone, application installée : accueil 2,35 s et 2,57 s à froid, 0,74 s à chaud.

**Objectifs** (mesurés sur iPhone et dans les journaux) : réaction au toucher < 100 ms ; contenu < 500 ms à chaud et < 1,5 s à froid (p95) ; **zéro** page « indisponible » due à une lenteur.

**Règles communes** : un lot = une branche = une demande de fusion ; périmètre de fichiers annoncé dans le plan, tout fichier en plus est signalé avant d'y toucher ; CI verte, fusion par un humain (règle 21) ; mesure en préproduction après chaque fusion, consignée ici.

| Lot | Thème | Tâches | Est. | Ordre |
| --- | --- | --- | --- | --- |
| P1 (#124, fait) | Communauté en cache, résistante aux pannes (décision 27) | P1-01 choisir le cache partagé entre proxy et pages (Runtime Cache de Vercel, `@vercel/functions`, à vérifier dans sa doc ; `unstable_cache` est remplacé par `use cache` en Next 16, qui demanderait `cacheComponents`), décision dans `DECISIONS.md`, dépendance justifiée (règle 20) · P1-02 `getCommunityByHost` passe par ce cache, clé = domaine normalisé, 60 s · P1-03 dernière réponse **positive** servie en cas d'erreur ou de délai dépassé, 10 min au plus, journalisée · P1-04 un domaine inconnu ou désactivé n'est jamais servi depuis le cache · P1-05 tests : cache, erreur, inconnu, **aucune communauté servie à un autre domaine** · P1-06 mesure avant et après | 4 h | 1 |
| P4 (#125, fait) | Sensation d'application native | P4-01 jeton de 16 px pour les champs (`Input`, zones de texte, listes) · P4-02 `overscroll-behavior` bloqué sur la page, gardé sur les zones qui défilent · P4-03 transitions courtes entre écrans (View Transitions), coupées si les animations sont réduites · P4-04 position de défilement au retour · P4-05 bouton d'envoi visible clavier ouvert · P4-06 revue à 360 px (`100dvh`, zones sûres, 44 px, contraste) · P4-07 *(facultatif)* écran de démarrage iOS | 4 h | 2 |
| P2 (#126 et #128, fait) | Un écran = un aller-retour | P2-01 migration `my_home_church` (+ `GRANT`, pgTAP autorisé et refusé) · P2-02 remplacer `egliseDuFidele` · P2-03 migration `fidele_home` en `SECURITY INVOKER` (+ pgTAP d'isolation) · P2-04 l'accueil l'utilise (résultat lu par un schéma Zod de `packages/core`), 2 appels au plus · P2-05 `fidele_agenda` (avec `programmesDuFidele` en une étape) · P2-06 `fidele_moi` · P2-07 accélérer `my_notifications`, `current_live_session`, `my_streak` (`explain analyze` avant et après) · P2-08 *(facultatif)* fusionner les politiques permissives multiples (8 tables) · P2-09 tous les tests, puis migrations vers la préproduction | 8 à 12 h | 3 |
| P3 (#127, fait ; suite en relecture) | L'écran n'attend jamais | P3-01 composant `Squelette` dans `packages/ui` · P3-02 accueil : `notFound` et `redirect` d'abord, **puis** `<Suspense>` par bloc ; e2e sur les codes HTTP (307, 404, 503) · P3-03 même chose sur Agenda, « Moi », Église, Messages, Notifications · P3-04 préchargement explicite des 4 onglets, `prefetch={false}` ailleurs · P3-05 évaluer `partialPrefetching` et l'exclusion des préchargements du proxy (`missing: next-router-prefetch`), sans jamais servir une session périmée · P3-06 trouver l'origine des `OPTIONS /` et `HEAD /`, y répondre sans rendre la page | 8 h | 4 |
| P6 (#129, fait ; P6b en relecture) | Administration rapide | P6-01 migration `admin_context` : églises, église active, rôles, session active, modules, pasteur principal, en un appel (+ pgTAP) · P6-02 `verifierAccesAdmin` l'utilise · P6-03 pointage QR : un appel par scan, < 300 ms à chaud · P6-04 regrouper les lectures en série (tableau de bord, fiches, cultes) · P6-05 `<Suspense>` et squelettes sur les pages lourdes · P6-06 revue tablette (768 à 1 024 px) | 8 h | 5 |
| P7 (en relecture) | Entrée par QR et inscription | P7-01 mesurer `/c/[churchSlug]` et l'inscription (un scan réel), réduire les étapes · P7-02 formulaire : 16 px, `inputmode`, `autocomplete`, bouton visible clavier ouvert · P7-03 e2e profil iPhone, réseau « Slow 4G », < 2 s | 4 h | 6 |
| P5 (en relecture) | Garder chaud et surveiller | P5-01 route `/api/sante` (sans donnée, `noindex`, lecture minimale) · P5-02 tâche planifiée Vercel toutes les 5 min (**ne tourne que sur le déploiement Production** : effet vérifié en 0.8.0) · P5-03 mesure finale iPhone et journaux, consignée ici | 3 h | 7 |

**Fait au lot P4 (#125, fusionné)** : P4-01 le plancher de 16 px des champs existait déjà depuis #95 (le constat « 14 px » venait d'une mesure sur ordinateur) : documenté et vérifié sur iPhone et Android ; P4-02 page sans rebond, zones de l'administration en `overscroll-contain` ; P4-03 `template.tsx` (120 ms, opacité de départ 0,6) : l'ancienne animation du layout ne jouait qu'une fois ; P4-04 Next restaure déjà la position de défilement au retour (le réglage `scrollRestoration` n'y change rien, essayé) : gardé par un test ; P4-05 barre d'onglets effacée tant qu'un champ a le focus, `interactive-widget=resizes-content` ; P4-06 revue à 360 px de 11 écrans fidèles : aucun débordement, onglets de 44 px. **Reste** : « Bonjour, prénom » est coupé à 360 px sur l'accueil, même pour un prénom court (à reprendre avec P3, qui réécrit l'accueil) ; P4-07 (écran de démarrage iOS) non fait, facultatif.

**Fait au lot P2, première partie (#126)** : P2-01 `my_home_church` (l'église, l'appartenance, le nom et le fuseau en un appel, sans connaître la personne d'avance) ; P2-02 `egliseDuFidele` et ses variantes passent par elle, lancées en même temps que `getCurrentPerson` sur les écrans fidèles ; P2-03 `fidele_home` en `SECURITY INVOKER` (tout l'accueil en un objet) ; P2-04 l'accueil n'appelle plus qu'elle, lue par un schéma Zod. **Mesure locale** : accueil avant 15 appels en 5 étapes (réponse 110 à 185 ms), après 1 appel (88 à 170 ms) ; `fidele_home` s'exécute en 19 ms environ dans Postgres, chaque fonction qu'elle compose entre 0,5 et 6 ms : les 60 à 95 ms relevés en préproduction sont surtout le coût par requête, payé une fois au lieu de cinq étapes. **À mesurer en préproduction après la fusion.** Reste P2-05 à P2-09 (Agenda, « Moi », accélération de `my_notifications` et compagnie, politiques permissives, migrations vers la préproduction).

**Fait au lot P2, suite (en relecture)** : P2-05 `fidele_agenda` (le module, le fuseau et les programmes en un appel, même règle que l'ancien `programmesDuFidele` : avant, trois étapes et sept appels) ; P2-06 `fidele_moi` (la carte, les courriels et les absences en un appel, au lieu de trois) ; `fidele_eglise` (les départements de son église et le statut de ses adhésions, lancé EN MÊME TEMPS que la fiche : avant, deux étapes). Trois migrations, `SECURITY INVOKER`, `GRANT` explicite, pgTAP (autorisé, refusé, isolation entre personnes et entre communautés), réponses lues par Zod (`packages/core/src/ecrans-fidele.ts`). Fonctions essayées sur une base PostgreSQL 16 de contrôle (exclusions de l'agenda, ordre des préférences, statuts d'adhésion). **Préchargement attendu** : l'agenda, « Moi » et Église font chacun un seul appel d'écran (plus la fiche et `my_home_church`, déjà en parallèle) ; les ~23 appels par écran ouvert devraient tomber à une dizaine. **À mesurer en préproduction après la fusion.** Reste : la lecture séparée de la fiche (`persons`) sur chaque page fidèle (une 4e migration : prochain lot), P2-07, P2-08.

**Fait au lot P3, première partie (#127)** : P3-01 composants `Squelette` et `ZoneEnChargement` (`packages/ui`) ; P3-02 et P3-03 pour l'accueil, l'agenda et « Moi » : vérifications dans `page.tsx` (communauté, session, fiche, session active, église), puis la coque et son squelette, le contenu (`contenu-*.tsx`, qui ne redirige jamais, test Vitest à l'appui) sous `<Suspense>` ; dans « Moi », le contenu de l'onglet a son propre squelette ; P3-04 les 4 onglets préchargés en entier (`prefetch={true}`, gardés 30 s : `staleTimes.static`), `prefetch={false}` sur les autres liens de ces écrans et sur la présence. Codes HTTP vérifiés en e2e (`codes-http.spec.ts`) : 307 sans session, 404 d'une adresse inconnue, 404 de l'agenda sans église ; le 503 reste décidé par le proxy. **Mesure locale (iPhone simulé)** : premier octet 32 à 44 ms ; toucher un onglet préchargé, contenu en **145 ms et aucun appel** au toucher ; mais chaque écran ouvert déclenche environ **23 appels** (préchargement des onglets) au lieu de 3 à 10. Sans préchargement complet (essayé) : 3 à 9 appels, mais le toucher d'« Agenda » prend 521 ms et 9 appels. **À trancher en préproduction** (offre Supabase) : garder le préchargement complet, ou le réserver aux écrans légers. Reste P3-03 pour Église, Messages, Notifications ; P3-05 ; P3-06.

**Fait au lot P6 (#129, fusionné)** : trois migrations. P6-01 `admin_context` (`SECURITY INVOKER`) : les églises administrées, l'église active (le cookie du sélecteur n'est retenu que s'il désigne une église administrée, même règle que `chooseActiveChurch`, revérifiée côté serveur), la session active, la fiche, les rôles, le pasteur principal, les modules et l'accès aux notes confidentielles, en un appel ; P6-02 `verifierAccesAdmin`, `getAdminChurches`, `getActiveChurch` et `getActiveChurchAuthority` en viennent tous (les 76 fichiers qui les appellent n'ont pas changé). `admin_dashboard` (`SECURITY INVOKER`) : le tableau de bord en un appel, **mêmes chiffres** que les fonctions des lots 30 et 31 (pgTAP : égalité sur cinq jeux de filtres) ; « À faire » est lu une fois par requête, partagé entre le gabarit et la page. P6-03 pointage par carte : un appel par scan (l'église vient du cookie, revérifiée par la base ; repli sur l'église active si la base refuse le droit) ; `record_member_card_attendance` exige désormais une **session active** (un appareil déconnecté à distance ne pointe plus). P6-05 vérifications d'abord, puis `<Suspense>` et squelettes sur le tableau de bord, Fidèles, Pointage (deux étapes au lieu de cinq) et Dons ; codes HTTP en e2e (`e2e/admin/codes-http.spec.ts` : 307 sans session et en aal1, 404, 403). Préchargement : le menu de l'administration en entier (`prefetch`), `prefetch={false}` sur les 25 autres liens de l'administration. **Mesures locales** (production locale, base Docker, `SUPABASE_SLOW_CALL_MS=0`, pasteur de Montréal, médianes) :

  | Page (une requête, sans préchargement) | Appels avant | Appels après | Premier octet avant → après |
  | --- | --- | --- | --- |
  | Tableau de bord | 19 | 3 | 74 → 36 ms |
  | Fidèles | 15 | 7 | 72 → 37 ms |
  | Pointage | 14 | 5 | 60 → 40 ms |
  | Dons | 15 | 6 | 62 → 48 ms |
  | Cultes (non modifiée) | 15 | 7 | 57 → 42 ms |
  | Tribus et départements (non modifiée) | 10 | 2 | 44 → 34 ms |

  Toucher un lien du menu : avant 64 à 246 ms et 0 à 52 appels pendant le toucher ; après 51 à 105 ms et 0 à 2 appels. Mais chaque écran ouvert déclenche 60 à 65 appels (préchargement du menu entier, gardé 30 s), contre 30 à 72 avant : **à surveiller en préproduction** sur l'offre Free, comme pour P3. Un scan de carte : 6 ms dans Postgres. `admin_dashboard` : 51 à 63 ms dans Postgres sur 42 000 présences fictives, autant que les lectures séparées (le gain est dans les allers-retours) ; essayé et écarté, regrouper la vue des présences par église (même plan). **À mesurer en préproduction après la fusion.** Reste : P6-04 et P6-06, faits au lot P6b.

**Fait au lot P6b (en relecture)** : une migration. P6-04 `admin_member_file` (`SECURITY INVOKER`) : la fiche d'un fidèle dans l'administration en un appel (appartenance, fiche, groupes, foyer et noms, parent consentant, conservation des notes, droits sur les notes et les visites, historique, parcours), lue par un schéma Zod et partagée entre le titre de l'onglet et la page ; les présences sous `<Suspense>`. pgTAP : mêmes contenus que les lectures d'avant, périmètre du responsable de tribu, isolation entre églises et communautés. Cultes : les modules viennent du contexte (3 étapes → 2). P6-06 revue tablette (`e2e/admin/tablette.spec.ts`, 24 écrans, 768 et 1 024 px, pasteur principal et super admin) : aucun défilement horizontal (page et zone de contenu), une seule cible sous 44 px trouvée et corrigée (« Voir le registre » du tableau de bord). **Mesures locales** : fiche d'un fidèle 18 → 4 appels, premier octet 113 → 68 ms (et 15 → 4, 101 → 54 ms pour une autre fiche) ; `admin_member_file` 19 à 25 ms à chaud dans Postgres ; cultes 7 → 6 appels. **Reste**, signalé hors du plan : `acces/page.tsx`, `exports/page.tsx` et `qr/actions.ts` relisent encore les modules (`church_modules`) au lieu du contexte.

**Fait au lot P3, suite (en relecture)** : P3-03 pour Église, Messages et Notifications : vérifications dans `page.tsx` (communauté, fiche : 307 et 404 vrais), puis le titre et le squelette ; le contenu (`contenu-*.tsx`, qui ne redirige jamais) sous `<Suspense>`, sa lecture lancée EN MÊME TEMPS que celle de la fiche (aucune étape ajoutée) ; dans Notifications, le bouton « Tout marquer comme lu » reste à côté du titre (planche), dans sa propre zone `<Suspense>` qui attend la même lecture. Codes HTTP en e2e (`codes-http.spec.ts` : 307 sans session sur les trois écrans). P3-05 **préchargement à l'intention** pour le menu de l'administration (`menu-administration.tsx`) : aucun lien préchargé à l'ouverture d'un écran ; un lien l'est en entier dès que la souris l'approche, qu'il reçoit le focus ou que le doigt le touche. Les 4 onglets des fidèles restent préchargés en entier (23 appels par écran, toucher en 145 ms, mesuré au lot P3). P3-06 `OPTIONS` : réponse 204 du proxy, sans chercher la communauté ni rendre la page (test du proxy) ; `HEAD` inchangé : son origine ne se retrouve plus dans les journaux (une heure de rétention), et répondre sans rendre la page dirait « 200 » à une personne non connectée qui doit recevoir 307. Test `natif.spec.ts` (iPhone) : la hauteur de « Moi » se mesure une fois le contenu arrivé (instable depuis P3). **Mesures locales** (production locale, base Docker, `SUPABASE_SLOW_CALL_MS=0`) :

  | Mesure | Avant | Après |
  | --- | --- | --- |
  | Appels par écran admin ouvert (préchargement compris) | 59 à 64 | 6 à 14 |
  | Toucher d'un lien du menu, 60 à 100 ms d'avance (un tap) | 53 à 118 ms | 65 à 176 ms |
  | Toucher d'un lien du menu, 150 à 300 ms d'avance (souris) | 53 à 118 ms | 46 à 130 ms |
  | Premier octet Église, Messages, Notifications | 29 à 34 ms | 25 à 26 ms |

  Cas limite : un clic sans AUCUNE avance (un script, jamais une main) prend jusqu'à 855 ms, le préchargement et la navigation partant ensemble. **À mesurer en préproduction.** Reste : `HEAD /` (à revoir si les journaux montrent qu'il coûte), `messages/[id]` et les sous-pages de « Moi » sans squelette.

**Clôture du lot P2** (avec le lot P7) : P2-07 **sans changement**. Mesuré dans Postgres sur un volume fictif (400 notifications, 2 ans de présences, base locale) : `my_notifications` 10 à 14 ms, `current_live_session` 1 à 2 ms, `my_streak` 6 à 9 ms, tout l'accueil (`fidele_home`) 18 à 23 ms. Les 60 à 95 ms relevés en préproduction étaient le trajet et le coût par requête, que `fidele_home` paie déjà une seule fois. La fiche lue dans le même appel que l'église : **non fait** (les deux partent déjà en même temps : un appel de moins, aucune attente en moins, pour une migration et une modification de `getCurrentPerson`). P2-08 (politiques permissives multiples sur `persons`, `memberships`, `member_roles`, `group_members`, `messages`, `message_recipients`, `donations`, `live_platforms`, avertissement Supabase) : **après le pilote**, dans un lot dédié avec pgTAP par table (règles d'accès des tables les plus sensibles, gain faible au volume du pilote). Avis « INFO » de Supabase (80 clés étrangères sans index, 116 index inutilisés en préproduction) : rien à faire avant d'avoir des données réelles.

**Fait au lot P7 (en relecture)** : P7-01 parcours mesuré sur un iPhone simulé (profil iPhone 14, réseau « Slow 4G » de Chrome, processeur ralenti 4 fois) : du scan à l'écran d'entrée 1,3 s (31 ko de HTML ; 475 ko au total, dont environ 330 ko de JavaScript, React et Next) ; le serveur des deux écrans ne lit presque rien (l'entrée est un cookie signé). Seule étape réduite : l'écran d'entrée **précharge ses deux suites** (`/inscription`, `/connexion`) pendant que la personne le lit ; du toucher de « Non, créer ma fiche » au formulaire : avant 1,0 à 1,6 s, après 276 à 374 ms. La redirection 303 du scan reste (elle retire le jeton de l'adresse et de l'historique). P7-02 clavier du téléphone : majuscule au début des prénoms et des noms ; pour le courriel ou le téléphone, ni majuscule automatique (iOS en mettait une au courriel) ni correction, touche « suivant » ; le plancher de 16 px des champs existait déjà (P4-01). P7-03 `e2e/inscription-mobile.spec.ts` : profil iPhone 14 et « Slow 4G » (Chromium, projet Android : WebKit ne ralentit pas le réseau) : scan → écran d'entrée < 2 s, toucher → formulaire < 1 s, attributs du clavier vérifiés. **Signalé** : le logo de l'église pèse 61 ko pour un affichage de 96 px (fichier déposé par l'église ; une version réduite au dépôt, côté console 1.1.0, réglerait la question).

**Fait au lot P5 (en relecture)** : P5-01 route `/api/sante` : aucune donnée (`{ "etat": "ok" }` en 200, `{ "etat": "indisponible" }` en 503, rien d'autre), une seule lecture minimale du plan de contrôle (`get_community_theme`, la fonction du proxy, pour le domaine réservé `sante.invalid` : la base répond et ne trouve rien), jamais en cache (`no-store`), jamais indexée (`noindex`) ; hors du proxy, pour répondre à n'importe quelle adresse (celle de Vercel comprise). Tests : route (Vitest : réponse, lecture unique, en-têtes, erreur et panne sans détail), proxy (exclusion), e2e (200 sur l'adresse de la communauté et sur une adresse inconnue). Mesure locale : 8 à 13 ms à chaud. P5-02 **prêt, pas branché** : la tâche planifiée de Vercel ne tourne que sur le déploiement Production, et le projet est sur l'offre Hobby jusqu'à V08-04 (lot 34, Vercel Pro) ; une tâche toutes les 5 minutes risquerait d'y faire échouer TOUS les déploiements. Au lot 34, ajouter `apps/web/vercel.json` :

  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "crons": [{ "path": "/api/sante", "schedule": "*/5 * * * *" }]
  }
  ```

  D'ici là, et en plus ensuite, un **service de surveillance** externe (offre gratuite, toutes les 5 minutes) qui appelle `/api/sante` garde l'application chaude ET alerte si elle répond 503 ou ne répond plus. P5-03 **à mesurer en préproduction et sur iPhone** (après « Migrations vers la préproduction » pour #129 et #130) : toutes les mesures « à mesurer en préproduction » des lots P1 à P7 (journaux Supabase `edge_logs`, colo YUL ; journaux Vercel), l'accueil et l'administration à chaud et à froid sur l'iPhone, application installée, et l'effet de la surveillance sur les démarrages à froid.

**Tests instables corrigés (après P5)** : `admin/sensitive-access.spec.ts` et `admin/pointage.spec.ts` agissaient avant que la page soit interactive (hydratée), et la suite complète, plus chargée, rendait l'écart visible. Corrigé **dans l'application** :
- Notes confidentielles (`pastoral-notes.tsx`) : le champ n'est plus piloté par React (un texte saisi avant l'hydratation était effacé, le bouton restait grisé pour toujours) ; le bouton reste grisé tant que React n'est pas chargé (un envoi partait sinon comme un formulaire ordinaire, en GET, avec le texte de la note dans l'adresse) ou que le champ est vide (planche inchangée).
- Caméra du pointage (`card-scanner.tsx`) : « Activer la caméra » est désactivé tant qu'il ne peut pas fonctionner.
- Dans le test du pointage, la cause n'était pas la lenteur de la caméra : l'aperçu vidéo était défilé à l'écran alors qu'il était encore caché ; il apparaissait ensuite hors de l'écran, où Chromium suspend les images, et aucune carte n'était lue. Le test attend maintenant que l'aperçu soit affiché avant de le faire défiler.

**À faire par Melki** (réglages, jamais par un agent) : brancher un service de surveillance sur `https://<préproduction>/api/sante` toutes les 5 minutes (si les aperçus sont protégés par l'authentification de Vercel, il lui faudra le contournement de protection, ou une adresse non protégée) ; au lot 34, ajouter la tâche planifiée de P5-02 ; retirer `SUPABASE_SECRET_KEY` de la cible Production de Vercel (le guide la veut en Preview seulement) ; passer le connecteur Supabase en lecture seule ; `SUPABASE_SLOW_CALL_MS` à `300` en Preview pendant les lots, puis la retirer ; une adresse de préproduction stable, puis réinstaller l'application sur l'iPhone ; relancer « Migrations vers la préproduction » après P2 et P6 ; décider de l'offre Supabase de production dans `DECISIONS.md` (les rafales saturent l'offre Free) ; relire avec Dév B le `--skip-vault` ajouté à `migrate-staging.yml` par le lot M.

### Hors plan · Lot D, fidélité à la planche v1.6 (audit du 27 novembre 2026)

Règle de lecture (décision 21) : la planche fait foi pour la mise en page, la charte de l'église pour les couleurs et les polices, les règles de `CLAUDE.md` (44 px, contraste, aucun nom au tableau de bord) pour le reste.

- **D1 · Charte et composants (fait, en relecture)** : composant `Switch` dans `packages/ui` (case à cocher native restylée, `role="switch"`, sans JavaScript ni dépendance), utilisé pour les choix « activé ou non » (réglages du fidèle, étapes exigées des statuts) ; une icône distincte par entrée du menu de l'administration (test d'unicité). Les grands aplats (verset, « Moi », série, direct, connexion) étaient **déjà** au vert foncé de la charte (`#075E54`) : la planche utilise un vert presque noir (`#083F3B`), la charte l'emporte. Le libellé doré « Verset du jour » de la planche n'est pas repris : sur le vert foncé de la charte, l'or n'atteint pas 4,5 : 1 pour un petit texte.
- **D2a · Espace fidèle, interface (fait, en relecture)** : actions du verset en icônes ; Direct : date du prochain culte et interrupteur « M'avertir au début du culte » (préférence `live`) ; carte « Moi » en dégradé aux couleurs de l'église avec « Ma fiche › » ; Mon église : « Rejoindre » en contour, pastilles « Membre » et « En attente ».
- **D2b · Mon église, lecture (fait, en relecture, migration `fidele_church_groups`)** : carte « Ma tribu » et, par département, le responsable en « Prénom N. » et le **nombre** de membres (jamais la liste, jamais le nom complet ni les coordonnées). `my_church_groups` est `SECURITY DEFINER` (la RLS ne laisse pas un fidèle lire les autres fiches) et limitée à l'église d'origine de la personne connectée ; `fidele_eglise` reste `SECURITY INVOKER` et l'unique appel de l'écran. pgTAP `fidele_church_groups.test.sql` (20). **La migration doit être appliquée à la préproduction AVANT de mettre à jour la branche `preprod`.**
- **Non repris, hors version** : « Prochain badge » (badges, 1.5.0), « Partager ma carte » (V06-24, lot 27 reporté), bouton « J'aime » du verset (aucune donnée prévue).
- **D3 · Administration, écrans courants (fait, en relecture, migration `admin_people_activity`)** : cloche « À faire » dans la barre du haut (pasteur et super admin, module Présences) ; liste des fidèles : actions à droite, recherche et filtres sur une ligne, colonnes « Dernière présence » et « Suivi » (en un appel, `SECURITY INVOKER` : la RLS des présences et `follow_up_list` décident ; le suivi n'est montré qu'au pasteur et au responsable de tribu) ; « Suivi pastoral » (titre et menu de la planche) ; statuts en pastilles ; registre des dons : rangée d'indicateurs (total de la période, puis chaque catégorie) ; fiche : « Officialiser comme membre » dans l'en-tête. pgTAP `admin_people_activity.test.sql` (13). **Migration à appliquer à la préproduction AVANT de mettre à jour `preprod`, avec `fidele_church_groups`.**
- **Non repris en D3** : recherche rapide ⌘K (la planche la marque « prévue après le pilote ») ; badge « Église réelle » (mode formation, cahier 4.15, pas encore construit) ; bouton « Modifier » de la fiche admin (aucun formulaire de modification de l'identité n'existe : nouvelle fonction, à décider) ; dernière présence dans le sous-titre de la fiche (la carte Présences la montre déjà) ; état du suivi modifiable dans la liste (écart voulu, V05-05 : il se déduit des appels et visites) ; « À faire » avait déjà ses boutons d'action (l'audit les voyait tous cochés, données de test).
- **D4 · Décisions de Melki (27 novembre 2026)** : noms au tableau de bord : **non** (V07-08 gardée, les noms restent dans « Suivi pastoral ») ; espace fidèle sur ordinateur : **après le pilote (1.2.0)** ; connexion par lien à l'administration : **non** (mot de passe et double authentification, V02-11) ; administration au téléphone : **non** (règle 15) ; pointage en plein écran : **avant le pilote**.
- **D4 · Borne d'accueil (fait, en local)** : `/admin/pointage/borne`, écran plein par-dessus le gabarit (les gardes de l'administration restent actifs), compteur, QR d'entrée, nouveau venu, recherche, grille de cartes ; un toucher pointe (affichage immédiat, `sync_offline_attendance` confirme ; refus ou panne : la carte revient) ; retirer une présence reste une correction avec motif. Aucune migration. Tests unitaires (5) ; parcours dans `pointage.spec.ts`, sur le culte que ce test crée (une borne qui créerait ses propres cultes changeait les écrans vérifiés par `cultes.spec.ts`), avec un vrai pointage confirmé après rechargement et 768 à 1 024 px sans débordement ; `borne.spec.ts` : refus au média. Entrée : « Ouvrir la borne d'accueil (plein écran) » sur le pointage.
- **Tests instables corrigés (après D3)** : pointage à 360 px (la liste des cultes prenait la largeur de son option la plus longue : champs empilés sur téléphone, largeur fixe au-delà) ; pointage hors ligne (déjà hors ligne à l'ouverture, le panneau restait fermé : il s'ouvre au démarrage). Suite complète : 232 sur 232 du premier coup.

### Hors plan · Lot E, l'entrée du fidèle (29 novembre 2026)

- **E1 · L'écran « Présence » de la planche (fait, #138, migration `app_member_card`)** : onglets « Scanner le code » (caméra dans l'application, `@zxing/browser` déjà installé) et « Ma carte » (QR personnel) ; « Mes derniers cultes ». Le code lu n'est suivi que vers l'entrée d'une église de cette application (`adresseEntreeScannee`, `packages/core`) ; « Ce code a expiré » seulement si un code a vraiment été scanné. « Ma carte » : une carte de l'application à côté de la carte imprimée (`member_cards.kind`), chacune remplace seulement la sienne ; `my_app_member_card` (sa propre appartenance, session active) ; le jeton ne quitte le serveur que dans l'image du QR. pgTAP `app_member_card.test.sql` (16).
- **E2 · Connexion directe après l'inscription (fait, #138, décisions 28 et 29 confirmées)** : une adresse **nouvelle** arrive tout de suite dans son espace (session ouverte par le serveur, marque `app_metadata.adresse_a_confirmer`) ; un bandeau de l'accueil propose de confirmer l'adresse par un code ; pas d'annonces par courriel avant la confirmation. Une adresse **déjà connue** reçoit un code, comme avant. Téléphone seulement : une fiche sans compte, pour le pilote.
- **E3 · Le code seulement pour rouvrir l'administration (fait, #139, décision 30 confirmée)** : sur un appareil déjà connecté, le code de l'application d'authentification seulement ; après 30 minutes sans activité, l'administration se verrouille (l'espace fidèle reste ouvert) ; le code est redemandé au plus tard toutes les 12 heures. Aucune migration.
- **Limite connue (iPhone)** : l'application installée sur l'écran d'accueil a une mémoire séparée de Safari ; il faut s'y connecter une fois. Une vraie application (Expo, 2027) n'aura pas cette étape.
- **F2 · Tirer pour actualiser (en local)** : en haut d'un écran de l'espace fidèle, tirer vers le bas fait descendre la page avec une résistance élastique ; une roue aux couleurs de l'église apparaît, et relâcher recharge les données de l'écran depuis le serveur (`router.refresh`, sans recharger la page). La barre d'onglets ne bouge pas ; un geste de côté ou vers le haut n'est pas un « tirer » ; avec « réduire les animations », la page ne bouge pas mais l'actualisation marche. Composant `TirerPourActualiser` dans `packages/ui`, sans dépendance. Au passage : l'aperçu de la caméra du pointage est amené à l'écran dès qu'il s'allume (une vidéo hors de l'écran n'était pas lue : test du pointage, CI de #139).

### Hors plan · Jusqu'au pilote : la liste de travail (décidée par Melki le 30 novembre 2026)

Audit du 30 novembre : chaque écran de l'administration comparé à ses actions serveur et aux fonctions de la base. Ordre validé par Melki : **tout est fait avant le gel du 13 décembre, mode formation compris**, puis la stabilisation jusqu'au pilote. Chaque étape est cochée dès qu’elle est faite (tests verts, demande de fusion ouverte) ; le numéro de la demande est noté.

**Préproduction** : décision de Melki (1er décembre 2026), les migrations ne sont lancées en préproduction qu'**une fois toute la liste « avant le gel » finie**. Au 5 décembre 2026, la base de préproduction a toutes les migrations jusqu'à `phone_accounts` (#154) ; il reste `printed_church_code` (#155), puis la branche `preprod` à mettre à jour.

Le circuit, pour chaque lot (1er décembre 2026) : une demande de fusion, la CI verte, **fusion par Melki** sur `main`. La branche `preprod` n'est mise à jour qu'**après** les migrations (d'abord la base, ensuite le code : le code de `main` appelle des fonctions que la préproduction n'a pas encore). Confirmé par Melki le 3 décembre 2026 : il lance les migrations une fois la liste « avant le gel » finie (finition visuelle et documents), puis passe Supabase et Vercel en Pro et teste tout.

Migrations de la préproduction :

- [x] `20261206090000_admin_edit_person_household` (H1, #141)
- [x] `20261207090000_admin_corrections` (H2, #142)
- [x] `20261208090000_admin_notifications` (G1, #143)
- [x] `20261209090000_my_account` (G2 et E4, #144)
- [x] `20261210090000_visited_church` (E5, #145)
- [x] `20261211090000_training_church` (mode formation, #146)
- [x] `20261212090000_church_onboarding` (démarrage guidé V07-11, #148)
- [x] `20261213090000_planche_socle` (lot V0, #151)
- [x] `20261214090000_phone_accounts` (V1c, #154)
- [ ] `20261215090000_printed_church_code` (V1e, #155) : **la seule qui reste**

Vérifié le 5 décembre 2026 (liste des migrations de la préproduction, en lecture) : toutes les migrations jusqu'à `phone_accounts` y sont appliquées.

#### Avant le gel du 13 décembre : les fonctionnalités

- [x] **H1 · Fiches et foyers modifiables par l'administration (#141, migration `admin_edit_person_household`)** : « Modifier la fiche » (prénom, nom, téléphone, courriel ; le sexe et la date de naissance pour le pasteur et le super admin seulement, la fiche de l'accueil se limitant au nom et au contact, décision du lot 9) ; le courriel d'une personne qui a un **compte** ne se change pas (il sert à sa connexion : elle seule le change) ; un courriel déjà pris dans la communauté est refusé. Foyer : le créer (un adulte responsable), y ajouter un enfant de l'église avec l'accord du parent constaté, en retirer un enfant, le dissoudre (archivé). L'accueil corrige aussi depuis sa propre fiche. Tout est journalisé (`audit_log`) ; la base décide (rôle, session active, aal2, église active, fiche archivée ou anonymisée refusée).
- [x] **H2 · Les autres modifications manquantes (#142, migration `admin_corrections`)** :
  - [x] annonces : « Corriger » (titre, texte ; « Corrigée » affiché) et « Retirer » (confirmation) une annonce envoyée, par son auteur ; un courriel parti ne se rappelle pas ;
  - [x] groupes : page « Groupes archivés » (restaurer ; les anciens membres ne reviennent pas), « Retirer d'un département » sur la fiche ;
  - [x] dons : « Corriger » dans le registre (catégorie, mode, montant, date ; `correct_donation` passe par `update_donation`) ;
  - [x] cultes : page « Cultes archivés » (restaurer un culte avec sa série, ou un type) ;
  - [x] visites pastorales : « Ajouter une précision » (table `pastoral_visit_addenda`, sans droit direct, audit masqué ; la visite ne se réécrit pas).
- [x] **G1 · La cloche et les notifications de l'administration (#143, migration `admin_notifications`)** :
  - [x] la cloche ouvre un panneau sans quitter la page : onglets « Activité » (alertes d'absence, demandes d'adhésion à un département, inscriptions à valider, propositions de rôle) et « À faire » (comptes de la semaine) ;
  - [x] chaque ligne : icône, phrase courte, « il y a 2 h », point si non lue ; un clic la marque lue et mène à l'écran où elle se décide ; Échap ou un clic ailleurs ferme le panneau ;
  - [x] « Tout marquer comme lu », « Tout voir » vers `/admin/notifications` (filtres par sorte) ;
  - [x] le point signale du non lu ou une action à faire ; la cloche s'affiche pour les rôles qui reçoivent des notifications (pasteur, super admin, accueil, responsables de tribu et de département) ;
  - [x] chacun ne voit que ce que son rôle permet (chaque source garde ses règles, dans la base) ; jamais de courriel ni de contenu sensible.
- [x] **G2 et E4 · « Mon compte » (#144, migration `my_account`)**, dans l'administration et dans l'espace fidèle :
  - [x] le rond aux initiales ouvre un menu : nom, courriel, rôles dans l'église active ; Mon compte ; Appareils connectés ; Aller à mon espace fidèle ; **Verrouiller l'administration** (le verrou d'E3, à la demande) ; Se déconnecter (les entrées du menu de gauche restent aussi) ;
  - [x] **Profil** : prénom, nom, téléphone (le sexe et la date de naissance restent ceux de la fiche) ; langue : français au pilote ;
  - [x] **Sécurité (administration)** : changer le mot de passe et créer de nouveaux codes de secours, chacun après le code de l'application (5 essais au plus) ; connexions récentes ;
  - [x] **Sécurité (fidèle)** : mot de passe **facultatif**, créé ou changé après un code reçu par courriel ; connexion par mot de passe à côté du code (même réponse pour un courriel inconnu ou un mot de passe faux, 5 essais au plus) ;
  - [x] **Appareils** : la page existante (V02-16) pour l'administration ; dans « Moi » › Réglages pour le fidèle (déconnecter un autre appareil, `revoke_my_device`) ;
  - [x] **Mes accès et mes données** : mes rôles, le journal de mes consultations sensibles (90 jours, un nombre par jour, `my_sensitive_reads`), télécharger mes données ;
  - [x] **Décidé par Melki le 3 décembre 2026 : après le pilote (V12-24, 1.2.0)** (non faits, raisons dans la demande de fusion #144) : changer son courriel de connexion (il faut d'abord envoyer nous-mêmes le courriel de confirmation aux deux adresses) ; préférences de notifications de l'administration et résumé quotidien (aucune notification de l'administration ne part encore par courriel) ; ville approximative des connexions (un service de localisation par adresse IP, nouvelle dépendance) ; page d'ouverture et densité des tableaux.
- [x] **E5 · L'église visitée (#145, migration `visited_church`)** : après un passage comme visiteur dans une autre église de la communauté, l'écran Présence affiche « Bienvenue à {église} », sa ville et ses trois prochains programmes ouverts à toute l'église. La base exige une présence dans cette église depuis moins de 24 heures ; jamais un programme réservé à un groupe, ni ses membres.
- [x] **Formation** : trois lots **l'un après l'autre**, chacun avec sa demande de fusion (décision de Melki, 1er décembre 2026) :
  - [x] **mode formation (V07-12, #146, migration `training_church`)** : une église `is_training` aux données fictives (vingt fiches inventées sans courriel ni téléphone, deux tribus, un département, le culte du dimanche sur huit semaines avec présences, des dons). Planche v1.6 : bandeau doré permanent « Mode formation : données fictives. Rien de ce que vous faites ici ne touche l'église réelle. » avec « Quitter le mode formation », option « Mode formation (données fictives) » du sélecteur, étiquette « ÉGLISE RÉELLE » ou « FORMATION », annonce au changement d'espace. **Écarts voulus** : le sélecteur garde son bouton « Changer » (WCAG 3.2.2) ; pas de choix de l'espace à la connexion (refusé, cahier 4.15). **Accès, option A** : le super admin d'une église réelle l'ouvre dans Paramètres (une seule par communauté, `open_training_church`), puis ajoute son équipe dans « Équipe de formation » : **choix b**, tout membre d'une église réelle qui a un compte, même sans rôle (`add_training_member`, rôles de toute l'église ; ceux de tribu ou de département par l'écran des rôles). Ces rôles ne valent que dans la formation. **La base bloque** : invitations, QR d'entrée, courriels d'annonce, notifications poussées, avis de changement de rôle et d'accès sensible ; jamais l'église d'un fidèle (`my_home_church`) ni l'église active d'office (`admin_context`). Un compte, une invitation : l'administrateur ne connaît jamais un mot de passe (décision du 1er décembre).
  - [x] **visite guidée des boutons (#147, sans migration)**, à la première ouverture : espace fidèle (présence, Mon église, Agenda, Moi, cloche) et administration (menu, Fidèles, Pointage, Suivi, Messages, église active, cloche, compte) ; une étape dont le bouton n'est pas affiché est sautée. Mémoire par compte (`user_metadata`) et sur l'appareil ; « Revoir la visite guidée » dans Moi › Réglages et dans le menu du compte ;
  - [x] **démarrage guidé (V07-11, #148, migration `church_onboarding`)** : `/admin/demarrage` pour le super admin, huit étapes qui se cochent seules à partir des données (planche v1.6). Écarts voulus : « QR de l'entrée essayé » au lieu de « Affiche QR imprimée » (le QR change toutes les 30 s) ; « Inviter un responsable » tant que personne n'est invité.
- [x] **Les 4 points reportés de « Mon compte »** : après le pilote, tâche V12-24 de la 1.2.0 (décision de Melki, 3 décembre 2026).
- [x] **V07-13 · écran « Abonnement et facturation »** : reporté en 1.4.0, où il devient V14-11, branché sur la facturation de la console et Stripe (les montants n'existent pas encore en base ; décision de Melki, 3 décembre 2026).
- [x] **Lot V · fidélité à la planche à 100 %** (décision 31 de Melki, 3 décembre 2026 : couleurs de la planche, la charte attend ; mesure au pixel). Les écrans **construits** au pilote ; les autres (badges, Vertumètre, console…) restent pour 2027 :
  - [x] **V1 · espace fidèle, première passe (#150, sans migration)** : accueil, présence, Mon église, agenda, Moi, à l'œil ;
  - [x] **V0 · socle commun (#151, migration `planche_socle`)** : couleurs et polices de la planche dans le thème (rôles `surface-page`, `line`, `card-line` ; Source Serif 4), cartes sans bordure (`border-card-line`), communauté de démonstration avec les données de la planche (`planche.localhost`, `supabase/seeds/planche-fidele.sql`), outil `pnpm compare:planche`, planche corrigée (filtres 44 px, boutons de démonstration, « J'aime », « Synchroniser », partage de la carte, Vertumètre ; nombres de membres comptés), icône des départements et lien WhatsApp de la tribu (`tribe_links`) ;
  - [x] **V1b · espace fidèle et accès, au pixel (#152, une migration)** : accueil, présence, Mon église, agenda, Moi, réglages, série, direct, entrée par QR, connexion de l'administration, mesurés par `pnpm compare:planche` (de 69 % à 95 % ; le reste : contenu daté de la planche, verset du jour, éléments prévus après le pilote). Heures et dates selon la région du téléphone (décision 32). Non mesurés : « Accès sur invitation » (la planche montre un **code** d'invitation, l'application un **lien** : à décider) et « Activer mon compte » (il faut un jeton d'invitation) ;
  - [x] **V2 · administration et équipes, au pixel (#153, sans migration)** : tableau de bord, fidèles, fiche d'un fidèle, suivi pastoral, tribus et départements, cultes, dons (vus par le trésorier), messages et annonces, exports, paramètres, statuts, accès et modules, démarrage, borne de pointage (tablette), lancer le direct (téléphone), mesurés par `pnpm compare:planche` (de 83-97 % à 89-97 %) ; données `supabase/seeds/planche-admin.sql` (administrateur et trésorier de démonstration) ; la planche suit la structure de l'application et perd ce qui n'est pas construit ; 0 texte sous 4,5 : 1 dans la planche. **« Présences » (registre de l'administration) retiré de la planche : pas construit au pilote, prévu en 2027.**
  - [x] **V1c · sensation native et en-tête de l'accueil (#154, une migration)** : barre du téléphone au fond de la page, « Prochain programme » et son délai sur une ligne comme la planche (le signet du programme est retiré), rebond du téléphone, actualisation sans roue, plus de fondu entre les écrans (décision 33) ; le bandeau « Confirmez votre adresse » quitte l'accueil pour Moi > Réglages (décision 34) ; inscription avec un courriel ou un téléphone, mot de passe facultatif pour se connecter avec l'un ou l'autre, code de confirmation envoyé tout seul (décision 35, migration `phone_accounts`). **Fusionné (#154), migration appliquée en préproduction le 4 décembre 2026.**
  - [x] **V1d · pages de connexion complètes (#155, sans migration)** : le texte suit le mode (code ou mot de passe), « Mot de passe oublié ? » (fidèle : code par courriel ou accueil ; administration : code par courriel puis code de l'application), « Pas encore inscrit ? », bouton « Afficher le mot de passe », pied de page « Confidentialité · Conditions d'utilisation · Propulsé par Kaïro » et pages légales **provisoires** (`/confidentialite`, `/conditions`, texte à remplacer par celui de l'église : V08-11). Aucun débordement de 320 px à l'ordinateur.
  - [x] **V1e · QR imprimé de l'église (décision 36)** : un code fixe à imprimer, créé ou régénéré par le pasteur (QR de l'entrée > « Code à imprimer ») ; page publique `/q/<code>` (nom, logo, ville, cultes ouverts à toute l'église en cours ou à venir) ; inscription **en demande** validée par l'accueil (Administration > Demandes d'inscription) ; sans courriel, la fiche est reprise au prochain scan du QR tournant avec le même numéro ; jamais de présence. Fusionné (#155) ; migration `20261215090000_printed_church_code` à appliquer en préproduction.
  - Décidé par Melki le 3 décembre 2026 : les heures et les dates suivent le téléphone de chaque personne (décision 32) ; les couleurs de la planche ; la police des versets de la planche (Source Serif 4). À voir avec le pasteur : les couleurs de l'église réelle (planche ou charte).
- [x] **Documents** :
  - [x] ce fichier (« Où on en est ») et l'« État du projet » de `ROADMAP.md` à jour (3 décembre 2026 ; à refaire à la revue du gel) ;
  - [x] clôtures formelles 0.2.0 à 0.7.0 : `CHANGELOG.md` préparé (5 décembre 2026) ; **étiquettes posées par Melki** (commandes dans la demande de fusion).

#### Entre le gel et le pilote : la stabilisation, dans cet ordre

- [ ] **Migrations en préproduction** (Melki), puis préproduction à jour et vérifiée, test sur iPhone et mesure des temps de réponse de l'administration (journaux Supabase, objectif < 500 ms à chaud).
- [ ] **Lot R · Retours des tests du 6 décembre 2026** (décidé par Melki le 7 décembre ; une branche, une demande de fusion, une tâche à la fois, chacune confirmée par Melki avant la suivante) :
  - [x] **R1 · Script d'ouverture d'une église** (`pnpm admin:ouvrir-eglise`, prévu sous le nom `admin:invite-first` en 0.2.0 et jamais écrit) : invite le premier super admin (`create_first_invitation`) et nomme le premier pasteur principal (`designate_first_principal_pastor`), clé secrète en ligne de commande seulement, journalisé, tests. **Bloquant pour la production** (lot 36) : sans lui, du SQL à la main sur la base réelle.
  - [x] **R2 · Proposer un rôle sans pasteur principal** : un message clair (« Cette église n'a pas encore de pasteur principal ») au lieu de « Proposition envoyée », qui attendrait pour toujours (décision 21). Écran des rôles : un avis, et la section « Proposer » cachée ; écran des invitations : le même avis ; serveur : `proposerRole` et la nomination d'un responsable de tribu refusent (`sansPrincipal`) sans rien écrire.
  - [x] **R3 · Barre d'onglets du bas stable dans Safari** : vu au test du 6 décembre sur iPhone (Safari, sans installation) : le rebond d'iOS (rétabli au lot V1c) déplace la barre et le doigt tombe sur un onglet en défilant. Corrigé comme une application native (choix de Melki : garder le rebond) : seul le cadre des écrans défile et rebondit (`(fidele)/defilement.tsx`), la page ne rebondit plus, la barre reste à côté ; le cadre retrouve sa position au retour ; « tirer pour actualiser » lit le haut du cadre. À vérifier sur un vrai iPhone (WebKit n'est pas dans le conteneur de travail).
  - [x] **R4 · Fil d'Ariane de l'administration** (« Tableau de bord › Fidèles › Marie Tremblay ») et flèche retour au téléphone (« ‹ Fidèles »). Fait : un seul composant dans la mise en page de l'administration (`fil-ariane.tsx`, logique dans `lib/admin/fil-ariane.ts`) ; les trois liens « Retour » écrits à la main (fiche, cultes archivés, groupes archivés) sont remplacés. Une fiche n'a pas d'étape à son nom : le fil s'arrête à « Fidèles », le nom est le titre de la page.
  - [x] **R5 · Menu de l'administration au téléphone** : un bouton « Menu » qui ouvre un panneau, au lieu de la colonne d'icônes permanente (audit du 7 décembre : 45 écrans sans débordement à 390 px, mais nom de l'église coupé et colonne d'icônes qui prend 50 px). Fait le 10 décembre : sous 768 px, bouton « Menu » dans la barre du haut, le même menu en panneau (page dessous inerte, Échap, voile ou « Fermer le menu », focus rendu au bouton), nom de l'église sur deux lignes au besoin ; tablette et ordinateur inchangés (`packages/ui/src/components/rail-mobile.tsx`, `e2e/admin/menu-telephone.spec.ts`).
  - [x] **R6 · Scanner de l'espace fidèle** : garder seulement le chemin `/c/<église>?t=<jeton>[&service=<culte>]` et l'ouvrir sur l'adresse de l'application, quelle que soit l'adresse lue (préproduction à plusieurs adresses, futur changement de domaine) ; le jeton reste vérifié par le serveur, signé pour la communauté. Fait le 10 décembre (`adresseEntreeScannee`, `packages/core/src/qr.ts`).
  - [x] **R7 · Sécurité avant la production** : en-tête `Content-Security-Policy` ; versions corrigées des dépendances indirectes (11 alertes au 7 décembre : outils de build et une faille propre à Windows) ; protection contre les mots de passe fuités et fonction `rls_auto_enable` (préproduction, hors migrations) notées dans `PRODUCTION.md`. Fait le 10 décembre : politique dans `apps/web/lib/csp.ts` (tout refus du navigateur fait échouer les tests de parcours) ; 12 alertes de `pnpm audit` corrigées par des `overrides` (`pnpm-workspace.yaml`), ExcelJS chargé hors de Turbopack ; notes et vérifications dans `PRODUCTION.md`.
  - [x] **R8 · Remplacement d'urgence du pasteur principal ou du super admin** (décision 37, accordée par Melki le 7 décembre, mesures du « bris de glace » validées le 11 décembre) : quand la personne n'est plus joignable (départ, décès, compte perdu), l'équipe Kaïro la remplace par des fonctions réservées à la clé secrète : au moins deux contacts de confiance de l'église, confirmation par un autre canal que le courriel, délai de 72 heures, deux opérateurs, motif obligatoire, journal, avis par courriel à chaque étape, accès particuliers de l'ancien titulaire listés pour être revus. Fait le 11 décembre : migration `20261217090000_emergency_replacement` (à appliquer en préproduction), tests `emergency_replacement.test.sql`, actions du script `pnpm admin:ouvrir-eglise` (`scripts/lib/remplacement-urgence.mjs`), procédure dans `guides/INCIDENT.md`. **À faire par Melki avant le pilote** : obtenir de l'église, par écrit, ses deux contacts de confiance et les enregistrer en production.
- [ ] **Lot 35 · Revues** : sécurité (V08-09), accessibilité et téléphone d'entrée de gamme (V08-10), politique de confidentialité (V08-11), procédure d'incident (V08-12). **V08-11, texte proposé (29 déc. 2026)** : politique de confidentialité (14 sections) et conditions d'utilisation (14 sections) rédigées d'après la Loi 25 et les lois fédérales, marquées « Version proposée, en attente d'adoption par l'Église » ; consentement v2 (le v1 disait « restent au Canada » malgré Resend et Sentry en Europe ; migration `consent_version_v2`, la base accepte v1 et v2) ; lien vers la politique sur l'écran du consentement et dans Moi › Réglages ; les textes légaux ne partent plus vers le navigateur. **Reste** : adoption par l'église, coordonnées du responsable de la protection des renseignements, relecture par un juriste (V10-01). À examiner dans la revue de sécurité (reporté du mode formation, 1er décembre) : rôles de formation qui expirent d'eux-mêmes après 30 jours ; page « Qui a accès à quoi » (église réelle et formation) relue chaque trimestre ; les 4 failles signalées par Dependabot sur `main`. ~~À examiner dans la revue d'accessibilité (constaté le 5 décembre 2026) : sur « Demandes d'inscription » et « Demandes d'adhésion », la ligne décidée disparaît au rafraîchissement avec son « C'est fait. »~~ : réglé par le bandeau de confirmation (lot U).
- [ ] **Lot U · Confirmations et retours à l'écran** (demandé par Melki le 12 décembre 2026, « comme dans Moodle ») :
  - [x] **Bandeau de confirmation** en haut de l'écran, dans toute l'application (`packages/ui/src/components/annonces.tsx`, posé dans `app/layout.tsx`) : vert quand c'est fait (s'efface après 6 s, sauf sous le pointeur ou le focus), rouge quand ça n'a pas marché (reste jusqu'à « Fermer » ; l'échec reste aussi écrit sous le bouton, en `role="alert"`). Il survit au rechargement des données : la confirmation d'une demande acceptée ne disparaît plus avec sa ligne (point d'accessibilité du lot 35 réglé). Branché dans `FormulaireAdmin` (admin et fidèle), `FormulaireRole`, invitations, envoi d'un message, pointage d'un foyer et correction d'une présence.
  - [x] **Messages distincts** : « Demande acceptée : Marie rejoint Chorale. » / « Demande refusée : … », « Inscription validée : la fiche de … est créée. » / « Demande de … refusée. » au lieu de « C'est fait. » pour les deux.
  - [x] **Confirmation avant Refuser et Retirer** (`packages/ui/src/components/bouton-envoi.tsx`) : un premier clic montre « Confirmer le refus » ou « Confirmer le retrait » et « Annuler » (Échap revient en arrière) ; demandes, inscriptions, rôles, direct, dons, registre, foyer. `tests/actions-destructives.test.ts` refuse un nouveau bouton Refuser ou Retirer sans confirmation.
  - [x] **Retour au clic dans le menu de l'administration** : l'icône pulse pendant que l'écran suivant se prépare (`useLinkStatus`, comme la barre d'onglets du lot F). `loading.tsx` reste écarté (lot F, décision 19).
  - [x] **Écran d'erreur par espace** (`app/(fidele)/error.tsx`, `app/admin/(espace)/error.tsx`) : une erreur dans un écran garde la barre d'onglets ou le menu, avec « Réessayer » ; avant, `global-error.tsx` remplaçait toute l'application.
  - [ ] Plus tard (sans urgence) : les boutons écrits à la main (filtres du tableau de bord, du suivi, des dons ; suppression du compte) prennent `buttonVariants` (coins et contour de focus du thème) ; changera les captures de 3 écrans.
- [ ] **Revue du gel (V07-14)**, à deux, le 13 décembre au soir : chaque tâche non terminée est finie ou reportée ; en cas de report, écrire au pasteur.
- [x] **Tests instables restants**, corrigés à la cause (jamais désactivés, 5 décembre 2026) : le focus de « Aller au contenu » (`admin/gabarit.spec.ts`), le focus sur « Votre foyer » à l'inscription (`inscription.spec.ts`), le deuxième scan caméra du pointage (`admin/pointage`).
- [ ] **Lot — · Corrections (V08-03)** : les retours de la bêta, au fil de l'eau, en petits lots.
- [ ] **Lot 34 · Production** (Melki ; un agent prépare les scripts et la marche à suivre) : Supabase Pro et Vercel Pro, domaine, courriels (SPF, DKIM, DMARC), migrations par la CI avec approbation, sauvegardes et test de restauration, **protection de la branche `main`** (décision 23). **Préparé le 5 décembre 2026** : marche à suivre [`guides/PRODUCTION.md`](guides/PRODUCTION.md) et job `.github/workflows/migrate-production.yml` (à la main, confirmation tapée, environnement GitHub « production »). Il reste à Melki de cliquer.
- [ ] **Lot 36 · Mise en place de l'église** (Melki, en production) : configurer l'église, importer les membres, premier super admin.
  - [x] Créer une communauté et sa première église en production : `pnpm admin:ouvrir-eglise creer-communaute` (fonction `create_community_with_first_church`, clé secrète seulement, tout ou rien, journalisée) et `changer-logo` (`set_community_logo`). Domaine `vasesdhonneur.othran.com` et courriels Resend en Irlande (décisions 38 et 39). Marche à suivre : `guides/PRODUCTION.md`, étape 10. Une deuxième église dans la même communauté attend la console (V11-17) et le niveau « Toutes les églises » (1.2.0).
- [ ] **Lot 37 · Formation et répétition** : formation de l'équipe, écran du QR à l'accueil et affiches, répétition générale, plan du jour J.
- [ ] **Lot 38 · Lancement** : lancement, surveillance, étiquette `v1.0.0`, bilan.

#### À faire par Melki, sans code

- [ ] Fixer la date de la démonstration avec le pasteur.
- [ ] Brancher un service de surveillance sur `/api/sante` toutes les 5 minutes (voir le lot P5 plus haut).
- [ ] Le test sur iPhone de la préproduction (suivi de la mesure des temps de réponse).
- [ ] Liens « Rejoindre le groupe WhatsApp » des tribus : saisis par l'église dans l'administration le dimanche 6 décembre 2026, au premier test et à la création de la première vraie église.

#### Après le pilote

- Photo de profil (V06-23), flux iCalendar (V06-16), carte en image (V06-24) : le reste du lot 27.
- Mode sombre (une version sombre des couleurs de chaque église).
- Anglais et espagnol.
- Recherche rapide ⌘K.

## Décisions en attente (avant les lots concernés)

- ~~**Lot D · versets** (27 novembre 2026) : les versets en Montserrat~~ : **remplacé** le 3 décembre 2026 par la décision 31, les versets en Source Serif 4 comme sur la planche.
- **Lot D · à reprendre avec l'église** : « Rejoindre le groupe WhatsApp » de la carte « Ma tribu » (hors cahier : un lien par tribu, saisi par le responsable, et son écran d'administration) ; « Compte et sécurité » dans les réglages du fidèle (courriel de connexion, mot de passe, double authentification, appareils connectés : aucune tâche de la 0.6.0 ne le couvre, sujet de sécurité) ; lignes « Rappels » et « Verset du jour » des notifications (nouveaux types de notification dans la base).
- **Lot D · décisions de l'audit** : noms au tableau de bord (planche contre V07-08) ; pointage en écran plein sur tablette ; espace fidèle sur ordinateur avant le pilote ou en 1.2.0 ; connexion par lien à l'administration ; administration au téléphone.
- **Modules** par communauté ou par église (V03-13, avant le lot 14).
- **Report des tâches S** : lots 27 (sauf V06-28) et 32 (sauf V07-12) proposés au report.
- **Clôture de la 0.2.0** (étiquette `v0.2.0`, `CHANGELOG.md`) : Melki pose l'étiquette.
- **Décision de Melki pour le lot 9** : fiche accueil limitée au nom et au contact ; pour le pointage, noms des membres du foyer uniquement, sans dates de naissance. Appliquée par le lot 9 (#97).
