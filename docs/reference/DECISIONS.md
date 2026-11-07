# Décisions d'architecture (résumé)

Résumé des 18 décisions du document **Kaïro · Décisions d'architecture v2.0** (24 octobre 2026). Le document complet fait foi ; ce résumé sert de mémo pendant le développement, et à Claude Code.

**Règle** : une décision n'est jamais effacée ni renumérotée. Une décision remplacée est marquée « remplacée par n° X ». Les nouvelles décisions prises pendant le développement s'ajoutent à la fin (19, 20…), avec le même format, puis sont reportées dans le document d'architecture à sa prochaine version.

## Plateforme et données

| N° | Décision | Ce que ça change dans le code |
| --- | --- | --- |
| 1 | **Un seul code pour toutes les communautés** | Une nouvelle communauté est une ligne en base. Jamais de `if (communaute === …)` |
| 2 | **Plan de contrôle séparé du plan de données** | Schéma `kairo` (communautés, domaines, modules, églises, cellules) ; `getCell(church)` est le seul chemin vers une base |
| 3 | **Base partagée par défaut, cellules régionales au besoin** | `community_id` et `church_id` sur chaque table, RLS, UUID partout, tests d'isolation. Une base par région seulement si une loi l'exige |

## Domaines et personnalisation

| N° | Décision | Ce que ça change dans le code |
| --- | --- | --- |
| 4 | **Un domaine par communauté, des espaces par chemin** | Middleware `host` → communauté ; `/admin` pour l'administration ; `/c/<eglise>` pour le QR ; `console.kairo.app` en 2027 |
| 5 | **Personnaliser par configuration, jamais par copie** | Réglage → module activable → intégration. Thème en variables CSS depuis la base. Module vérifié dans l'interface, le serveur et la RLS. Composants partagés dans `packages/ui` |

## Courriels et mobile

| N° | Décision | Ce que ça change dans le code |
| --- | --- | --- |
| 6 | **Un service d'envoi (Resend), au nom de chaque communauté** | Crochet d'envoi Supabase Auth, gabarits par communauté et par langue ; flux séparé pour les annonces ; SPF, DKIM, DMARC |
| 7 | **Une application en marque blanche, plusieurs publications** | Pilote en PWA ; Expo en 2027 avec un dossier par marque ; thème, textes et types dans des paquets partagés dès maintenant |

## Sur mesure, coûts et comptes

| N° | Décision | Ce que ça change dans le code |
| --- | --- | --- |
| 8 | **Trois types de frais, toujours présentés séparément** | Hébergement mesuré par communauté grâce à `community_id` |
| 9 | **Comptes fournisseurs au nom de Kaïro** | Supabase, Vercel, Resend, domaine au nom de Kaïro ; l'église rembourse les coûts réels |
| 10 | **Une demande sur mesure devient un module isolé** | Dossier `modules/<nom>`, désactivé par défaut, tables à part, tests « les autres ne voient rien » |
| 11 | **Modèle Shopify : un compte par fournisseur, une facture par communauté** | `billing_accounts` (vide au pilote) ; écran « Abonnement et facturation » |

## Modules de la version 2.0 (après les retours du pasteur du 23 octobre)

| N° | Décision | Ce que ça change dans le code |
| --- | --- | --- |
| 12 | **Le statut vit sur l'appartenance, avec son historique** | `memberships.status` ; `membership_status_history` ; passage automatique à 90 jours (pg_cron) ; officialisation vérifiée côté serveur |
| 13 | **Messages à sens unique, audience calculée puis figée** | `messages.audience` (JSON validé par Zod) ; `message_recipients` figé à l'envoi ; file d'envoi par lots ; mineurs exclus des filtres adultes |
| 14 | **Écrire à l'église : conversations privées (début 2027)** | `conversations` ; fidèle, destinataire et pasteur principal ; second responsable pour un mineur ; aucune messagerie entre membres |
| 15 | **Vertumètre : données sensibles isolées (début 2027)** | Tables séparées ; RLS propriétaire ; agrégats seulement au-delà de 10 réponses ; note chiffrée ; EFVP avant activation |
| 16 | **Archiver n'est pas supprimer ; la suppression anonymise** | `archived_at`, `restricted`, `legal_hold`, `erase_after` ; job d'effacement ; procédure journalisée |
| 17 | **Série et badges calculés depuis les présences, sans classement** | Fonction `streak()` sans stockage ; `streak_pauses` ; `badge_rules` à liste fermée ; aucun badge lié aux dons |
| 18 | **Photo, carte à partager et partage : rien ne sort sans le geste de la personne** | Storage privé et URL signées ; carte dessinée en canvas ; Web Share API ; pas d'API Meta ni WhatsApp |

## Décisions prises pendant le développement

*Format : numéro · titre · date · décision · pourquoi · conséquences · à revoir quand.*

| N° | Date | Décision | Pourquoi |
| --- | --- | --- | --- |
| 19 | 26 oct. 2026 | **Seul le site vitrine est public ; tout le reste s'ouvre par invitation.** `kairo.app` (vitrine) est indexé. L'espace fidèle, l'administration des églises et la console envoient `X-Robots-Tag: noindex, nofollow` et ne sont jamais liés depuis la vitrine. Aucune inscription libre : Kaïro invite le premier super admin de chaque église, qui invite ses responsables ; les fidèles entrent par le QR tournant ou un lien personnel ; un code fixe imprimé n'ouvre pas de compte sans validation par l'accueil. **Un seul QR pour les fidèles** : le QR tournant du culte sert à l'inscription et à la présence ; la présence d'un nouveau venu est enregistrée à la fin de son inscription (culte retenu 20 min dans un cookie signé), sans second scan. | Ne pas exposer l'existence des églises ni de leurs membres ; empêcher qu'une photo de QR partagée suffise à s'inscrire ; ne pas faire passer chaque changement de responsable par Kaïro. Conséquences : vitrine en 1.3.0 (exigée par les stores avant 2.0.0), console non indexée dès 1.1.0. À reporter dans l'architecture v2.1. |
| 20 | 26 oct. 2026 | **La console pilote la plateforme sans jamais lire les données des fidèles.** Application séparée `apps/console` sur `console.kairo.app`. L'équipe Kaïro (`kairo.staff`, rôles `owner`, `operator`, `support`) est authentifiée par Supabase Auth avec double authentification obligatoire. Ses droits RLS couvrent le schéma `kairo` seulement ; aucune politique des tables de fidèles ne la mentionne. Les opérations qui touchent le plan de données passent par des fonctions `SECURITY DEFINER` dédiées et journalisées. La console n'utilise pas la clé secrète Supabase pour lire des données ; ses seuls secrets sont les jetons d'API de Vercel et de Supabase Management. L'aide à une église passe par un accès de soutien accepté par son super admin, en lecture seule, limité dans le temps et journalisé. | Engagement du cahier (12.5) ; la console « a les clés de tout » (risques de l'architecture) ; permet de confier la console à une autre équipe sans lui ouvrir les données. Conséquences : versions 1.1.0, 1.3.0, 1.4.0 ; tests « l'équipe lit zéro fiche ». À reporter dans l'architecture v2.1. |
| 21 | 6 nov. 2026 | **L'église règle ses données et ses accès ; seul le pasteur principal ouvre l'accès aux données les plus sensibles.** (1) *Thème* : couleurs de la charte (valeurs web), validées oralement par le pasteur (trace écrite demandée avant le 13 décembre) ; logo de la maquette en attendant le vrai, stocké comme le vrai : fichier dans le compartiment Storage public `branding`, chemin dans `communities.logo_path`, rien en dur dans le code. Aucune politique `select` sur `storage.objects` pour `anon` ni `authenticated` : le public lit le logo par son adresse mais ne peut pas lister les fichiers, donc ni les identifiants des communautés (décision 19). (2) *Données de test* toujours fictives : Tribu 1, Tribu 2 et Tribu 3 ; départements « Chantres (fictif) », « Communication (fictif) » et « Assainissement (fictif) » avec des responsables fictifs ; catégories de dons Dîme, Offrande, Missions et Construction ; liens du direct vides, saisis au lancement. (3) *Où ça se modifie* : tribus, départements, catégories de dons, liens du direct et durée de conservation se modifient dans l'administration de l'église (`/admin`, réglages), par l'église, jamais dans la console (décision 20). (4) *Conservation des notes* : `church_settings.notes_retention_years`, 5 par défaut, de 1 à 10, modifiable par le pasteur principal seulement ; la nouvelle durée ne s'applique qu'aux archivages futurs. (5) *Accès par défaut* : notes pastorales = pasteur principal, responsable de **tribu** pour sa tribu, auteur tant qu'il garde un rôle de responsable ; dons nominatifs = trésorier. Le super admin, le pasteur adjoint et le responsable de département n'y ont pas accès. Seul le pasteur principal accorde ou retire l'accès d'une personne nommée (table `sensitive_access_grants`, portée : toute l'église, `expires_at` facultatif) ; le super admin ne peut jamais se l'accorder ; chaque accord exige `aal2`, est journalisé dans `audit_log` et la personne en est avisée (courriel en 0.5.0, dans l'application en 0.6.0). (6) *Prévention* : seul le pasteur principal attribue ou retire les rôles `pastor`, `treasurer`, `tribe_leader` et `is_lead` ; le super admin peut inviter la personne ou proposer le rôle, pas le donner. Une invitation ne donne jamais de rôle sensible. Le premier pasteur principal est désigné à l'ouverture de l'église par une fonction `SECURITY DEFINER` journalisée (décision 20) ; ensuite seul le pasteur principal en place transfère `is_lead`. Chaque changement est journalisé et notifié au pasteur principal et à la personne, avec `aal2`. | Les couleurs et le logo sont ceux d'un client : ils vivent dans la base, jamais dans le code (décision 5). « Le super admin n'a pas accès » ne vaut que s'il ne peut pas se donner un rôle, ni en donner un à un second compte : sinon il invite un compte, le nomme responsable de tribu et lit les notes de cette tribu. Écart avec le cahier (sections 3 et 8) : à reporter dans le cahier v1.8. Conséquences : V02-14 réécrite (6 h au lieu de 3 h), V03-14 détaillée, V05-16 et V05-17 ajoutées (+8 h), colonne `pastor_can_see_named_donations` supprimée du modèle, tests « refusé » dans les fiches 0.2.0, 0.5.0 et 0.7.0. À revoir au bilan du pilote. |
