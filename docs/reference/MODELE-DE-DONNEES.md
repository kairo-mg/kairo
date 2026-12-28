# Modèle de données

Toutes les tables du pilote et celles préparées pour 2027, avec leurs colonnes clés, la version qui les crée et leurs lecteurs. Source : architecture v2.0, annexe C, et décisions 2, 12 à 18.

**Règles communes** (sauf plan de contrôle) : `id uuid` (clé primaire), `community_id`, `church_id`, `created_at`, RLS activée, index sur les clés étrangères, déclencheur d'audit sur les tables métier. Les colonnes listées ci-dessous s'ajoutent à celles-là. Les noms précis peuvent évoluer pendant le développement : la **migration** fait foi, et ce document est mis à jour dans la même demande de fusion.

## Schéma `kairo` · plan de contrôle (0.1.0)

| Table | Colonnes clés | Notes |
| --- | --- | --- |
| `communities` | `slug`, `name`, `status` (`active`, `suspended`, `archived`), `logo_path`, `primary_color` (`#rrggbb`), `theme jsonb`, `default_locale`, `plan`, `archived_at` | Le client. `theme` : dix-huit rôles de couleur facultatifs (`brand-primary`, `brand-primary-light`, `brand-primary-dark`, `brand-secondary`, `surface`, `surface-muted`, `text-body`, `text-strong`, `success`, `danger`, `info`, `warning`, `accent-1` à `accent-6`), valeurs `#rrggbb` seulement. Les clés sont **exactement** les noms des variables CSS. `primary_color` est la source unique de `brand-primary` : la base refuse les deux à la fois |
| `community_domains` | `community_id`, `host` (unique, en minuscules, sans port), `is_primary` (un seul par communauté), `dns_status` (`pending`, `verified`, `failed`) | Domaine → communauté |
| `community_modules` | `id` (pour le journal, V03-13), `community_id`, `module_key` (liste de `public.module_keys()`), `enabled`, `settings jsonb` · clé primaire (`community_id`, `module_key`) ; écrite par `set_church_module` | Membres de l'église, par `church_modules` |
| `cells` | `region` (unique), `label` | Une seule ligne au pilote : `ca-central`, insérée par la migration. Aucune adresse de base ici (variables d'environnement) |
| `churches` | `community_id`, `territory_id`, `cell_id`, `slug` (unique par communauté), `name`, `city`, `country`, `locale`, `timezone`, `currency`, `is_training`, `archived_at` | Église locale. `timezone` et `currency` sans valeur par défaut. `territory_id` reçoit sa clé étrangère avec V01-06 |
| `billing_accounts` | `community_id`, `currency`, `payment_method` | **P** · vide au pilote |
| `provisioning_jobs` | `kind`, `status`, `steps jsonb` | **P** · vide au pilote |

**Accès.** Le schéma `kairo` n'est jamais exposé à l'API et aucun rôle de l'API n'y a de droit. La RLS est activée sur chaque table, sans politique. La seule lecture publique est la fonction `public.get_community_theme(host)` (`SECURITY DEFINER`, `search_path` vide) : elle renvoie `id`, `slug`, `name`, `logo_path`, `primary_color`, `default_locale` et `theme` d'une communauté **active**, et rien pour un domaine inconnu, suspendu ou archivé. Les autres rôles de couleur du thème viendront avec V01-10 et V01-20.

## Organisation (0.1.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `territories` | `parent_id`, `name`, `level` | Administration ; supervision en 2027 |
| `church_settings` | `absence_threshold`, `membership_requirements jsonb` (clés exigées parmi `integration`, `baptism`, `commitment`, `tribe`, V05-08), `dept_join_policy`, `notes_retention_years` (5 par défaut, de 1 à 10, modifiable par le pasteur principal seulement : déclencheur `guard_notes_retention`, V03-14), `streak jsonb`, `youth_autonomy_age` | Administration de l'église |

## Personnes et accès (0.2.0, 0.3.0)

| Table | Colonnes clés | Version | Lecteurs |
| --- | --- | --- | --- |
| `persons` | **`community_id` seulement, pas de `church_id`** (exception à la règle 1, comme `territories` : une personne a une identité dans la communauté et une appartenance par église). `user_id` (nul pour un enfant ; mis à nul si le compte est supprimé ; une fiche par compte et par communauté), `first_name`, `last_name`, `sex` (`male`, `female`), `birth_date`, `email` (en minuscules), `phone`, `locale`, `anonymized_at` (suppression Loi 25, V05-11 : la fiche est alors « Personne anonyme », sans coordonnées ni compte) · *plus tard* : `photo_path`, `photo_visibility` | 0.2.0 | La personne ; responsables de son périmètre ; pasteur |
| `memberships` | `person_id`, `status` (`membership_status`), `is_home_church` (une seule active par personne), `joined_at`, `consent_version` et `consent_at` (ensemble ou pas du tout), `consent_by_person_id` (le parent qui a consenti pour un enfant, V03-05), `heard_from` (comment la personne a connu l'église : `friend`, `family`, `social`, `passing_by`, `event`, `other` ; 0.3.0), `archived_at` ; une appartenance active par personne et par église · carte personnelle émise par `issue_member_card` (V03-07 : empreinte dans `member_cards`, jamais le jeton en base) · `email_announcements` et `email_announcements_changed_at` (consentement aux courriels d'annonces, par église, V06-08) | 0.2.0 | Idem |
| `membership_status_history` | `membership_id`, `old_status` (nul à l'arrivée), `new_status`, `changed_by_person_id` (nul pour un job), `reason` (`initial`, `registration`, `manual`, `newcomer_90_days`, `officialisation`, `archive`, `restore`, `adult_18`), `changed_at` ; écrite **seulement** par un déclencheur sur `memberships` (V05-06) | 0.5.0 | La personne, le parent pour son enfant ; `in_scope` (pasteur, super admin, responsable de sa tribu ou de son département) ; pas l'accueil |
| `membership_steps` | `membership_id`, `step_key` (`integration`, `baptism`, `commitment` ; « tribu » se constate), `completed_on`, `recorded_by_person_id`, `archived_at` (décocher archive) ; une étape active par personne (V05-09) | 0.5.0 | Idem `membership_status_history` |
| `member_roles` | `membership_id`, `role` (`app_role`), `scope_type` (`church` sans `scope_id`, `tribe` ou `department` avec), `scope_id` (clé étrangère avec les tribus et départements, 0.3.0), `is_lead` (seulement `pastor` sur toute l'église ; un seul actif par église), `granted_at`, `archived_at` (règle 5 : un rôle retiré est archivé) | 0.2.0 | Super admin ; la personne (ses rôles) |
| `invitations` | `email`, `role`, `scope_id`, `token_hash`, `expires_at`, `used_at`, `invited_by` | 0.2.0 | Super admin |
| `member_invitations` | `email`, `token_hash` (SHA-256 seulement), `requires_approval`, `approved_at`, `approved_by_person_id`, `membership_id`, `invited_by_person_id`, `expires_at` (72 h au plus), `used_at`, `revoked_at` ; nouvelle invitation = révocation de l'ancienne en attente | 0.3.0 | Accueil, pasteur et super admin de l'église, aal2 ; lien lu par une fonction serveur minimale |
| `member_cards` | `membership_id`, `token_hash` (SHA-256 du jeton opaque de 256 bits), `revoked_at` ; une seule carte active par appartenance ; réémettre révoque l'ancienne | 0.3.0 | Aucune lecture directe ; émission par `issue_member_card` (accueil, pasteur, super admin, aal2), audit masqué |
| `mfa_recovery_codes` | `user_id`, `code_hash`, `used_at`, `replaced_at` · **sans `community_id`** (un code appartient au compte, comme `auth.users`) ; empreintes seulement | 0.2.0 | Personne (fonctions seulement) |
| `login_attempts` | `email_hash` (SHA-256 du courriel), `kind` (`password`, `email_code`, `totp`), `failed_at`, `cleared_at` · **sans `community_id`** (V02-17) | 0.2.0 | Personne (clé secrète, fonctions seulement) |
| `lockout_alerts` | `email_hash`, `community_id`, `sent_at` · une alerte de blocage par compte, communauté et heure (V02-11) | 0.2.0 | Personne (clé secrète, fonctions seulement) |
| `households` | `responsible_person_id` (un foyer actif par responsable et par église), `archived_at` | 0.3.0 | Parent ; pasteur ; super admin (accueil : projection des noms pour le pointage) |
| `household_members` | `household_id`, `person_id`, `relation` (`responsible`, `child`), `parental_consent_at` (obligatoire pour un enfant), `archived_at` | 0.3.0 | Idem |
| `transfers` | `person_id`, `from_church_id`, `to_church_id`, `status` | **P** · 2027 | — |
| `role_proposals` | `community_id`, `church_id`, `membership_id`, `role` (sensible seulement), `scope_type`, `scope_id`, `proposed_by_person_id`, `status` (`pending`, `confirmed`, `rejected`), `decided_by_person_id`, `decided_at` · écrite par les fonctions seulement (V02-14) | 0.2.0 | Super admin et pasteur principal de l'église |

## Groupes (0.3.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `tribes` | `community_id`, `church_id`, `name` (unique parmi les actifs), `description`, `archived_at` · écrite par les fonctions seulement (V03-10) | Tous les membres de l'église |
| `departments` | Idem | Tous les membres de l'église |
| `group_members` | `membership_id`, `group_type` (`tribe`, `department`), `group_id` (vérifié par déclencheur : même église, non archivé), `status` (`pending`, `active`, `left`, `rejected` depuis V03-11), `requested_at`, `decided_by_person_id`, `decided_at` · une seule tribu active par personne | La personne ; responsable de son groupe ; pasteur, super admin |

## Présences (0.4.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `service_types` | `name`, `archived_at` | Membres de l’église, module Présences ou Agenda actif |
| `service_schedules` | `service_type_id`, `title`, `local_start` (heure civile), `duration_minutes`, `audience`, `audience_id`, `recurrence_rule`, `location`, `archived_at` | Pasteur et super admin avec `aal2`, module Présences ou Agenda actif |
| `services` | `service_type_id`, `title`, `starts_at`, `ends_at`, `audience`, `audience_id`, `recurrence_rule`, `location`, `schedule_id`, `occurrence_at`, `archived_at` | Selon l’audience ; accueil, pasteur, super admin avec `aal2` |
| `attendances` | `service_id`, `person_id`, `method`, `is_visitor`, `recorded_by`, `recorded_at`, `client_id`, `archived_at` · **unique** (`service_id`, `person_id`) et (`church_id`, `client_id`) | La personne et le responsable de son foyer ; responsable de sa tribu ; pasteur, super admin et accueil avec `aal2` ; module Présences actif |

## Suivi et statuts (0.5.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `sensitive_access_grants` | `grantee_membership_id`, `scope` (`pastoral_notes`, `named_donations`), `granted_by`, `granted_at`, `expires_at`, `revoked_at`, `revoked_by`, `reason` · jamais supprimée ni modifiée, seulement révoquée | Pasteur principal seulement |
| `church_trusted_contacts` | `membership_id` (un membre de l'église), `note`, `added_by` (opérateur Kaïro), `archived_at`, `archived_by` · au moins deux actifs pour une demande de remplacement d'urgence (R8, décision 37) | Personne dans l'application ; clé secrète par fonctions |
| `emergency_replacements` | `role` (`principal_pastor`, `super_admin`), `outgoing_role_id`, `incoming_person_id`, `reason`, `requested_by`, `requested_at`, `effective_after` (72 h au moins), `confirmed_contact_id`, `confirmed_channel` (`telephone`, `en_personne`, `visio`), `confirmed_by` (autre opérateur), `applied_*`, `new_role_id`, `cancelled_*` · une seule en cours par église et rôle, jamais effacée | Personne dans l'application ; clé secrète par fonctions |
| `absence_alerts` | `membership_id`, `for_person_id`, `weeks_absent`, `status` (`open`, `done`), `created_for_date` | Responsable concerné ; pasteur |
| `absence_notices` | `person_id`, `starts_on`, `ends_on`, `kind` (`absence`, `travel`) | La personne ; son responsable |
| `pastoral_notes` | `membership_id`, `author_person_id`, `body`, `restricted`, `legal_hold`, `erase_after` | **Via `read_pastoral_notes()` seulement**, journalisé, `aal2` |
| `pastoral_visits` | `membership_id`, `author_person_id`, `kind` (`visit`, `call`), `happened_on`, `summary`, `follow_up` | Responsable concerné ; pasteur |

## Espace fidèle (0.6.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `daily_verses` | `day_of_year` (1 à 366, année bissextile), `locale`, `reference`, `text` ; **sans `community_id`** : contenu commun à toutes les églises (Louis Segond 1910) ; lecture par tout compte connecté, aucune écriture | 0.6.0 | Tous les comptes connectés |
| `messages` | `author_person_id`, `title`, `body`, `audience jsonb` (validée par Zod : cible et filtres), `channels` (`app`, `email`, `push`), `show_on_home`, `status` (`draft`, `sent`), `sent_at`, `archived_at` (V06-05) | Auteur ; destinataires (messages envoyés seulement) |
| `message_recipients` | `message_id`, `person_id`, `push_status`, `email_status` (`pending`, `sending`, `sent`, `failed`, `skipped`), `email_attempts`, `email_claimed_at`, `email_sent_at`, `read_at` ; liste figée à l'envoi par `send_message` (V06-05, V06-07), complétée à l'arrivée d'une personne par les annonces de l'accueil à toute l'église en cours (`private.add_current_announcements`, décision 13) ; la file des courriels par `claim_message_emails` et `finish_message_emails` (clé secrète seulement) | La personne ; auteur (statuts) |
| `notifications` | `person_id`, `kind` (`absence_alert`, `message`, `live`, `birthday`, `access_notice`, `role_notice`), la source : `absence_alert_id`, `message_id`, `live_session_id`, `birthday_membership_id` + `birthday_on`, `access_grant_id` ou `member_role_id` + `notice_action` (le texte se construit à l'affichage), `read_at` (V06-04, V06-10, V06-12, V06-18) | La personne |
| `push_subscriptions` | `person_id`, `endpoint` (https, unique : un appareil n'a qu'une personne), `p256dh`, `auth`, `created_at` ; dix au plus par personne ; écritures par `save_push_subscription`, `remove_push_subscription` ; supprimé si le service le déclare expiré (V06-18) | La personne |
| `notification_preferences` | `person_id` (une ligne par église), `announcements`, `groups`, `live`, `alerts`, `quiet_hours`, `quiet_start`, `quiet_end` (fuseau de l'église), `live_during_quiet` ; sans ligne, les valeurs par défaut ; écriture par `set_my_notification_preferences` (V06-18) | La personne |
| `push_deliveries` | `notification_id` (une par notification, par déclencheur), `status` (`pending`, `sending`, `sent`, `skipped`, `failed`), `attempts`, `not_before` (fin des heures calmes), `claimed_at` ; file par `claim_push_deliveries` et `finish_push_deliveries` (clé secrète seulement), réveillée par `pg_cron` + `pg_net` (V06-18) | Personne (fonctions de la file seulement) |
| `live_platforms` | `name`, `url` (https seulement), `position`, `archived_at` (retirée, jamais effacée) ; vides au départ, saisies par l'église (V06-11, décision 21) ; écritures par `save_live_platform`, `archive_live_platform` (média, pasteur, super admin, aal2, module Direct) | Fidèles de l'église (liens actifs) ; média, pasteur, super admin (gestion) |
| `live_sessions` | `started_by`, `started_at`, `ended_at`, `ended_by`, `platform_ids` ; une seule séance ouverte par église ; « en direct » pendant 6 heures au plus ; `start_live` (notification à chaque fidèle qui a un compte), `end_live`, `current_live_session` (V06-11, V06-12) | Fidèles de l'église (module Direct) |
| `calendar_feeds` | `person_id`, `token_hash`, `revoked_at` | La personne |
| `saved_items` | `person_id`, `item_type`, `item_id` | La personne |
| `streak_pauses` | `person_id`, `starts_on`, `ends_on`, `archived_at` (lot 25 : lue par son titulaire, écrite par `pause_my_streak` et `resume_my_streak`) | La personne |
| `badge_rules` | `name`, `icon` (liste fermée), `message`, `condition_type` (liste fermée, aucune liée aux dons), `threshold`, `manual`, `archived_at` (lot 25) | **P** · écrans en 1.5.0 |
| `badge_awards` | `badge_rule_id`, `person_id` (unique ensemble), `awarded_at`, `awarded_by`, `archived_at` (lot 25) | **P** · écrans en 1.5.0 |
| `feedback` | `person_id`, `page`, `message` | Équipe Kaïro |
| Storage `profile-photos` | Compartiment **privé**, URL signées courtes | Selon `photo_visibility` |

## Dons et pilotage (0.7.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `donation_categories` | `name` (unique dans l'église), `position`, `archived_at` (lot 28) | Trésorier, pasteur, super admin (lecture et réglage) |
| `payment_methods` | `name` (unique dans l'église), `position`, `archived_at` (lot 28) | Trésorier, pasteur, super admin (lecture et réglage) |
| `donations` | `service_id`, `category_id`, `payment_method_id`, `amount_cents`, `currency`, `donated_on`, `person_id` (nul = quête), `recorded_by`, `archived_at` | Trésorier ; pasteur (totaux) ; voir [SECURITE-RLS](../guides/SECURITE-RLS.md) |
| `exports` | `kind`, `filters jsonb`, `exported_by`, `exported_at` | Super admin |
| Vues `dashboard_*` | Agrégats par semaine, mois, tribu, catégorie · `security_invoker` | Pasteur ; trésorier (dons) |
| `monthly_reports` | `month`, `figures jsonb`, `closed_at` | **P** · 1.2.0 |

## Transversal (0.2.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `audit_log` | `community_id`, `church_id` (nul pour une ligne de communauté), `actor_user_id`, `actor_person_id`, `actor_db_role`, `table_name`, `row_id`, `action` (`insert`, `update`, `archive`, `delete`, `read_sensitive`), `before jsonb`, `after jsonb`, `masked` (tables sensibles : noms des colonnes seulement), `at` · **aucune modification possible**, pas même par `service_role` ni le propriétaire | Super admin de l'église, lecture seule |

## Console Kaïro (1.1.0, 1.3.0, 1.4.0) · schéma `kairo`

| Table | Colonnes clés | Version | Lecteurs |
| --- | --- | --- | --- |
| `kairo.staff` | `user_id`, `role` (`owner`, `operator`, `support`), `created_by`, `disabled_at` | 1.1.0 | Équipe Kaïro |
| `kairo.platform_log` | `actor_staff_id`, `action`, `target_type`, `target_id`, `before`, `after`, `at` · non modifiable | 1.1.0 | Équipe Kaïro |
| `kairo.provisioning_jobs` | `kind`, `status`, `steps jsonb`, `created_by` | 1.1.0 | Équipe Kaïro |
| `kairo.module_testers` | `community_id`, `module_key`, `person_id` | 1.3.0 | Équipe Kaïro (identifiant seulement, sans fiche) |
| `kairo.support_grants` | `church_id`, `staff_id`, `reason`, `granted_by`, `expires_at`, `ended_at` | 1.3.0 | Équipe Kaïro ; super admin de l'église |
| `kairo.restore_tests` | `tested_on`, `backup_ref`, `duration_minutes`, `result`, `by` | 1.3.0 | Équipe Kaïro |
| `kairo.plans` | `key`, `name`, `unit`, `price_cents`, `currency`, `interval`, `version` | 1.4.0 | Équipe Kaïro |
| `kairo.provider_costs` | `month`, `provider`, `amount_cents`, `currency`, `fx_rate`, `fx_date`, `invoice_path` | 1.4.0 | Équipe Kaïro |
| `kairo.invoices` | `billing_account_id`, `month`, `hosting_cents`, `service_cents`, `taxes`, `status`, `stripe_invoice_id` | 1.4.0 | Équipe Kaïro ; super admin et trésorier de la communauté |
| `kairo.stripe_events` | `stripe_event_id` (unique), `type`, `processed_at` | 1.4.0 | Équipe Kaïro |
| `community_modules` (ajouts) | `rollout` (`off`, `testers`, `community`), `kill_switch` | 1.3.0 | — |

## Administration complète (1.2.0)

| Table | Colonnes clés | Lecteurs |
| --- | --- | --- |
| `donations` (ajouts) | `status` (`pending`, `validated`), `validated_by` | Trésorier ; pasteur (totaux) |
| `donation_periods` | `month`, `closed_at`, `closed_by`, `reopened_reason` | Trésorier ; super admin |
| `monthly_reports` | `month`, `figures jsonb`, `validated_by`, `closed_at` | Pasteur ; communauté ; supervision (2.1.0) |
| `tax_receipts` | `person_id`, `year`, `number` (unique), `amount_cents`, `issued_at`, `cancelled_at` | Trésorier ; la personne |

## Préparées pour 2027 (créées vides ou plus tard)

| Table | Version prévue | Décision |
| --- | --- | --- |
| `conversations`, `conversation_messages` | 1.2.0 | 14 |
| `vertumetre_entries`, `vertumetre_shares` | 1.2.0 | 15 |
| `inventory_items`, `inventory_movements` | 1.6.0 (tables **P** au pilote, cahier 2) | — |
| `transfers` | 2.1.0 | — |

## Liens principaux

```
communities ─┬─ community_domains
             ├─ community_modules
             └─ churches ─┬─ church_settings
                          ├─ tribes, departments ── group_members ──┐
                          ├─ services ── attendances ───────────┐   │
                          └─ memberships ─┬─ member_roles       │   │
                                          ├─ pastoral_notes     │   │
                                          ├─ status_history     │   │
persons ──────────────────────────────────┘ (une personne,      │   │
   │                                         plusieurs églises) │   │
   ├─ households ── household_members                           │   │
   ├─ attendances ◄─────────────────────────────────────────────┘   │
   └─ group_members (via memberships) ◄─────────────────────────────┘
```

## Invitations et accueil (lot 6b, V03-06 et V03-07)

- `create_welcome_membership` : fiche sans compte, courriel ni téléphone ; l'accueil atteste le consentement `v1` de la personne présente. Statut `newcomer`, aucun rôle administratif. L'identité et le consentement sont journalisés par les déclencheurs existants.
- `submit_member_invitation` (serveur seulement) consomme le lien et crée la fiche consentie sans compte, dans une transaction. Le courriel vient de l'invitation, jamais du formulaire. Si une fiche porte déjà ce courriel dans la communauté, aucune nouvelle fiche n'est créée.
- Si `requires_approval`, l'accueil examine la fiche puis appelle `review_member_invitation`. Le serveur n'obtient les données d'activation qu'après cette validation (`member_invitation_activation`), puis crée ou réutilise le compte Auth. `attach_invited_user` vérifie le courriel du compte et ne remplace jamais une identité existante.
- Les tables d'invitations et de cartes ont une RLS et des droits explicites ; aucune écriture directe. Leur audit est masqué pour garder les empreintes hors du journal. La carte est destinée au pointage (0.4.0), jamais à l'authentification.


## Cultes et présences (lot 7)

- `save_service_type`, `archive_service_type`, `save_service`, `archive_service` : écritures réservées au pasteur et au super admin avec `aal2`. Aucun droit d’écriture directe pour `authenticated`. Chaque nouvelle table a RLS, `GRANT SELECT` explicite et audit. Les publics de groupe sont vérifiés dans la même église.
- `service_schedules` garde l’heure locale de la série ; `generate_service_occurrences` matérialise 56 jours, au moment de la création puis chaque jour à 03:15 UTC (`pg_cron`, propriétaire seulement). La conversion utilise le fuseau de l’église. Une heure inexistante au printemps est ignorée ; une heure répétée en automne produit une seule occurrence selon PostgreSQL. Un jour absent du mois (31 février) est ignoré.
- Modifier un culte ne modifie que cette occurrence. Archiver une occurrence ne la fait pas recréer ; arrêter une série archive ses occurrences futures et conserve l’historique. Les types utilisés par une série active ne s’archivent pas.
- `record_attendance` : pointage manuel par accueil, pasteur, super admin ou responsable pour sa tribu. Les méthodes de scan ne sont jamais acceptées sur cette RPC de session. `record_proven_attendance` est réservé au serveur : soi-même ou un enfant de son foyer, scan strictement inférieur à vingt minutes, culte de −1 h à +3 h. Le statut visiteur est calculé dans la base.
- `register_newcomer_with_attendance` crée la fiche consentie, le foyer et les présences dans une transaction. Seuls les enfants explicitement cochés sont pointés. Sans preuve, hors fenêtre ou module inactif, la fiche est créée sans présence. Le chemin historique `register_newcomer` délègue à cette même implémentation sans preuve ; les invitations ne pointent jamais une présence.
- L’entrée conserve un cookie signé de vingt minutes. Un formulaire déjà ouvert depuis un QR de culte peut recevoir une continuation signée distincte d’une heure (accord de Melki) ; elle garde l’heure du scan initial et ne renouvelle pas la preuve physique. La continuation est retirée après l’inscription ; la marque d’entrée « utilisée » garde la page de bienvenue ouverte sans permettre de nouvel envoi. Le message par courriel reste identique pour une adresse nouvelle ou connue.
- Les modules restent réglés par communauté, comme avant ce lot ; le choix communauté/église, le report des tâches S et les champs de fiche visibles par l’accueil restent à décider.

## Confirmation du scan (lot 8)

- `scanned_service` ne renvoie que le nom de l’église, le titre et l’horaire local du culte, le statut visiteur et la présence déjà enregistrée de la personne désignée par son compte Auth. Communauté, slug, module et fenêtre du culte sont contrôlés.
- `confirm_scanned_attendance` retrouve cette même personne et délègue à `record_proven_attendance` ; audit et unicité restent en place. Les deux RPC sont réservées à `service_role` et appelées uniquement après vérification serveur du cookie HMAC et de la session. Aucun nouveau droit de lecture ou d’écriture directe pour le navigateur.

## Pointage familial et accueil (lot 9)

- `scanned_children` renvoie les noms des enfants actifs du parent connecté, dans l’église scannée ; `confirm_scanned_family` valide toute la sélection et pointe le parent et les enfants dans une seule transaction, avec la preuve physique existante de vingt minutes. Ces fonctions sont réservées au serveur.
- `record_member_card_attendance` exige accueil, pasteur ou super admin avec `aal2`, un module actif et un culte dans sa fenêtre ; seule l’empreinte du jeton est comparée. Une carte révoquée ne pointe pas. Une carte de la même communauté peut pointer une personne de passage dans l’église visitée. La carte n’authentifie jamais son titulaire.
- Décision de Melki : l’accueil ne lit plus les lignes complètes des tiers dans `persons`, `memberships`, `households`, `household_members` ou leurs adhésions de groupe. Les droits personnels et ceux des autres rôles restent indépendants. `welcome_directory` projette seulement identifiants techniques, noms et contacts ; `checkin_household` fournit les noms du foyer et l’indicateur opérationnel « déjà présent », jamais une naissance.
- `checkin_services` utilise l’heure SQL pour sélectionner les cultes accessibles ; `record_checkin_family` valide chaque personne du foyer avant tout écrit et conserve l’unicité et l’audit existants. Aucun droit d’écriture directe n’est ajouté.


### Suivi des présences · lot 10

- `attendance_visits(church, membership)` : projection minimale de passage pour l’église d’origine (personne, date dans son fuseau, nom de destination), bornée à 90 jours. Vérifie le périmètre de la fiche, le rattachement d’origine et les modules ; ne donne aucun accès aux lignes de destination. Accueil exclu conformément à la décision 25.
- `attendance_summary(church, service)` : totaux actifs et noms nécessaires aux corrections. Les enfants sont les personnes inscrites comme enfants dans un foyer actif de la communauté ; ils sont compris dans le total. Membres et visiteurs sont distingués par `is_visitor`, calculé au pointage selon le rattachement à l’église.
- `correct_attendance` : ajout, retrait par `archived_at`, restauration et motif obligatoire (3 à 500 caractères), avec rôle accueil/pasteur/super admin, `aal2` et module actif. Le déclencheur d’audit conserve avant/après, auteur et motif ; aucune écriture directe n’est accordée. `correction_reason` contient le dernier motif, les motifs précédents restent dans l’audit.
- Le pointage par une nouvelle preuve valide peut restaurer la même ligne retirée. L’unicité personne/culte et la trace d’audit restent conservées. Tous les indicateurs « déjà enregistré » et les compteurs excluent les retraits.

### Pointage hors ligne · lot 11

- `attendance_sync_receipts` conserve les accusés de synchronisation : `id` (UUID client global), `community_id`, `church_id`, `service_id`, `person_id`, `recorded_by`, `attendance_id` et `created_at`. Les clés étrangères composées imposent la même communauté et la même église. La RLS est activée ; aucun rôle applicatif ne dispose d’un accès direct, y compris en lecture. Le déclencheur d’audit trace chaque reçu.
- `offline_attendance_directory(church, service)` projette seulement UUID, prénom, nom, foyer et présence des rattachements actifs de l’église. L’accueil, le pasteur ou le super administrateur doivent avoir une session active, `aal2` et le module Présences. Les dates de naissance et les contacts restent exclus.
- `sync_offline_attendance(church, service, person, client, reason)` exige les mêmes autorisations à chaque appel. Un verrou transactionnel par UUID sérialise les renvois concurrents. Un reçu n’est réutilisable que pour la même église, le même culte, la même personne et le même auteur. Un reçu déjà confirmé renvoie son résultat sans restaurer une présence retirée. Un nouveau pointage suit `record_attendance` ; hors fenêtre, un motif est obligatoire et suit `correct_attendance`. Présence, audit et reçu sont validés dans la même transaction.
- Les deux fonctions sont `SECURITY DEFINER`, avec `search_path` vide et droit `EXECUTE` explicite pour `authenticated`. Aucune écriture directe n’est accordée.
- Dans le navigateur, IndexedDB sépare la liste et la file par communauté, compte, église et culte. La liste expire avec le jeton vérifié ; la session est liée à son `session_id`. Seuls les UUID et le motif éventuel restent dans la file après verrouillage. La déconnexion volontaire purge les deux magasins après avertissement ; changer d’église purge les noms et conserve les entrées isolées de l’église précédente. Seul l’accusé serveur retire une entrée en attente.

### Notes pastorales · lot 12

`pastoral_notes` porte la communauté, l’église, l’appartenance concernée et l’auteur. `body` est borné à 10 000 caractères ; `restricted`, `legal_hold` et `erase_after` préparent le cycle de conservation des lots 17 et 18. La table est fermée aux accès directs de tous les rôles applicatifs, avec RLS et audit `masque`.

`pastoral_note_permissions` ne révèle que les possibilités de lecture et d’ajout. `create_pastoral_note` dérive l’auteur de la session ; principal et responsable de la tribu peuvent écrire pour une appartenance active. `read_pastoral_notes` applique la décision 21 note par note et journalise la consultation dans la même transaction, sans texte dans l’audit. Les fonctions internes vérifient la session active, `aal2`, le module, la tribu active et le maintien d’un rôle de responsable pour l’auteur. Les dossiers restreints et les appartenances archivées sont réservés au principal. Les délégations seront ajoutées par le lot 13.

### Visites et appels · lot 12

`pastoral_visits` rattache un compte rendu à une appartenance de la même église et communauté ; l’auteur est une personne de cette communauté. `kind` distingue `visit` et `call`, `happened_on` reste une date civile, `summary` est borné à 5 000 caractères et `follow_up` à 2 000. RLS et droits directs révoqués ; clés étrangères indexées et audit masqué.

`can_access_pastoral_visits` vérifie session active, `aal2`, module et rôle pasteur ou responsable de la tribu concernée ; une appartenance archivée n’est consultable que par le principal. `create_pastoral_visit` refuse les appartenances archivées et déduit l’auteur du compte connecté. `read_pastoral_visits` journalise chaque compte rendu renvoyé dans la même transaction. Aucun contenu ne figure dans l’audit. Cette permission ne donne aucun droit de lecture des notes pastorales.


### Délégations sensibles · lot 13

`sensitive_access_grants` rattache un bénéficiaire à une communauté, une église et une portée (`pastoral_notes` ou `named_donations`). L’accord garde son auteur, son motif et ses dates ; seul le passage à une révocation horodatée avec son auteur est permis. Aucun effacement ni autre modification. Les clés composées imposent l’appartenance à la même communauté et église. La RLS et les droits explicites ne permettent au principal que la lecture directe ; les écritures passent par RPC et l’audit est masqué.

`grant_sensitive_access` et `revoke_sensitive_access` exigent principal, session active et `aal2`. Le bénéficiaire livré doit être un administrateur actif avec adresse confirmée et TOTP vérifié ; `sensitive_grantee_is_ready` contrôle ces conditions à l’accord et à la lecture. `has_sensitive_access` impose module actif, session et portée exacte, puis accepte le droit par défaut (principal pour les notes, trésorier pour les dons) ou une délégation active non expirée. La tribu et la qualité d’auteur restent des périmètres par note, sans devenir un droit global. Les notes restreintes restent réservées au principal ; une délégation ne donne aucun droit d’écriture.

`sensitive_notes_directory` ne projette que noms et identifiants des appartenances actives, avec recherche bornée ; le texte passe par la lecture auditée existante. `sensitive_access_candidates` et `sensitive_access_overview` sont réservées au principal ; la seconde distingue les sources et l’historique, et fournit l’heure SQL pour l’affichage des expirations. `sensitive_access_recipients` ne projette que les destinataires et métadonnées nécessaires à l’avis, sans motif ni contenu de note. Toutes ces fonctions sont `SECURITY DEFINER`, avec `search_path` vide et `EXECUTE` explicite ; les aides internes ne sont pas exposées.

### Absences et notifications · lot 14

`absence_notices` ajoute `membership_id`, des dates civiles inclusives, un type fermé absence/voyage et `archived_at`. La session détermine le titulaire ; seul celui-ci crée et annule. La RLS accorde la lecture personnelle ou pastorale dans le périmètre actuel, avec module actif et session valide ; les tiers ont besoin de `aal2`. L’audit est masqué et aucun texte libre n’est conservé.

`streak_pauses` est créée comme fondation interne, avec dates et archivage ; ses droits applicatifs restent entièrement révoqués jusqu’au parcours du lot 25. `absence_is_excused` réunit déclarations et pauses. `absence_candidates` calcule les N dimanches depuis le fuseau de l’église et consulte les présences actives de la communauté ; `absent_members` filtre la projection par les droits actuels. Les fonctions de calcul, de destinataires et de génération sont privées. Le job `absence-alerts` s’exécute toutes les cinq minutes et traite seulement les églises où il est dimanche à 20 h.

`absence_alerts` porte l’appartenance, le destinataire, le seuil, le dimanche et le statut ouvert/clôturé, avec unicité appartenance/destinataire/dimanche. Sa lecture est réservée au pasteur et au responsable de la tribu actuelle. Le déclencheur `notify_absence_alert` crée une ligne `notifications` avec `kind=absence_alert`, destinataire, référence d’alerte et `read_at`. Aucun contenu pastoral n’y est copié. Les futurs types et contenus génériques seront ajoutés avec le centre de notifications en 0.6.0.

Les quatre tables ont RLS, clés étrangères composées, index et audit masqué. `my_absence_notifications` ne projette que les noms et métadonnées nécessaires à son destinataire encore autorisé ; `mark_absence_notification_read` conserve le premier horodatage. Aucune écriture directe applicative n’est accordée ; les fonctions exposées ont `EXECUTE` explicite et toutes les fonctions privilégiées ont `search_path` vide.

### Série, carte de membre et badges · lot 25

La série n’est pas stockée (décision 17) : `private.streak_weeks(personne, église, instant)` classe chaque semaine (lundi à dimanche, fuseau de l’église) en `present`, `pending` (semaine en cours), `excused` (absence signalée ou pause, si `excused_keeps`), `none` (aucun culte qui compte dans l’église) ou `absent`, à partir des seules présences pointées (`attendances`, jamais le direct). `private.streak` en tire la série, la lampe, le record et « de retour ». `church_settings.streak` est contraint : `scope` (`all`, `sunday`), `excused_keeps`, `max_pause_weeks` (2, 4, 8), `other_churches` ; la désactivation est le module `streak`.

`my_streak(église)` ne rend que la série de la personne connectée (session active, membre, modules `presences` et `streak`) ; `pause_my_streak` (une pause à la fois, à partir d’aujourd’hui, durée maximale) et `resume_my_streak` (raccourcit ou archive) écrivent les pauses. `my_member_card(église)` projette la carte de la personne connectée (nom, statut, tribu active, arrivée, église). `badge_rules` (lecture par les membres de l’église) et `badge_awards` (lecture par la personne seule) n’ont aucune écriture applicative. Toutes ces fonctions sont `SECURITY DEFINER`, `search_path` vide, `EXECUTE` explicite. La suppression d’une fiche efface ses pauses et ses badges (déclencheurs sur `persons.anonymized_at`).

### « Moi » et droits de la personne · lot 26

`saved_items` (personne, église, type `verse` / `message` / `service`, cible unique par personne) : lecture par la personne seule, écriture par `save_item` (cible visible au moment d’enregistrer : verset de la langue de la communauté, message reçu et envoyé, programme qui la concerne) et `unsave_item` ; audit masqué ; effacés avec la fiche. `my_saved_items`, `my_journey` (mois en bref, 12 semaines, données de la prochaine étape) et `my_profile` projettent seulement les données de la personne connectée ; `update_my_profile` modifie prénom, nom, sexe, naissance et téléphone (jamais le courriel).

`persons.birthday_visibility` (`leaders` par défaut, ou `nobody`) est lu par `generate_birthday_reminders`. `my_data_export` rend un JSON de tout ce qui concerne la personne, sauf `pastoral_notes` et `pastoral_visits`, et jamais les clés des appareils. La suppression Loi 25 est `private.erase_person` (garde-fous : aucun rôle actif, aucun enfant à charge ; puis les six étapes de V05-11), appelée par `delete_person_loi25` (super admin, `aal2`, nom complet, aucune autre église active) et `delete_my_account` (la personne, session active, nom complet ; toutes ses églises) ; `my_account_deletion_blockers` dit à l’écran ce qui l’empêche.

### Dons · lot 28

`donations` porte `amount_cents integer` (1 à 100 000 000) et la devise de l’église posée par `record_donation`. Deux politiques de lecture : nominatifs (`person_id` renseigné) par `has_sensitive_access(église, 'named_donations')`, quêtes par `can_read_donations` (trésorier, pasteur, super admin ; aal2, session, module `donations`). Aucune écriture directe : `record_donation`, `update_donation`, `archive_donation` (trésorier seulement, vérifications dans `private.check_donation`). `donation_totals` additionne sans aucun nom. L’audit des dons est complet (avant et après) et `can_read_audit_row` le réserve à qui lit les dons nominatifs. `inventory_items`, `inventory_movements`, `transfers` et `monthly_reports` existent vides, RLS activée, sans politique ni droit.

### Saisie des dons et exports · lot 29

`record_offerings(église, culte, mode, lignes)` enregistre les quêtes d’un culte en une transaction (une catégorie au plus une fois, date du culte), par `record_donation`. `donor_directory` (trésorier seul) projette noms et identifiants des membres de l’église. `donation_register` projette les dons d’une période (un an au plus) selon les deux politiques du lot 28 : le nom du donateur seulement avec `has_sensitive_access(église, 'named_donations')`. `data_exports` (`kind` `attendances` ou `donations`, `filters`, `row_count`, `exported_by`, `exported_at`) est écrit seulement par `export_attendances` (pasteur, super admin, module `presences`) et `export_donations` (`can_read_donations`), dans la transaction de l’export ; lecture par le super admin, le pasteur principal, et chacun pour les siens ; aucune écriture directe ; audité.

### Tableau de bord · lot 30

`private.service_attendance_stats` (vue, schéma privé) agrège par culte : présents, visiteurs, enfants. `dashboard_kpis(église, période, tribu, type, instant)` (pasteur ou super admin, aal2, module `presences`) rend les indicateurs de la période (mois, trimestre, année) et de la précédente, filtrés par tribu et type de culte ; les dons via `donation_totals` seulement si `can_read_donations`, les fidèles à suivre via `follow_up_list` seulement avec `pastoral_care`. `dashboard_tribes` rend, par tribu, les présents au dernier culte et les membres actifs. Aucune de ces sorties ne contient de donnée personnelle.

### Graphiques et « À faire » · lot 31

`dashboard_weekly_presence(église, tribu, type, instant)` rend, pour les 12 dernières semaines (lundi à dimanche, fuseau de l’église), la présence moyenne par culte et celle de la même semaine 52 semaines plus tôt. `dashboard_monthly(église, tribu, instant)` rend, pour les 12 derniers mois, les arrivées et les dons (null sans `can_read_donations`), avec le même mois un an plus tôt. `dashboard_todo(église, instant)` compte les fidèles à appeler (`follow_up_list`, module `pastoral_care`), les visiteurs et nouveaux venus des 7 derniers jours, les invitations d’administration expirées depuis moins de 30 jours (super admin seulement) et leur total. Toutes réservées au pasteur et au super admin (`can_read_dashboard`), sans aucune donnée personnelle.

### Retours de la bêta · lot 33

`feedback` (V08-02) : un retour envoyé pendant la bêta. `community_id`, `church_id`, `person_id` (l'auteur, toujours la personne connectée), `page` (le chemin de l'écran d'origine, 200 caractères au plus), `message` (1 à 2 000 caractères), `severity` (`blocking`, `important`, `later` ; nul tant que le retour est nouveau), `status` (`new`, `triaged`, `done`), `triaged_by`, `triaged_at`, `created_at`, `archived_at`. Lecture : l'auteur lit les siens, le super admin (aal2) ceux de son église. Écriture uniquement par `submit_feedback(église, page, message)` (une appartenance active dans l'église ; 20 retours par personne sur 24 heures) et `triage_feedback(retour, niveau, fait)` (super admin). Audit masqué (le message peut citer quelqu'un).

### Un écran, un aller-retour · lot P2

`my_home_church(communauté)` rend, pour la personne connectée seulement (session active, fiche non anonymisée), son église d'origine, sinon sa plus ancienne appartenance active : `person_id`, `membership_id`, `church_id`, `church_name`, `timezone`. `SECURITY DEFINER` (lecture de `kairo.churches`), exécution pour `authenticated` seulement. `fidele_home(communauté, instant)` rend tout l'accueil de l'espace fidèle en un objet `jsonb` (prénom, église, verset du jour, notifications non lues, série, direct et plateformes, trois annonces de son église, module Agenda, prochain programme dans les 60 jours, enregistrements) ; `SECURITY INVOKER` : elle compose les fonctions existantes et ses lectures passent par la RLS de la personne ; `null` sans fiche dans la communauté ou avec une session inactive.

Lot P2, suite : `fidele_agenda(communauté, de, à)` rend l'agenda (église et fuseau, module Agenda, programmes de toute l'église ou de ses groupes actifs, nom du groupe, 300 au plus), `fidele_moi(communauté)` l'écran « Moi » (église, carte de `my_member_card`, courriels de `my_email_preferences`, églises de `my_absence_churches`) et `fidele_eglise(communauté)` l'écran « Mon église » (départements non archivés de son église d'origine et statut, en attente ou actif, de SES adhésions). Toutes trois `SECURITY INVOKER`, exécution pour `authenticated` seulement, `null` sans fiche ou avec une session inactive ; lues côté application par les schémas Zod de `packages/core/src/ecrans-fidele.ts`.

