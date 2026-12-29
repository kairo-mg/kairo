# Historique des versions

Toutes les modifications notables de Kaïro sont listées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) · Versionnage : [SemVer](https://semver.org/lang/fr/).

## [Non publié]

### Modifié
- « Accès et modules » : désactiver un module demande une confirmation (« Ce module disparaîtra pour toute l'église »)
- Administration : le message de confirmation s'affiche en haut, avec un fil qui se vide pendant 6 secondes ; un échec reste affiché jusqu'à ce qu'on le ferme
- Administration conforme à la planche v1.7 : « Accès et modules » (interrupteurs, modules de 2027, tableau en cases), tableau de bord, fidèles et fiche, tribus et départements, cultes, statuts, paramètres, exports ; contenu élargi à 1 060 px
- « Rejoindre un département » se règle dans « Statuts et parcours », plus dans les paramètres

### Corrigé
- Inscription : le formulaire « Votre fiche » reste inactif tant que la page n'est pas prête ; un envoi trop tôt rechargeait la page et mettait les réponses dans l'adresse (test instable « Votre foyer »)
- Pointage par carte : la lecture attend que la vidéo de la caméra connaisse sa taille ; la deuxième carte n'était parfois jamais lue (test instable du deuxième scan)
- Cartes et QR lisibles à coup sûr par le scanner de l'application : la détection de zxing ratait environ un QR sur quinze selon son motif (le décodage seul les lit tous) ; le serveur choisit un autre masque du QR, vérifié avec le même lecteur (`lib/qr-lisible.ts`), sans changer le jeton
- Administration : le rond « Mon compte » reste inactif tant que la page n'est pas prête ; un appui juste après la connexion n'ouvrait rien
- Test « Aller au contenu » : la touche Tab attend la fin du chargement de la page

## [0.7.0] - 2026-12-05 · Dons et pilotage

### Ajouté
- Catégories et modes de don, dons en cents avec leur devise ; tables prévues pour 2027 (V07-01 à V07-03, V07-15)
- Saisie des quêtes et des dons nominatifs ; exports Excel journalisés (V07-04, V07-09)
- Tableau de bord : vues agrégées, indicateurs clés, filtres, graphiques, « À faire cette semaine » (V07-05 à V07-08, V07-10)
- Démarrage guidé de l'église, huit étapes cochées d'après les données (V07-11)
- Mode formation : une église aux données fictives, bandeau permanent, équipe de formation ; la base bloque invitations, QR, courriels et notifications (V07-12)
- Préparatifs de la bêta : retours des testeurs et réglages (V08-01, V08-02, V08-13)
- Hors plan, avant le gel :
  - fiches et foyers modifiables par l'administration (H1) ;
  - corrections et restaurations : annonces, groupes, dons, cultes, visites (H2) ;
  - cloche et panneau des notifications de l'administration (G1) ;
  - « Mon compte » : profil, sécurité, mot de passe facultatif du fidèle, appareils, mes accès (G2, E4) ;
  - église visitée après un passage comme visiteur (E5) ;
  - visite guidée des boutons ;
  - tirer pour actualiser (F2) ;
  - borne d'accueil en plein écran sur tablette (D4) ;
  - route `/api/sante` (P5)
- Inscription par courriel **ou** téléphone, connexion par mot de passe facultatif (décision 35)
- Pages de connexion complètes : mot de passe oublié, afficher le mot de passe, pages légales provisoires (V1d)
- QR imprimé de l'église : page publique `/q/<code>`, inscription en demande validée par l'accueil (V1e, décision 36)

### Modifié
- Performance : un écran = un aller-retour, communauté en cache partagé, écrans qui n'attendent jamais, sensation d'application native (lots P1 à P7)
- Fidélité à la planche v1.6 : thème et polices de la planche, espace fidèle et administration mesurés au pixel (lots D1 à D3, V0, V1, V1b, V2, décision 31)
- Heures et dates selon la région du téléphone (décision 32) ; plus de fondu entre les écrans, actualisation sans roue (décision 33) ; « Confirmez votre adresse » déplacé dans Moi › Réglages (décision 34)
- Le code de l'application suffit pour rouvrir l'administration ; verrou après inactivité (E3)

### Corrigé
- Tests instables : notes confidentielles et caméra du pointage, corrigés à la cause

### Sécurité
- Dons nominatifs : lecture par le trésorier ou une délégation active seulement (aal2) ; saisie par le trésorier seul ; exports journalisés
- Mode formation : jamais l'église d'un fidèle ni l'église active d'office ; rôles de formation valables seulement dans la formation
- Inscription par QR imprimé : jamais de compte ni de présence sans validation de l'accueil

## [0.6.0] - 2026-11-24 · Espace fidèle

### Ajouté
- Barre d'onglets, accueil, verset du jour (V06-01 à V06-03)
- Centre de notifications, messages ciblés, consentement aux courriels, écran d'envoi (V06-04 à V06-08)
- Annonces, anniversaires, direct et ses plateformes (V06-09 à V06-12)
- Agenda, prochain programme, partage (V06-13 à V06-15)
- Application installable, notifications Web Push, guide d'installation (V06-17 à V06-19)
- Carte de membre, série de présences, tables des badges (V06-20, V06-21, V06-27)
- « Moi » : parcours, enregistrés, fiche, réglages, suppression du compte (V06-22, V06-25, V06-26)

### Modifié
- Tests de parcours stabilisés et minutes de CI économisées

### Sécurité
- Messages ciblés : un fidèle ne voit que ceux de ses groupes ; aucun classement ni badge lié aux dons

## [0.5.0] - 2026-11-23 · Suivi pastoral et statuts

### Ajouté
- Notes confidentielles et journal pastoral, visites (V05-03, V05-04)
- Délégations et accès particuliers (V05-16, V05-17)
- Alertes d'absence, détection et notifications (V05-01, V05-02, V05-15)
- Fidèles à suivre et statuts, parcours vers membre (V05-05 à V05-09, V05-14)
- Archiver une fiche, supprimer une fiche selon la Loi 25 (V05-10 à V05-13)

### Sécurité
- Lecture d'une note confidentielle journalisée ; délégations d'accès révocables, avec une date de fin possible
- Suppression définitive selon la décision 16 : anonymisation, notes restreintes effacées

## [0.4.0] - 2026-11-22 · Présences

### Ajouté
- Cultes récurrents et présence enregistrée à la fin de l'inscription (V04-01, V04-02, V04-14)
- QR du culte et confirmation du scan (V04-03 à V04-05)
- Pointage des enfants, des cartes et des foyers ; accueil des visiteurs (V04-06 à V04-08, V04-10)
- Suivi en direct et corrections journalisées (V04-11 à V04-13)
- Pointage manuel hors ligne (V04-09)

### Corrigé
- Inscription : saisie stable sur Safari et les écrans tactiles

## [0.3.0] - 2026-11-20 · Inscription, fiches et groupes

### Ajouté
- Tribus et départements, paramètres de l'église (V03-10, V03-14)
- Adhésion aux départements, modules et permissions (V03-11, V03-13)
- Liste et fiche des fidèles, assignation de la tribu (V03-08, V03-09, V03-12)
- QR tournant de l'entrée (V03-01)
- Inscription d'un nouveau venu : étapes, personne déjà connue, consentement (V03-02 à V03-04)
- Foyers et enfants (V03-05)
- Invitation personnelle, fiche sans contact, carte QR, ajout à l'écran d'accueil (V03-06, V03-07, V03-15)

### Sécurité
- Un module inactif est refusé à trois endroits : interface, serveur, RLS (règle 11)

## [0.2.0] - 2026-11-19 · Comptes et accès

### Ajouté
- Supabase Auth avec `@supabase/ssr` (V02-01)
- Personnes, appartenances, rôles ; fonctions d'autorisation (V02-02, V02-03)
- Journal d'audit par déclencheurs (V02-06)
- Connexion des fidèles par code envoyé par courriel ; connexion de l'administration (V02-07, V02-08)
- Invitations des responsables (lien personnel de 72 heures) et activation (V02-09, V02-10)
- Gabarit de l'administration, choix de l'église active (V02-12, V02-13)
- Rôles réservés au pasteur principal, propositions du super admin (V02-14, décision 21)
- Courriels par communauté, appareils et inactivité (V02-15, V02-16)

### Corrigé
- Une seule vérification d'accès pour `/admin` et sa connexion (plus de boucle)
- Activation reprenable ; statut HTTP dans le journal des connexions

### Sécurité
- Politiques RLS et tests d'isolation sur toutes les tables (V02-04, V02-05)
- Droits explicites sur les tables (`GRANT`), comme en préproduction
- Double authentification exigée pour toute l'administration (V02-11)
- Blocage après 5 essais par compte, alerte au super admin (V02-17)

## [0.1.0] - 2026-11-17 · Socle technique

### Ajouté
- Documentation de l'équipe : feuille de route, fiches de version 0.0.0 à 2.2.0, guides et références
- Monorepo pnpm + Turborepo, TypeScript strict, ESLint et Prettier ; paquets `core`, `db`, `ui`, `i18n` et `brand` (V01-01, V01-02)
- Application `apps/web` : Next.js (App Router), Tailwind 4 et shadcn/ui (V01-03)
- Supabase local et scripts `db:*` (V01-04)
- Plan de contrôle (schéma `kairo` : communautés, églises, domaines, modules) et fonction publique du thème par domaine (V01-05)
- Territoires et réglages d'église (V01-06)
- Données de test fictives : Vases d'honneur Saint-Hyacinthe et une église de test ; compartiment des logos (V01-07)
- `getCell`, `getControlPlane` et `getCommunityByHost` dans `packages/core` (V01-08)
- Proxy qui reconnaît la communauté par son domaine ; pages « Adresse inconnue » et « Indisponible » (V01-09)
- Thème dynamique : couleurs et logo lus depuis la base, en variables CSS ; jetons de structure (V01-10)
- Références de la planche v1.6, skill `fidelite-maquette` et captures de l'application (V01-21)
- Délai maximal sur les appels à Supabase, réglable par `CONTROL_PLANE_TIMEOUT_MS` (V01-22)
- Traductions avec next-intl : français actif, anglais et espagnol prévus ; page « Page introuvable » (V01-11)
- Jetons de la marque Kaïro dans `packages/brand` (V01-12)
- Intégration continue GitHub Actions : installation, lint, types, tests, migrations ; contrôle des règles 10 et 14 (V01-13)
- Déploiement Vercel : aperçu par demande de fusion, migrations de préproduction par la CI (V01-14)
- Suivi des erreurs avec Sentry, région Europe (V01-15, décision 22)
- Fichiers du projet remis à jour : `.env.example`, guide des environnements, gabarits GitHub ; test qui garde le code, `.env.example` et le guide d'accord (V01-16)
- Thème de Vases d'honneur selon sa charte : variables de shadcn/ui reliées aux rôles du thème, polices de la communauté (`font-heading`, `font-body`) par une liste fermée, thème complet dans les données de test (V01-20)
- Page de connexion des fidèles, vide, aux couleurs de l'église ; tests de parcours Playwright (iPhone, Android, ordinateur) et premières captures de référence, dans la CI (V01-17)

### Corrigé
- Migrations de préproduction par la CI : cible distante et confirmation automatique (V01-14)

### Sécurité
- RLS activée sur toutes les tables du plan de contrôle, fermées par défaut (V01-05)
- `X-Robots-Tag: noindex, nofollow` sur toutes les réponses de `apps/web` (V01-09)
- Communauté de repli limitée à `localhost` en développement, communauté d'aperçu limitée aux adresses Vercel du déploiement (V01-09, V01-14)
- Sentry : aucune donnée personnelle par défaut ; cookies, en-têtes d'authentification, paramètres d'URL, courriels et numéros retirés avant l'envoi ; DSN d'une autre région refusé (V01-15)
- Aucune valeur de police venue de la base n'entre dans le CSS de la page : un mot d'une liste fermée, traduit par le code (V01-20)
- Aucun secret préfixé `NEXT_PUBLIC_`, aucun secret rempli dans `.env.example`, vérifié par un test (V01-16)
- Décision 19 vérifiée sur l'application lancée : `noindex` sur toute réponse, fichiers statiques compris ; la connexion ne montre rien de l'église au-delà de son nom et de son logo (V01-19)

<!--
Modèle pour chaque version :

## [0.1.0] - 2026-11-01 · Socle technique

### Ajouté
- …

### Modifié
- …

### Corrigé
- …

### Sécurité
- …
-->
