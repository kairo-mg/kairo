# Lots de travail jusqu'au pilote

L'ordre de travail de toutes les tâches restantes jusqu'au pilote (1.0.0, 31 décembre 2026), regroupées en **lots** (règles : [`guides/WORKFLOW-GIT.md`](guides/WORKFLOW-GIT.md), « Travailler par lots »). La fiche de chaque version reste la source de vérité pour le détail, les critères d'acceptation et la colonne « État » ; ce fichier dit **dans quel ordre** et **avec quoi** chaque tâche part.

*Mis à jour le 25 novembre 2026. Lots 9 à 11 faits (#97 à #99), lot 12 fait (#100), lot 13 fait (#101), lot 14 fait (#102), lot 15 fait (#103), lot 16 fait (#104), lot 17 fait (#105), lot 18 fait (#106) : 0.5.0 complète ; stabilisation des tests faite (#107) ; lot 19 fait (#108), lot 20 fait (#109), lot 21 fait (#110), lot 22 fait (#111), lot 23 fait (#112), lot 24 fait (#113), lot 25 fait (#114), lot 26 fait (#115), lot 27 reporté pour l'instant, lot 28 fait (#116), lot 29 fait (#117) ; lot F (fluidité, hors plan) fait (#118), lot 30 fait (#119) ; lot M (mesure de fluidité, hors plan) fait (#120), lot 31 fait (#121), lot 32 (facultatif) reporté pour l'instant, lot 33 en relecture (#122).*

## Les règles d'un lot, en bref

- Un thème cohérent, **une seule version**, environ **8 h estimées au plus**, **trois migrations au plus**.
- **Sujet sensible** (🔒 : RLS d'une nouvelle donnée personnelle, enfants, notes pastorales, dons nominatifs, consentements, suppression Loi 25) : seul ou en petit lot.
- Une branche `feat/lot-<n>-<thème>`, **un commit par tâche** (`Refs: Vxx-yy`), une demande de fusion, CI verte (règle 21).
- Colonne « État » de la fiche : « En cours » → « En relecture (#N) » → « Fait (#N) ».
- Après la fusion : lancer le workflow « Migrations vers la préproduction », puis vérifier son journal.

## Où on en est

| | Tâches | Estimation |
| --- | --- | --- |
| Faites (0.0.0 à 0.5.0 en cours) | 85 | |
| **Restantes jusqu'au pilote** | **81** (70 E, 11 S ou P) | **≈ 188 h** |
| Lots restants | **25** (dont 2 lots facultatifs S) | |

Avec 2 développeurs et le gel du **13 décembre** (fin de la 0.7.0), il faut terminer les lots 14 à 32 en un peu plus de trois semaines : **trancher le report des tâches S** (lots 27 et 32) rend le calendrier tenable.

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
| 27 *(facultatif, repris plus tard)* | Confort | V06-16 flux iCalendar (S) · V06-23 photo de profil (S) · V06-24 carte en image (S) · V06-28 « Donner mon avis » (S) | 9 h | Report proposé, **sauf V06-28** si la bêta l'utilise (V08-02) |

### 0.7.0 · Dons et pilotage · gel des fonctionnalités le 13 décembre

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 28 🔒 (#116, fait) | Dons (base) | V07-01 catégories et modes (E) · V07-02 `donations` en cents (E) · V07-03 RLS des dons (E) · V07-15 tables vides 2027 (P) | 7 h | Dons nominatifs verrouillés (règle 6) |
| 29 🔒 (#117, fait) | Saisie et exports | V07-04 saisie des quêtes et dons nominatifs (E) · V07-09 exports Excel journalisés (E) | 7 h | |
| 30 (#119, fait) | Tableau de bord | V07-08 vues SQL agrégées (E) · V07-05 indicateurs clés (E) · V07-07 filtres (E) | 8 h | Vues sans données personnelles |
| 31 (#121, fait) | Graphiques et « À faire » | V07-06 graphiques (E) · V07-10 « À faire cette semaine » (E) | 8 h | |
| 32 *(facultatif)* | Démarrage et formation | V07-11 démarrage guidé (S) · V07-12 mode formation (S) · V07-13 écran « Abonnement » (S) | 8 h | V07-12 sert à la formation (V10-05) : à garder si possible |
| — | Revue du gel | V07-14 (E, réunion, A et B) | 1 h | Pas de code |

### 0.8.0 · Bêta

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 33 (#122, en relecture) | Préparer la bêta | V08-01 comptes et guide (E) · V08-02 collecte des retours (E) · V08-13 script d'import, fichier fictif (E) | 6 h | |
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

## Décisions en attente (avant les lots concernés)

- **Modules** par communauté ou par église (V03-13, avant le lot 14).
- **Report des tâches S** : lots 27 (sauf V06-28) et 32 (sauf V07-12) proposés au report.
- **Clôture de la 0.2.0** (étiquette `v0.2.0`, `CHANGELOG.md`) : Melki pose l'étiquette.
- **Décision de Melki pour le lot 9** : fiche accueil limitée au nom et au contact ; pour le pointage, noms des membres du foyer uniquement, sans dates de naissance. Appliquée par le lot 9 (#97).
