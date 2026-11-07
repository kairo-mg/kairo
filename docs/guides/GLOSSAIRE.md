# Glossaire : les mots de l'église et leurs noms dans le code

Utilisez toujours le même mot pour la même chose : en français dans l'interface et les documents, en anglais dans le code.

## Organisation

| Français (interface, cahier) | Code | Définition |
| --- | --- | --- |
| Kaïro | `kairo` | La plateforme. Avec tréma dans les textes, sans tréma dans les identifiants et les adresses |
| Communauté | `community` | Le client : un réseau d'églises (ex. Vases d'honneur) |
| Église | `church` | Une église locale de la communauté (ex. Saint-Hyacinthe) |
| Territoire | `territory` | Un nœud de l'arbre : mondial, continent, pays, région… |
| Cellule | `cell` | Une base de données régionale (au pilote : une seule, au Canada) |
| Plan de contrôle | `kairo` (schéma) | Les tables qui décrivent qui est qui et où vivent les données |
| Module | `module` | Une fonction activable par communauté (`donations`, `live`, `streak`…) |
| Réglages de l'église | `church_settings` | Seuils et choix propres à une église |
| Mode formation | `is_training` | Église fictive pour s'entraîner |

## Personnes

| Français | Code | Définition |
| --- | --- | --- |
| Personne, fidèle | `person` | Une identité unique dans la communauté |
| Appartenance | `membership` | Le lien entre une personne et une église |
| Église d'origine | `is_home_church` | L'église principale de la personne (une seule) |
| De passage | `visitor` (statut) / `is_visitor` (présence) | Membre d'une autre église Vases d'honneur, en visite |
| Statut | `membership.status` | `visitor`, `newcomer`, `assembly`, `member`, `child`, `transferred`, `left` |
| Nouveau venu | `newcomer` | Ses trois premiers mois |
| Assemblée | `assembly` | Fréquente l'église sans être membre officiel |
| Membre | `member` | Membre officiel, officialisé par le pasteur principal |
| Officialiser | `officialize` | Passer de `assembly` à `member` |
| Foyer | `household` | Un parent responsable et ses enfants |
| Enfant | `child` | Moins de 14 ans, sans compte, rattaché à un foyer |
| Passage à l'autonomie | `youth_autonomy` | Le jeune reçoit son propre compte |
| Archiver | `archive` (`archived_at`) | Sortir des listes en gardant l'historique |
| Supprimer (Loi 25) | `erase` | Effacer l'identité et anonymiser |
| Consentement | `consent` | Accord enregistré, avec la version du texte |

## Rôles

| Français | Code (`app_role`) |
| --- | --- |
| Super admin | `super_admin` |
| Pasteur (principal : `is_lead`) | `pastor` |
| Trésorier, gestionnaire | `treasurer` |
| Responsable de tribu | `tribe_leader` |
| Responsable de département | `dept_leader` |
| Équipe média | `media` |
| Accueil | `welcome` |
| Fidèle | `member` (rôle) |

Attention : `member` est à la fois un **rôle** (fidèle) et un **statut** (membre officiel). Dans le code, préfixez toujours : `role === 'member'` ou `status === 'member'`.

## Vie de l'église

| Français | Code | Définition |
| --- | --- | --- |
| Tribu | `tribe` | Groupe de suivi (une seule par personne) |
| Département | `department` | Groupe de service (Louange, Enfants…), plusieurs par personne |
| Adhésion | `group_member` | Appartenance à une tribu ou un département, avec validation |
| Culte, programme, événement | `service` | Un moment daté de l'agenda |
| Type de culte | `service_type` | Culte de célébration, réunion de prière… |
| Présence, pointage | `attendance` | Une personne présente à un culte |
| Pointer | `check_in` | Enregistrer une présence |
| Carte de membre (QR) | `member_card` | QR personnel pour le pointage par l'accueil |
| QR tournant | `rotating_qr` | Code qui change toutes les 30 s |
| Alerte d'absence | `absence_alert` | Prévient le responsable après N absences |
| Note confidentielle, note pastorale | `pastoral_note` | Visible par le pasteur principal, le responsable de la tribu et l'auteur (tant qu'il est responsable) |
| Dossier restreint | `restricted` | Notes d'une fiche archivée, pasteur principal seul |
| Délégation d'accès | `sensitive_access_grant` | Accès aux notes ou aux dons nominatifs accordé par le pasteur principal à une personne nommée |
| Conservation légale | `legal_hold` | Note gardée malgré une suppression, décision du pasteur principal |
| Visite, appel | `pastoral_visit` | Journal des visites et appels |
| Message, annonce | `message` | Communication à sens unique de l'église |
| Destinataires | `message_recipients` | Liste figée au moment de l'envoi |
| Audience | `audience` | Filtre déclaratif (groupe, statut, sexe, âge) |
| Direct | `live` | Diffusion sur les réseaux de l'église |
| Plateforme du direct | `live_platform` | Facebook, YouTube, TikTok, Instagram… |
| Agenda | `agenda` | Programmes de l'église |
| Verset du jour | `daily_verse` | Louis Segond 1910 |
| Série, lampe | `streak` | Semaines consécutives avec une présence |
| Pause | `streak_pause` | Période qui ne coupe pas la série |
| Badge | `badge_rule`, `badge_award` | Défini par l'église (2027) |
| Parcours | `journey` | Bilan privé de la personne dans « Moi » |
| Carte à partager | `share_card` | Image à partager par le téléphone |
| Don | `donation` | Montant, catégorie, mode, nominatif ou quête |
| Quête | `collection` (don sans `person_id`) | Total d'un culte par catégorie |
| Catégorie de don | `donation_category` | Dîme, offrande, mission… |
| Mode de paiement | `payment_method` | Espèces, chèque, Interac |
| Tableau de bord | `dashboard` | Indicateurs et graphiques |
| À faire | `todo` | Actions qui attendent les responsables |
| Journal d'audit | `audit_log` | Qui a fait quoi, quand, avant et après |
| Vertumètre (2027) | `vertumetre` | Auto-évaluation mensuelle, données sensibles |
| Écrire à l'église (2027) | `conversation` | Message privé d'un fidèle vers l'église |
| Stock (2027) | `inventory` | Objets, prêts, inventaire |

## Termes techniques

| Terme | Sens |
| --- | --- |
| RLS | Row Level Security : règles de la base qui filtrent chaque ligne selon la personne connectée |
| Migration | Fichier SQL qui modifie la structure de la base, versionné et rejoué partout |
| PWA | Application web installable sur l'écran d'accueil du téléphone |
| Server Action | Fonction serveur de Next.js appelée directement par un formulaire |
| CI | Intégration continue : les vérifications automatiques à chaque demande de fusion |
| Demande de fusion | Pull request : proposition d'intégrer une branche dans `main` |
| Préproduction | Copie de l'application avec des données fictives, pour vérifier avant la production |
| EFVP | Évaluation des facteurs relatifs à la vie privée (Loi 25) |
| LCAP | Loi canadienne anti-pourriel |
| `aal2` | Session validée par double authentification |
