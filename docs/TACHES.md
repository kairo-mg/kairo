# Toutes les tâches détaillées

Sommaire, sur une seule page, de toutes les tâches qui ont une fiche détaillée : le **pilote** (0.0.0 à 1.0.0) et la **phase 2**, console Kaïro et administration complète (1.1.0 à 1.4.0). **La source de vérité reste la fiche de chaque version** (détail, critères d'acceptation, tests).

Pour la régénérer après une modification des fiches, demandez à Claude Code : *« Régénère docs/TACHES.md à partir des tableaux de tâches des fiches de docs/versions/. »*

Priorités : **E** essentielle · **S** souhaitable · **P** préparatoire. Qui : **A** Melki · **B** l'associé · **C** équipe console.

L'avancement se tient dans les fiches de version (colonne « État ») ; il est recopié ici pour les versions commencées (dernière mise à jour : 20 novembre 2026). **Le regroupement des tâches restantes en lots** (l'ordre de travail jusqu'au pilote) est dans [`LOTS.md`](LOTS.md). `/etat` donne l'avancement réel à partir de Git.

## Résumé · Phase 1 · Pilote

| Version | Dates | Tâches | Heures |
| --- | --- | --- | --- |
| [0.0.0 · Préparation](versions/v0.0.0-preparation.md) | Lundi 26 → mardi 27 octobre 2026 | 10 | 7 h |
| [0.1.0 · Socle technique](versions/v0.1.0-socle.md) | Mardi 27 octobre → dimanche 1er novembre 2026 | 22 | 51 h |
| [0.2.0 · Comptes et accès](versions/v0.2.0-comptes-acces.md) | Lundi 2 → dimanche 8 novembre 2026 | 16 | 52 h |
| [0.3.0 · Inscription, fiches et groupes](versions/v0.3.0-inscription-groupes.md) | Lundi 9 → dimanche 15 novembre 2026 | 15 | 44 h |
| [0.4.0 · Présences](versions/v0.4.0-presences.md) | Lundi 16 → dimanche 22 novembre 2026 | 14 | 36 h |
| [0.5.0 · Suivi pastoral et statuts](versions/v0.5.0-suivi-statuts.md) | Lundi 23 → dimanche 29 novembre 2026 | 17 | 46 h |
| [0.6.0 · Espace fidèle](versions/v0.6.0-espace-fidele.md) | Lundi 30 novembre → dimanche 6 décembre 2026 | 28 | 70 h |
| [0.7.0 · Dons et pilotage · gel des fonctionnalités](versions/v0.7.0-dons-pilotage.md) | Lundi 7 → dimanche 13 décembre 2026 | 15 | 38 h |
| [0.8.0 · Bêta](versions/v0.8.0-beta.md) | Lundi 14 → dimanche 20 décembre 2026 | 13 | 31 h |
| [1.0.0 · Pilote](versions/v1.0.0-pilote.md) | Lundi 21 → jeudi 31 décembre 2026 | 12 | 20 h |
| **Total** | | **162** | **≈ 395 h** |

143 essentielles, 16 souhaitables, 3 préparatoires.

## Résumé · Phase 2 · Console Kaïro et administration complète

| Version | Dates | Tâches | Heures |
| --- | --- | --- | --- |
| [1.1.0 · Console Kaïro, fondations](versions/v1.1.0-console-fondations.md) | **Avec une équipe console dédiée** : à partir du lundi 9 novembre 2026, en parallèle du pilote. **Sinon** : janvier → février 2027, après le lancement | 26 | 82 h |
| [1.2.0 · Administration de l'église, complète](versions/v1.2.0-administration-complete.md) | Lundi 11 janvier → dimanche 14 mars 2027 (après le bilan du pilote) | 23 | 96 h |
| [1.3.0 · Console Kaïro, exploitation](versions/v1.3.0-console-exploitation.md) | **Avec une équipe console dédiée** : décembre 2026 → janvier 2027 (préproduction seulement pendant le gel). **Sinon** : mars → avril 2027 | 20 | 78 h |
| [1.4.0 · Console Kaïro, facturation](versions/v1.4.0-console-facturation.md) | **Avec une équipe console dédiée** : février → mars 2027. **Sinon** : avril → mai 2027 | 14 | 58 h |
| **Total** | | **83** | **≈ 314 h** |

72 essentielles, 9 souhaitables, 2 préparatoires.

Les versions suivantes (1.5.0 à 2.2.0) sont listées à grands traits dans [`versions/v1.x-2027.md`](versions/v1.x-2027.md) et auront leur fiche au moment de les lancer.

# Phase 1 · Pilote

## Version 0.0.0 · Préparation

Fiche : [`versions/v0.0.0-preparation.md`](versions/v0.0.0-preparation.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V00-01 | Installer les outils sur chaque ordinateur | E | A et B | 2 h |
| V00-02 | Créer l'organisation GitHub et le dépôt privé `kairo` | E | A | 30 min |
| V00-03 | Protéger la branche `main` | E | B | 20 min |
| V00-04 | Créer les comptes de service (Supabase, Vercel, Resend, Sentry) | E | A | 1 h |
| V00-05 | Installer et configurer Claude Code | E | A et B | 30 min |
| V00-06 | Mettre la documentation dans le dépôt (premier commit) | E | A | 20 min |
| V00-07 | Créer le tableau de projet GitHub et les tickets de 0.1.0 | E | B | 45 min |
| V00-08 | Réunion de lancement : rôles, rythme, outils de communication | E | A et B | 1 h |
| V00-09 | Gestionnaire de mots de passe partagé | E | B | 20 min |
| V00-10 | Vérifier la disponibilité du domaine `kairo.app` | S | A | 15 min |

## Version 0.1.0 · Socle technique

Fiche : [`versions/v0.1.0-socle.md`](versions/v0.1.0-socle.md)

| ID | Tâche | Prio. | Qui | Est. | État |
| --- | --- | --- | --- | --- | --- |
| V01-01 | Monorepo Turborepo + pnpm, TypeScript strict, ESLint, Prettier | E | B | 3 h | Fait (#29) |
| V01-02 | Paquets vides : `core`, `db`, `ui`, `i18n`, `brand` | E | B | 1 h | Fait (#30) |
| V01-03 | Application `apps/web` : Next.js App Router, Tailwind, shadcn/ui | E | A | 3 h | Fait (#31) |
| V01-04 | Supabase local : `supabase init`, scripts `db:*` | E | B | 2 h | Fait (#32) |
| V01-05 | Migration 1 : schéma `kairo` (plan de contrôle) | E | B | 4 h | Fait (#33) |
| V01-06 | Migration 2 : `territories` et réglages d'église | E | B | 2 h | Fait (#35) |
| V01-07 | Données de test : communauté « Vases d'honneur », église Saint-Hyacinthe + une église fictive | E | B | 1 h | Fait (#36) |
| V01-08 | `getCell(church)` et `getCommunityByHost(host)` dans `packages/core` | E | A | 4 h | Fait (#38) |
| V01-09 | Proxy (ex-middleware) `host` → communauté | E | A | 4 h | Fait (#39) |
| V01-21 | Fidélité à la maquette : références de la planche (largeur native, valeurs de la charte), skill `fidelite-maquette`, règle sur les valeurs en dur | E | A | 4 h | Fait (#40) |
| V01-10 | Thème dynamique : logo et couleurs depuis la base, en variables CSS | E | A | 5 h | Fait (#41) |
| V01-22 | Délai maximal sur les appels à Supabase (plan de contrôle et cellules), réglé d'après les mesures réelles | E | A | 2 h | Fait (#42) |
| V01-11 | Traductions : next-intl, `fr.json`, structure `en` et `es` vides | E | A | 3 h | Fait (#43) |
| V01-12 | Jetons de la marque Kaïro dans `packages/brand` (Montserrat, titres et texte) | S | A | 1 h | Fait (#44) |
| V01-13 | CI GitHub Actions : installation, lint, types, tests, migrations | E | B | 3 h | Fait (#45) |
| V01-14 | Déploiement Vercel : préproduction sur `main`, aperçu par demande de fusion | E | B | 2 h | Fait (#46, #47, #48, #49) |
| V01-15 | Sentry dans `apps/web` | S | B | 1 h | Fait (#51) |
| V01-16 | Fichiers `.env.example`, `CHANGELOG.md`, gabarits GitHub | E | A | 1 h | Fait (#55) |
| V01-17 | Page de connexion vide aux couleurs de l'église, `noindex` | E | A | 1 h | Fait (#57) |
| V01-18 | Relancer l'église pour les informations attendues au 1er novembre (logo, couleurs, tribus, départements, catégories de dons, liens du direct, décisions) | E | A | 30 min | Fait : décisions reçues le 6 novembre ; logo et liens du direct attendus au lancement |
| V01-19 | Test automatique : toute réponse de `apps/web` porte `X-Robots-Tag: noindex` ; la page de connexion n'affiche aucune information sur l'église au-delà de son nom et de son logo | E | A | 30 min | Fait (#58) |
| V01-20 | Thème de Vases d'honneur selon sa charte : planches dans `docs/design/`, rôles de couleur dans Tailwind et shadcn/ui, valeurs de la charte dans `seed.sql`, Montserrat | E | A | 3 h | Fait (#56) |

## Version 0.2.0 · Comptes et accès

Fiche : [`versions/v0.2.0-comptes-acces.md`](versions/v0.2.0-comptes-acces.md)

| ID | Tâche | Prio. | Qui | Est. | État |
| --- | --- | --- | --- | --- | --- |
| V02-01 | Supabase Auth avec `@supabase/ssr` : clients serveur, navigateur, middleware | E | A | 3 h | Fait (#62) |
| V02-02 | Migration : `persons`, `memberships` (avec l'énumération de statuts complète), `member_roles` | E | B | 4 h | Fait (#64) |
| V02-03 | Fonctions SQL d'autorisation : `current_person_id()`, `has_role()`, `in_scope()` | E | B | 4 h | Fait (#65) |
| V02-04 | Politiques RLS de `persons`, `memberships`, `member_roles` | E | B | 4 h | Fait (#66) |
| V02-05 | Tests d'isolation pgTAP : une église ne voit jamais l'autre, chaque rôle ne voit que son périmètre | E | B | 4 h | Fait (#67) |
| V02-06 | Journal d'audit : table `audit_log`, déclencheur générique, lecture seule pour tous | E | B | 3 h | Fait (#68) |
| V02-07 | Page de connexion des fidèles (lien magique ou code par courriel) | E | A | 2 h | Fait (#69) |
| V02-08 | Page de connexion de l'administration (`/admin/connexion`), distincte | E | A | 2 h | Fait (#70) |
| V02-09 | Invitations des responsables : lien personnel, usage unique, 72 h | E | A | 4 h | Fait (#71) |
| V02-10 | Activation d'un compte invité : nom et rôle, mot de passe de 12 caractères, double authentification, codes de secours | E | A | 4 h | Fait (#72) |
| V02-11 | Double authentification exigée (`aal2`) pour les rôles sensibles, côté serveur et RLS | E | B | 2 h | Fait (#75) |
| V02-12 | Gabarit de l'administration : barre du haut, menu en barre d'icônes qui s'ouvre au survol, « garder le menu ouvert » | E | A | 3 h | Fait (#76) |
| V02-13 | Choix de l'église active (sélecteur dans la barre du haut) | E | A | 2 h | Fait (#82) |
| V02-14 | Rôles : attribution, retrait et propositions. Les rôles sensibles (`pastor`, `treasurer`, `tribe_leader`, `is_lead`) sont réservés au pasteur principal ; journalisés, notifiés | E | B | 6 h | Fait (#83) |
| V02-15 | Courriels en local (Mailpit) ; crochet d'envoi Supabase (« Send Email Hook ») et gabarits par communauté | S | B | 3 h | Fait (#84) |
| V02-16 | Déconnexion après inactivité (administration), liste des appareils et déconnexion à distance | S | A | 2 h | Fait (#84) |
| V02-17 | Blocage après 5 essais manqués (15 minutes) par compte, alerte au super admin | E | A | 3 h | Fait (#74) |

## Version 0.3.0 · Inscription, fiches et groupes

Fiche : [`versions/v0.3.0-inscription-groupes.md`](versions/v0.3.0-inscription-groupes.md)

| ID | Tâche | Prio. | Qui | Est. | État |
| --- | --- | --- | --- | --- | --- |
| V03-01 | Entrée par le QR de l'église : route `/c/[churchSlug]`, jeton tournant (30 s) ; c'est le **même QR** qui servira à la présence en 0.4.0 | E | B | 3 h | Fait (#88) |
| V03-02 | Parcours d'inscription en étapes, bouton retour à chaque étape | E | A | 6 h | Fait (#89) |
| V03-03 | « Avez-vous déjà un compte Vases d'honneur ? » et question « autre église » (de passage ou nouvelle église d'origine) | E | A | 2 h | Fait (#89) |
| V03-04 | Consentement Loi 25 versionné, enregistré avec la version du texte | E | A | 2 h | Fait (#89) |
| V03-05 | Foyers et enfants : `households`, inscription des enfants, consentement parental sous 14 ans | E | B | 4 h | Fait (#90) |
| V03-06 | Lien d'invitation personnel envoyé par l'accueil ; validation optionnelle avant ouverture du compte | E | B | 2 h | Fait (#92) |
| V03-07 | Fiche créée par l'accueil pour une personne sans courriel ni téléphone + carte QR imprimable | E | A | 3 h | Fait (#92) |
| V03-08 | Liste des fidèles (administration) : recherche, filtres par statut, tribu, département | E | A | 4 h | Fait (#87) |
| V03-09 | Fiche du fidèle (administration) : identité, statut, tribu, départements, foyer, églises | E | A | 4 h | Fait (#87) |
| V03-10 | Tribus et départements : tables, CRUD, archivage, responsables | E | B | 4 h | Fait (#85) |
| V03-11 | Adhésion à un département : demande, validation par le responsable, politique `dept_join_policy` | E | B | 3 h | Fait (#86) |
| V03-12 | Assignation de la tribu par l'accueil ou le pasteur | E | A | 1 h | Fait (#87) |
| V03-13 | Registre des modules : `hasModule()`, page « Accès et modules » (activer, désactiver ; tableau des permissions par rôle, en lecture) | E | B | 3 h | Fait (#86) |
| V03-14 | Paramètres de l'église : écran des réglages (CRUD des listes, seuils) | E | A | 2 h | Fait (#85) |
| V03-15 | Proposition d'ajout à l'écran d'accueil après l'inscription (avec aide iPhone) | S | A | 1 h | Fait (#92) |

## Version 0.4.0 · Présences

Fiche : [`versions/v0.4.0-presences.md`](versions/v0.4.0-presences.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V04-01 | Cultes et événements : `services`, CRUD, types de cultes, répétition (« chaque dimanche à 10 h ») | E | B | 4 h |
| V04-02 | `attendances` : méthode, membre ou visiteur, contrainte « une présence par personne et par culte » | E | B | 2 h |
| V04-03 | Écran du QR unique du culte (projecteur ou tablette à l'entrée) : inscription et présence, jeton qui change toutes les 30 s, plein écran | E | A | 3 h |
| V04-04 | Scan par le fidèle : confirmation « église · culte », puis enregistrement | E | A | 3 h |
| V04-05 | Cas particuliers : code expiré, autre église (« Êtes-vous de passage ? »), second scan refusé | E | A | 2 h |
| V04-06 | Le parent coche ses enfants présents | E | A | 2 h |
| V04-07 | Méthode 2 : l'accueil scanne la carte QR personnelle (caméra de la tablette) | E | B | 3 h |
| V04-08 | Méthode 3 : pointage manuel sur tablette (recherche par nom, foyer en un geste) | E | A | 3 h |
| V04-09 | Pointage manuel **hors ligne** : file d'attente locale, synchronisation sans doublon | S | B | 5 h |
| V04-10 | Présence dans une autre église (de passage) visible par l'église d'origine | E | B | 2 h |
| V04-11 | Compteur en direct pour l'accueil : présents, membres, visiteurs, enfants | E | A | 2 h |
| V04-12 | Correction d'une présence par l'accueil (ajout ou retrait), journalisée | E | B | 1 h |
| V04-13 | Tests de charge simples : 300 scans en 5 minutes | S | B | 2 h |
| V04-14 | Nouveau venu : présence enregistrée automatiquement à la fin de l'inscription (culte retenu 20 min), sans second scan | E | B | 2 h |

## Version 0.5.0 · Suivi pastoral et statuts

Fiche : [`versions/v0.5.0-suivi-statuts.md`](versions/v0.5.0-suivi-statuts.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V05-01 | Alerte d'absence : job du dimanche soir (`pg_cron`), seuil réglable, exceptions | E | B | 4 h |
| V05-02 | Notifications aux responsables de tribu (dans l'application ; courriel en option) | E | B | 2 h |
| V05-03 | Notes pastorales confidentielles : table, RLS stricte, lecture journalisée | E | B | 4 h |
| V05-04 | Journal des visites et des appels : date, personne, résumé, suite à donner | E | A | 3 h |
| V05-05 | Écran « Fidèles à suivre » pour les responsables | E | A | 3 h |
| V05-06 | Historique des statuts : `membership_status_history`, déclencheur | E | B | 2 h |
| V05-07 | Passage automatique `newcomer` → `assembly` après 90 jours (job quotidien) | E | B | 2 h |
| V05-08 | Page « Statuts et parcours » : étapes exigées pour devenir membre | E | A | 2 h |
| V05-09 | Officialisation par le pasteur principal, vérifiée côté serveur contre les étapes | E | A | 3 h |
| V05-10 | Archiver une fiche : sortie des listes, notes en dossier restreint, restauration | E | B | 3 h |
| V05-11 | Supprimer une fiche (Loi 25) : procédure d'anonymisation journalisée, `legal_hold` | E | B | 4 h |
| V05-12 | Job d'effacement des dossiers restreints arrivés à échéance | E | B | 1 h |
| V05-13 | Panneau de confirmation « Archiver ou supprimer » (planche v1.6) | E | A | 2 h |
| V05-14 | Passage automatique à « membre adulte » à 18 ans | P | B | 1 h |
| V05-15 | Le fidèle signale une absence ou un voyage (`absence_notices`) ; l'alerte et la série en tiennent compte | E | A | 2 h |
| V05-16 | Délégations d'accès aux notes et aux dons nominatifs : table, fonction `has_sensitive_access`, journal, courriel d'avis, tests | E | B | 5 h |
| V05-17 | Écran « Accès particuliers » du pasteur principal (peut passer juste après le lancement si la 0.5.0 déborde) | E | A | 3 h |

## Version 0.6.0 · Espace fidèle

Fiche : [`versions/v0.6.0-espace-fidele.md`](versions/v0.6.0-espace-fidele.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V06-01 | Navigation du bas (Accueil, Agenda, Présence, Mon église, Moi) et gabarit mobile | E | A | 2 h |
| V06-02 | Accueil : « Bonjour + prénom » sur une ligne (taille réduite si le prénom est long), lampe et cloche à droite | E | A | 3 h |
| V06-03 | Verset du jour : table `daily_verses`, 366 versets Louis Segond 1910, affichage et partage | E | A | 3 h |
| V06-04 | Centre de notifications (cloche) : liste, lu ou non lu | E | B | 2 h |
| V06-05 | `messages` et `message_recipients` ; audience déclarative validée par Zod | E | B | 3 h |
| V06-06 | Écran d'envoi : toute l'église ou un groupe, filtres statut, sexe, âge, **compteur de destinataires avant l'envoi** | E | A | 4 h |
| V06-07 | Envoi : liste figée par une fonction SQL, file d'envoi par lots (notifications et courriels) | E | B | 4 h |
| V06-08 | Consentement aux courriels d'annonces et lien de désabonnement (LCAP) | E | B | 2 h |
| V06-09 | Affichage sur l'accueil et page « Messages et annonces » côté fidèle | E | A | 2 h |
| V06-10 | Rappel des anniversaires aux responsables de tribu et de département | E | B | 2 h |
| V06-11 | Plateformes du direct (CRUD) et bouton « On est en direct » pour l'équipe média | E | A | 2 h |
| V06-12 | Notification du direct à tous et page Direct (un bouton par plateforme) | E | B | 2 h |
| V06-13 | Bouton « Partager » (direct et programmes) : menu de partage du téléphone | E | A | 1 h |
| V06-14 | Agenda : vue semaine dépliable en mois, liste qui défile, filtres Cultes, Ma tribu, Mes départements | E | A | 4 h |
| V06-15 | Prochain programme sur l'accueil, compte à rebours, « Ajouter au calendrier » (.ics) | E | A | 2 h |
| V06-16 | Abonnement au calendrier de l'église (flux iCalendar personnel) | S | B | 3 h |
| V06-17 | PWA avec Serwist : manifeste aux couleurs de l'église, icônes, mise en cache du verset et des annonces | E | B | 3 h |
| V06-18 | Notifications Web Push : clés VAPID, `push_subscriptions`, préférences, heures calmes | E | B | 4 h |
| V06-19 | Écran d'aide « Installer l'application » (iPhone et Android) | E | A | 1 h |
| V06-20 | Carte de membre (photo, nom, statut, tribu, date d'arrivée) | E | A | 2 h |
| V06-21 | Série de présences (lampe) : fonction de calcul, page « Ma série », pause pour un voyage | E | B | 4 h |
| V06-22 | Parcours : bilan du mois, 12 derniers dimanches, prochaine étape suggérée selon le statut | E | A | 3 h |
| V06-23 | Photo de profil : Storage privé, URL signées, visibilité choisie | S | B | 2 h |
| V06-24 | Carte à partager en image (canvas + menu de partage) | S | A | 3 h |
| V06-25 | Fiche modifiable, Enregistrés (versets, annonces, programmes) | E | A | 2 h |
| V06-26 | Réglages : notifications, confidentialité, langue et thème, téléchargement des données, **suppression du compte** | E | B | 3 h |
| V06-27 | Tables des badges (`badge_rules`, `badge_awards`) sans écran | P | B | 30 min |
| V06-28 | Bouton « Donner mon avis » | S | A | 1 h |

## Version 0.7.0 · Dons et pilotage · gel des fonctionnalités

Fiche : [`versions/v0.7.0-dons-pilotage.md`](versions/v0.7.0-dons-pilotage.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V07-01 | Catégories de dons et modes de paiement (CRUD) | E | B | 1 h |
| V07-02 | `donations` : montant en cents, devise, date, catégorie, mode, nominatif ou quête | E | B | 2 h |
| V07-03 | RLS des dons : trésorier ; pasteur pour les totaux ; nominatifs verrouillés | E | B | 3 h |
| V07-04 | Saisie des quêtes d'un culte par catégorie (rôle trésorier) et dons nominatifs | E | A | 4 h |
| V07-05 | Tableau de bord : indicateurs clés (présents au dernier culte, moyenne 4 semaines, à suivre, dons du mois) | E | A | 3 h |
| V07-06 | Graphiques : présences par semaine et mois, nouveaux venus, dons par catégorie, comparaison avec l'an passé | E | A | 5 h |
| V07-07 | Filtres par période, tribu, type de culte | E | A | 2 h |
| V07-08 | Vues SQL agrégées pour le tableau de bord (rapides, sans données personnelles) | E | B | 3 h |
| V07-09 | Exports Excel des présences et des dons (ExcelJS), date et auteur de l'export journalisés | E | B | 3 h |
| V07-10 | « À faire cette semaine » : personnes à appeler, visiteurs à accueillir, invitations expirées ; compteur dans le menu | E | A | 3 h |
| V07-11 | Démarrage de l'église : liste guidée, du logo au premier culte pointé | S | A | 2 h |
| V07-12 | Mode formation : église d'entraînement aux données fictives, bandeau permanent | S | B | 4 h |
| V07-13 | Écran « Abonnement et facturation » (super admin, trésorier) : formule « Pilote · église fondatrice », coûts réels | S | A | 2 h |
| V07-15 | Tables préparées pour 2027, créées vides : `inventory_items`, `inventory_movements`, `transfers`, `monthly_reports` | P | B | 30 min |
| V07-14 | Revue du gel : tout ce qui n'est pas fini est soit terminé pendant la bêta (S), soit reporté avec accord | E | A et B | 1 h |

## Version 0.8.0 · Bêta

Fiche : [`versions/v0.8.0-beta.md`](versions/v0.8.0-beta.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V08-01 | Préparer la bêta : comptes des responsables sur la préproduction, données fictives, guide d'une page | E | A | 2 h |
| V08-02 | Collecter les retours : formulaire « Donner mon avis » + tableau de tri (bloquant, important, plus tard) | E | A | 1 h |
| V08-03 | Corriger les problèmes bloquants et importants | E | A et B | 10 h |
| V08-04 | Créer la production : projet Supabase **Pro**, région Canada (Montréal) ; Vercel Pro | E | B | 2 h |
| V08-05 | Domaine : adresse de l'application (`app.vasesdhonneur.org` ou adresse Kaïro), HTTPS | E | B | 1 h |
| V08-06 | Courriels : domaine d'envoi dans Resend, SPF, DKIM, DMARC ; crochet d'envoi Supabase en production | E | B | 2 h |
| V08-07 | Migrations appliquées à la production **par la CI**, avec approbation manuelle | E | B | 1 h |
| V08-08 | Sauvegardes quotidiennes vérifiées et **test de restauration** chronométré | E | B | 2 h |
| V08-09 | Revue de sécurité (liste ci-dessous) | E | B | 3 h |
| V08-10 | Revue d'accessibilité et test sur un téléphone d'entrée de gamme | E | A | 2 h |
| V08-11 | Politique de confidentialité dans l'application (texte fourni par l'église, fournisseurs et pays de transit) | E | A | 1 h |
| V08-12 | Procédure d'incident d'une page, personne joignable le dimanche | E | A | 1 h |
| V08-13 | Script d'import des membres existants, testé sur un fichier fictif | E | B | 3 h |

## Version 1.0.0 · Pilote

Fiche : [`versions/v1.0.0-pilote.md`](versions/v1.0.0-pilote.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V10-01 | Vérifier les prérequis de l'église : entente de pilote signée, responsable de la protection des renseignements nommé, EFVP faite, politique de confidentialité adoptée | E | A | 1 h |
| V10-02 | Configurer l'église réelle : logo, couleurs, tribus, départements, catégories de dons, cultes, plateformes du direct | E | A | 2 h |
| V10-03 | Import des membres existants (avec l'accord des personnes), rapport d'import | E | B | 2 h |
| V10-04 | Inviter le premier super admin de l'église (script Kaïro), qui invite ensuite ses responsables ; vérifier que chacun a activé sa double authentification | E | A | 1 h |
| V10-05 | Formation des responsables en mode formation (1 h 30), par rôle | E | A et B | 3 h |
| V10-06 | Écran ou tablette du QR tournant d'inscription à l'accueil ; affiches imprimées pour la connexion et l'installation seulement ; aide-mémoire de l'équipe d'accueil | E | A | 1 h |
| V10-07 | Répétition générale : un faux culte complet en production, sur l'église de formation | E | A et B | 2 h |
| V10-08 | Plan du jour J : qui fait quoi, à quelle heure ; plan B si le réseau tombe | E | A | 1 h |
| V10-09 | Panneau « Quoi de neuf » et notes de version 1.0.0 dans l'application | S | A | 1 h |
| V10-10 | Lancement : présentation de 5 minutes au culte, inscriptions accompagnées | E | A et B | 3 h |
| V10-11 | Surveillance du lancement : Sentry, temps de réponse, première alerte d'absence | E | B | 2 h |
| V10-12 | Étiquette `v1.0.0`, `CHANGELOG.md`, bilan écrit envoyé au pasteur | E | A | 1 h |

# Phase 2 · Console Kaïro et administration complète

## Version 1.1.0 · Console Kaïro, fondations

Fiche : [`versions/v1.1.0-console-fondations.md`](versions/v1.1.0-console-fondations.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V11-01 | Application `apps/console` (Next.js), mêmes paquets partagés, déploiement Vercel séparé (`console.kairo.app`, préproduction d'abord) | E | C | 3 h |
| V11-02 | Non indexée : `X-Robots-Tag: noindex, nofollow`, page de connexion neutre, test automatique | E | C | 1 h |
| V11-03 | Équipe Kaïro : table `kairo.staff` (rôle `owner`, `operator`, `support`), comptes créés à la main, aucune page d'inscription | E | C | 2 h |
| V11-04 | Connexion de l'équipe : mot de passe + double authentification **obligatoire** (`aal2`), session courte, déconnexion après 30 min d'inactivité | E | C | 4 h |
| V11-05 | Politiques RLS du schéma `kairo` pour l'équipe ; **aucune politique sur les tables des fidèles** ; tests d'isolation | E | C + B | 5 h |
| V11-06 | Journal de la plateforme : `kairo.platform_log`, écrit par déclencheur sur chaque table du plan de contrôle, non modifiable ; écran de consultation et filtres | E | C | 4 h |
| V11-07 | Gabarit de la console : barre d'icônes de `packages/ui`, couleurs Kaïro (nuit, ambre), logo Kaïro | E | C | 2 h |
| V11-08 | Liste des communautés : statut, nombre d'églises, formule, région, date de création ; recherche | E | C | 3 h |
| V11-09 | Assistant « Nouvelle communauté », étape 1 : identité (nom, identifiant `slug`, langue par défaut, pays) | E | C | 3 h |
| V11-10 | Étape 2 : apparence (logo, couleurs, police) avec **aperçu en direct** de l'accueil et de l'administration ; refus d'une couleur principale sous 4,5 : 1 | E | C | 6 h |
| V11-11 | Étape 3 : région et cellule (une seule au départ : Canada), formule (`pilot`, `standard`) | E | C | 1 h |
| V11-12 | Étape 4 : modules activés par défaut, à partir du registre (`packages/core/modules.ts`) | E | C | 2 h |
| V11-13 | Étape 5 : première église (nom, ville, fuseau, devise, territoire) et réglages par défaut | E | C | 3 h |
| V11-14 | Étape 6 : premier super admin, invitation envoyée par le circuit de 0.2.0 | E | C | 2 h |
| V11-15 | Récapitulatif et création **par étapes** (`kairo.provisioning_jobs`) : chaque étape enregistrée, relançable sans doublon, annulable avant confirmation | E | C | 6 h |
| V11-16 | Fiche d'une communauté : onglets Églises, Apparence, Modules, Domaines, Administrateurs, Journal ; modification de chaque onglet | E | C | 5 h |
| V11-17 | Ajouter une église à une communauté existante (même assistant, étapes 5 et 6) ; archiver une église | E | C | 3 h |
| V11-18 | Arbre des territoires d'une communauté : créer, renommer, déplacer, archiver ; rattacher les églises | E | C | 4 h |
| V11-19 | Suspendre ou réactiver une communauté (lecture seule pour ses membres, jamais de suppression de données) | S | C | 3 h |
| V11-20 | Adresse Kaïro automatique `<slug>.kairo.app` (domaine générique `*.kairo.app` configuré une fois dans Vercel) | E | C | 3 h |
| V11-21 | Domaine propre de la communauté, procédure guidée : la console affiche l'enregistrement DNS à ajouter, vérifie qu'il répond, affiche le statut ; rattachement dans Vercel et Supabase à la main en 1.1.0 (automatisé en 1.3.0) | E | C | 4 h |
| V11-22 | État de la plateforme : version en ligne (web et console), nombre de communautés, d'églises et d'utilisateurs actifs (**agrégats seulement**), lien vers Sentry | E | C | 3 h |
| V11-23 | Activer ou désactiver un module pour une communauté, avec confirmation et entrée au journal | E | C | 2 h |
| V11-24 | Confirmation renforcée des actions sensibles (retaper le nom de la communauté) : suspension, désactivation d'un module utilisé, archivage d'église | E | C | 2 h |
| V11-25 | Tests de parcours : création complète d'une communauté, puis connexion de son premier super admin dans `apps/web` sur `<slug>.localhost` | E | C | 4 h |
| V11-26 | Guide d'exploitation : « Créer une communauté en moins d'une heure », pas à pas, dans `docs/guides/` | E | C | 2 h |

## Version 1.2.0 · Administration de l'église, complète

Fiche : [`versions/v1.2.0-administration-complete.md`](versions/v1.2.0-administration-complete.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V12-01 | Vue du pasteur sur téléphone : indicateurs clés, fidèles à suivre, « À faire », dernier culte | E | A | 6 h |
| V12-02 | Graphiques simplifiés pour téléphone, mêmes vues agrégées que l'ordinateur | E | A | 3 h |
| V12-03 | Double validation des dons : saisie par une personne, validation par une seconde ; statut `pending` → `validated` | E | B | 4 h |
| V12-04 | Clôture mensuelle : un mois clôturé devient non modifiable (contrainte en base) ; réouverture par le super admin, motivée et journalisée | E | B | 4 h |
| V12-05 | Rapport mensuel figé (`monthly_reports`) : présences, nouveaux venus, membres actifs, dons par catégorie ; validé par le pasteur | E | B | 4 h |
| V12-06 | Rapports PDF mensuels et annuels (présences, dons), générés côté serveur aux couleurs de l'église | E | A | 6 h |
| V12-07 | Reçus fiscaux annuels **si l'église est un organisme de bienfaisance enregistré** : numéro d'enregistrement, mentions exigées, numérotation unique, PDF et envoi par courriel | S | B | 8 h |
| V12-08 | Export du journal d'audit pour un audit externe (période, filtres, Excel) | E | B | 2 h |
| V12-09 | Écran « Abonnement et facturation » complet côté église (lecture des données de la console, 1.4.0) | P | A | 1 h |
| V12-10 | « Écrire à l'église » côté fidèle : destinataire (accueil, responsable de tribu, pasteur), sujet, message | E | A | 4 h |
| V12-11 | Tables `conversations` et `conversation_messages`, RLS : le fidèle, le destinataire, le pasteur principal ; second responsable d'office pour un mineur | E | B | 5 h |
| V12-12 | « Messages reçus » dans l'administration : liste, filtre par statut, réponse, notification au fidèle | E | A | 5 h |
| V12-13 | Bouton « Ajouter au suivi » : crée une note pastorale liée à l'échange | E | B | 2 h |
| V12-14 | Vertumètre : EFVP dédiée et questions validées par le pasteur **avant** toute activation (tâche de vérification, pas de code) | E | A | 1 h |
| V12-15 | Vertumètre côté fidèle : 4 dimensions de 1 à 10, note libre, évolution mois après mois, consentement exprimant la finalité | E | A | 5 h |
| V12-16 | Tables `vertumetre_entries` et `vertumetre_shares` ; RLS propriétaire et partages explicites ; note libre chiffrée | E | B | 5 h |
| V12-17 | Vertumètre côté administration : participation, moyennes anonymes refusées sous 10 réponses, demandes de contact | E | A | 4 h |
| V12-18 | Niveau « Toutes les églises » : un responsable de la communauté voit et administre toutes ses églises depuis `/admin` (sélecteur de niveau) | E | B | 6 h |
| V12-19 | Tableau de bord consolidé de la communauté (statistiques par église, sans fiches) | E | A | 4 h |
| V12-20 | Création d'une église par le super admin de la communauté depuis `/admin` (mêmes fonctions que la console, V11-13) | S | B | 3 h |
| V12-21 | Connexion avec un compte existant d'une autre église de la communauté (« Je suis de passage » complet) | E | B | 4 h |
| V12-22 | Tâches « S » du pilote restées reportées, s'il en reste | S | A et B | 8 h |
| V12-23 | Mise à jour des guides d'aide et des notes de version « Quoi de neuf » | E | A | 2 h |
| V12-24 | « Mon compte », les 4 points reportés du pilote (courriel de connexion, notifications par courriel, ville des connexions, préférences d'affichage) | S | A et B | 10 h |

## Version 1.3.0 · Console Kaïro, exploitation

Fiche : [`versions/v1.3.0-console-exploitation.md`](versions/v1.3.0-console-exploitation.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V13-01 | Écran « Modules et versions » : modules du registre, communautés où chacun est actif, version en ligne de chaque application | E | C | 3 h |
| V13-02 | Activation progressive d'un module : quelques testeurs d'une communauté (liste de personnes), puis toute la communauté, puis toutes | E | C + B | 6 h |
| V13-03 | Interrupteur d'urgence : couper un module partout en un clic, sans redéploiement ; effet en moins d'une minute | E | C | 3 h |
| V13-04 | Notes de version : rédaction dans la console, publication dans le panneau « Quoi de neuf » des communautés concernées | S | C | 4 h |
| V13-05 | Équipe Kaïro : inviter un membre (rôle `operator` ou `support`), désactiver un compte, voir ses dernières connexions ; seul `owner` peut le faire | E | C | 4 h |
| V13-06 | Administrateurs des communautés : liste des super admins de chaque communauté, renvoi d'une invitation expirée, retrait d'accès en urgence (journalisé, communauté prévenue) | E | C | 4 h |
| V13-07 | Accès de soutien : l'équipe demande ; le super admin de l'église accepte ou refuse dans son administration ; accès en **lecture seule**, limité (par défaut 2 h), journalisé, visible par l'église | E | C + B | 8 h |
| V13-08 | Bandeau permanent « Accès de soutien Kaïro jusqu'à 15 h 30 » dans l'administration de l'église pendant l'accès | E | C | 1 h |
| V13-09 | Domaine propre automatisé : rattachement par l'API de Vercel, ajout des adresses de redirection par l'API de gestion de Supabase, vérification DNS et HTTPS, statut en direct | E | C | 8 h |
| V13-10 | Retirer ou remplacer un domaine sans couper l'adresse Kaïro de la communauté | E | C | 2 h |
| V13-11 | Courriels au nom de la communauté : expéditeur, adresse de réponse ; en option, domaine d'envoi propre (la console affiche les enregistrements SPF et DKIM à ajouter et vérifie leur état dans Resend) | S | C | 5 h |
| V13-12 | Infrastructure et sauvegardes : région de chaque communauté, liste des sauvegardes récentes (API de gestion de Supabase), registre des tests de restauration (date, durée, résultat) | E | C | 4 h |
| V13-13 | Coûts du mois par fournisseur, saisis ou importés, affichés par communauté (préparation de 1.4.0) | P | C | 2 h |
| V13-14 | État de la plateforme enrichi : erreurs des dernières 24 h (API de Sentry), disponibilité (service de surveillance), temps de réponse, migrations appliquées | E | C | 4 h |
| V13-15 | Alertes de l'équipe : courriel ou SMS si le site ne répond plus, si les erreurs explosent, si une sauvegarde manque | E | C | 3 h |
| V13-16 | Assistance : file des demandes reçues par le bouton « Donner mon avis » et par courriel, statut, réponse | S | C | 4 h |
| V13-17 | Site vitrine `apps/site` : une page (promesse, ce que fait Kaïro, pour qui, « Demander une démo »), maquette du canevas de marque | E | C | 6 h |
| V13-18 | Pages légales publiques : confidentialité de la plateforme, conditions d'utilisation, contact et assistance | E | C | 3 h |
| V13-19 | Seul site indexé : `robots.txt`, `sitemap.xml`, titre, description et image de partage ; aucun lien vers la console | E | C | 1 h |
| V13-20 | Formulaire « Demander une démo » protégé contre les robots, envoyé à l'équipe, demande enregistrée dans la console | S | C | 3 h |

## Version 1.4.0 · Console Kaïro, facturation

Fiche : [`versions/v1.4.0-console-facturation.md`](versions/v1.4.0-console-facturation.md)

| ID | Tâche | Prio. | Qui | Est. |
| --- | --- | --- | --- | --- |
| V14-01 | `billing_accounts` complété : payeur, adresse, monnaie, langue de facture, numéros de taxes du client, moyen de paiement ; un compte par communauté (ou par pays plus tard) | E | C | 3 h |
| V14-02 | Formules et prix : `plans` (pilote, standard…), prix par mois ou par an, unité (communauté, église, membres actifs) ; versionnés, jamais modifiés une fois utilisés | E | C | 4 h |
| V14-03 | Coûts des fournisseurs du mois : saisie ou import (Supabase, Vercel, Resend, domaine), avec la facture source jointe | E | C | 4 h |
| V14-04 | Répartition de l'hébergement entre communautés : payeur unique ou au prorata des membres actifs ; calcul affiché ligne par ligne | E | C | 5 h |
| V14-05 | Intégration Stripe : un client Stripe par compte de facturation, abonnement, quantité envoyée par la console | E | C | 6 h |
| V14-06 | Facture mensuelle en deux lignes : « Hébergement au coût réel » et « Service Kaïro » (affichée même à 0,00 $ « offert » pour une église fondatrice) | E | C | 4 h |
| V14-07 | Taxes : TPS et TVQ selon la situation de Kaïro (seuil de petit fournisseur à vérifier), avec Stripe Tax ou calcul validé par un comptable | E | C | 4 h |
| V14-08 | Webhooks Stripe : paiement réussi, échoué, facture finalisée ; signature vérifiée, traitement idempotent | E | C | 5 h |
| V14-09 | Impayés : rappels automatiques, puis lecture seule après 30 jours ; **jamais** de suppression de données ; réactivation dès le paiement | E | C + B | 4 h |
| V14-10 | Écran « Facturation » de la console : coûts du mois, facturé par communauté, écart, statut de chaque facture | E | C | 5 h |
| V14-11 | Écran « Abonnement et facturation » de l'église (super admin et trésorier) : formule, prochaine facture, détail des coûts réels, historique, moyen de paiement (portail Stripe) | E | C + A | 5 h |
| V14-12 | Virement Interac en option : facture marquée payée à la main, avec la preuve et la personne qui l'a saisie | S | C | 2 h |
| V14-13 | Export comptable mensuel (factures, paiements, taxes) en Excel | E | C | 3 h |
| V14-14 | Tests de bout en bout en mode test de Stripe : abonnement, facture, paiement, échec, impayé, réactivation | E | C | 4 h |

---

## À décider plus tard (hors décompte des tâches et des heures)

Ces tâches ne sont **pas** planifiées : elles dépendent de mesures qu'on n'a pas encore. Elles n'entrent ni dans les totaux ni dans une version tant qu'elles ne sont pas décidées.

| ID | Tâche | Condition |
| --- | --- | --- |
| V01-23 | **Disjoncteur sur les erreurs du plan de contrôle** : garder une erreur quelques secondes pour éviter la double attente (proxy puis layout, mesurée à environ 6 s avec le délai de 3 s) et l'empilement des requêtes pendant une panne. Relâcherait la règle de V01-08 « une panne n'est jamais gardée » | À décider après 4 semaines de mesures en préproduction, pas avant V01-16 |
