# Lots de travail jusqu'au pilote

L'ordre de travail de toutes les tâches restantes jusqu'au pilote (1.0.0, 31 décembre 2026), regroupées en **lots** (règles : [`guides/WORKFLOW-GIT.md`](guides/WORKFLOW-GIT.md), « Travailler par lots »). La fiche de chaque version reste la source de vérité pour le détail, les critères d'acceptation et la colonne « État » ; ce fichier dit **dans quel ordre** et **avec quoi** chaque tâche part.

*Mis à jour le 20 novembre 2026, après la fusion du lot 6a (#90).*

## Les règles d'un lot, en bref

- Un thème cohérent, **une seule version**, environ **8 h estimées au plus**, **trois migrations au plus**.
- **Sujet sensible** (🔒 : RLS d'une nouvelle donnée personnelle, enfants, notes pastorales, dons nominatifs, consentements, suppression Loi 25) : seul ou en petit lot.
- Une branche `feat/lot-<n>-<thème>`, **un commit par tâche** (`Refs: Vxx-yy`), une demande de fusion, CI verte (règle 21).
- Colonne « État » de la fiche : « En cours » → « En relecture (#N) » → « Fait (#N) ».
- Après la fusion : lancer le workflow « Migrations vers la préproduction », puis vérifier son journal.

## Où on en est

| | Tâches | Estimation |
| --- | --- | --- |
| Faites (0.0.0 à 0.3.0) | 64 | |
| **Restantes jusqu'au pilote** | **102** (88 E, 14 S ou P) | **≈ 245 h** |
| Lots restants | **33** (dont 3 lots facultatifs S) | |

Avec 2 développeurs et le gel du **13 décembre** (fin de la 0.7.0), il faut terminer les lots 6b à 32 en un peu plus de trois semaines : **trancher le report des tâches S** (lots 11, 27 et 32) rend le calendrier tenable.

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

Avant le 19 novembre (passage aux lots), chaque tâche avait sa demande de fusion (#29 à #83).

## Lots restants

Légende : **E** essentielle · **S** souhaitable · **P** préparatoire · 🔒 sujet sensible · *(facultatif)* : lot de tâches S, à faire seulement si le calendrier le permet.

### 0.3.0 · Inscription, fiches et groupes (fin)

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| **6b** | Invitation et fiche par l'accueil | V03-06 lien d'invitation personnel (E) · V03-07 fiche sans courriel ni téléphone + carte QR imprimable (E) · V03-15 proposition d'ajout à l'écran d'accueil (S) | 6 h | Carte QR : jeton opaque `member_card_token`, jamais l'identifiant ni le nom. Puis **clôture de la 0.3.0** (`/cloture`) |

### 0.4.0 · Présences

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 7 🔒 | Cultes et présences (base) | V04-01 cultes, répétition (E) · V04-02 `attendances` (E) · V04-14 présence automatique à la fin de l'inscription (E) | 8 h | Nouvelle donnée personnelle (présences) : RLS + tests d'isolation |
| 8 | QR du culte et scan | V04-03 écran du QR du culte (E) · V04-04 scan par le fidèle (E) · V04-05 cas particuliers (E) | 8 h | Réutilise le jeton tournant de V03-01 |
| 9 | Pointage par l'accueil | V04-06 le parent coche ses enfants (E) · V04-07 scan de la carte QR (E) · V04-08 pointage manuel, foyer en un geste (E) | 8 h | S'appuie sur les foyers (6a) et la carte (6b) |
| 10 | Suivi en direct | V04-10 présence dans une autre église (E) · V04-11 compteur en direct (E) · V04-12 correction journalisée (E) · V04-13 test de charge (S) | 7 h | |
| 11 *(facultatif)* | Hors ligne | V04-09 pointage manuel hors ligne (S) | 5 h | Report proposé en 2027 |

### 0.5.0 · Suivi pastoral et statuts

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 12 🔒 | Notes pastorales | V05-03 notes confidentielles, lecture journalisée (E) · V05-04 journal des visites et appels (E) | 7 h | Règle 6 : politiques plus strictes |
| 13 🔒 | Accès particuliers | V05-16 délégations, `has_sensitive_access` (E) · V05-17 écran « Accès particuliers » (E) | 8 h | |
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
| 25 | Carte et série | V06-20 carte de membre (E) · V06-21 série de présences (E) · V06-27 tables des badges (P) | 7 h | Jamais de classement ni de badge lié aux dons (règle 16) |
| 26 🔒 | « Moi » | V06-22 parcours du mois (E) · V06-25 fiche modifiable, enregistrés (E) · V06-26 réglages, téléchargement des données, **suppression du compte** (E) | 8 h | Loi 25 |
| 27 *(facultatif)* | Confort | V06-16 flux iCalendar (S) · V06-23 photo de profil (S) · V06-24 carte en image (S) · V06-28 « Donner mon avis » (S) | 9 h | Report proposé, **sauf V06-28** si la bêta l'utilise (V08-02) |

### 0.7.0 · Dons et pilotage · gel des fonctionnalités le 13 décembre

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 28 🔒 | Dons (base) | V07-01 catégories et modes (E) · V07-02 `donations` en cents (E) · V07-03 RLS des dons (E) · V07-15 tables vides 2027 (P) | 7 h | Dons nominatifs verrouillés (règle 6) |
| 29 🔒 | Saisie et exports | V07-04 saisie des quêtes et dons nominatifs (E) · V07-09 exports Excel journalisés (E) | 7 h | |
| 30 | Tableau de bord | V07-08 vues SQL agrégées (E) · V07-05 indicateurs clés (E) · V07-07 filtres (E) | 8 h | Vues sans données personnelles |
| 31 | Graphiques et « À faire » | V07-06 graphiques (E) · V07-10 « À faire cette semaine » (E) | 8 h | |
| 32 *(facultatif)* | Démarrage et formation | V07-11 démarrage guidé (S) · V07-12 mode formation (S) · V07-13 écran « Abonnement » (S) | 8 h | V07-12 sert à la formation (V10-05) : à garder si possible |
| — | Revue du gel | V07-14 (E, réunion, A et B) | 1 h | Pas de code |

### 0.8.0 · Bêta

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 33 | Préparer la bêta | V08-01 comptes et guide (E) · V08-02 collecte des retours (E) · V08-13 script d'import, fichier fictif (E) | 6 h | |
| 34 | Production | V08-04 Supabase Pro et Vercel Pro (E) · V08-05 domaine (E) · V08-06 courriels, SPF/DKIM/DMARC (E) · V08-07 migrations par la CI avec approbation (E) · V08-08 sauvegardes et test de restauration (E) | 8 h | **Les tableaux de bord sont faits par Melki** ; un agent prépare les scripts et la marche à suivre |
| 35 | Revues | V08-09 revue de sécurité (E) · V08-10 accessibilité, téléphone d'entrée de gamme (E) · V08-11 politique de confidentialité (E) · V08-12 procédure d'incident (E) | 7 h | |
| — | Corrections | V08-03 problèmes bloquants et importants (E, A et B) | 10 h | Au fil des retours, en petits lots de corrections |

### 1.0.0 · Pilote

| Lot | Thème | Tâches | Est. | Notes |
| --- | --- | --- | --- | --- |
| 36 | Mise en place de l'église | V10-01 prérequis (E) · V10-02 configurer l'église réelle (E) · V10-03 import des membres (E) · V10-04 premier super admin (E) | 6 h | En production : par Melki, jamais par un agent |
| 37 | Formation et répétition | V10-05 formation (E) · V10-06 écran du QR à l'accueil, affiches (E) · V10-07 répétition générale (E) · V10-08 plan du jour J (E) · V10-09 « Quoi de neuf » (S) | 8 h | |
| 38 | Lancement | V10-10 lancement (E) · V10-11 surveillance (E) · V10-12 étiquette `v1.0.0`, bilan (E) | 6 h | |

## Décisions en attente (avant les lots concernés)

- **Modules** par communauté ou par église (V03-13, avant le lot 14).
- **Report des tâches S** : lots 11, 27 (sauf V06-28) et 32 (sauf V07-12) proposés au report.
- **Clôture de la 0.2.0** (étiquette `v0.2.0`, `CHANGELOG.md`) : Melki pose l'étiquette.
- **Ce que l'accueil voit d'une fiche** : aujourd'hui toutes les colonnes (date de naissance et foyer compris), la matrice dit « nom et contact » ; à trancher avant le lot 9 (pointage).
