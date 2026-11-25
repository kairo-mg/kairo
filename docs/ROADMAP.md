# Kaïro · Feuille de route des versions

| Contrôle du document | |
| --- | --- |
| Version du document | 1.5 · 26 octobre 2026 |
| Auteurs | Melchisedek Gogoua (Dév A) et son associé (Dév B) |
| Diffusion | **Interne, confidentiel.** Ne pas publier ni partager hors de l'équipe. |
| S'appuie sur | Cahier des charges v1.7 · Planche v1.6 · Architecture v2.0 · Logo v1.0 |
| Version du code au départ | 0.0.0 (rien n'existe encore) |
| Version livrée au pilote | **1.0.0, le jeudi 31 décembre 2026** |

## État du projet

*À mettre à jour à chaque lancement et à chaque clôture de version (rituel du dimanche). Claude Code lit cette section au début de chaque session.*

| | |
| --- | --- |
| **Version en cours** | 0.6.0 · Espace fidèle : lot 19 fait (#108 : V06-01, V06-02, V06-03) ; lot 20 fait (#109 : V06-04, V06-05, V06-08) ; lot 21 fait (#110 : V06-06, V06-07) ; lot 22 fait (#111 : V06-09, V06-10, V06-11, V06-12) ; lot 23 fait (#112 : V06-13, V06-14, V06-15) ; lot 24 fait (#113 : V06-17, V06-18, V06-19) ; lot 25 fait (#114 : V06-20, V06-21, V06-27) ; lot 26 fait (#115 : V06-22, V06-25, V06-26) ; lot 27 (facultatif) repris plus tard. **0.7.0 · Dons et pilotage** : lot 28 fait (#116 : V07-01, V07-02, V07-03, V07-15) ; lot 29 fait (#117 : V07-04, V07-09) ; lot F, fluidité de l'espace fidèle (hors plan), fait (#118) ; lot 30 fait (#119 : V07-05, V07-07, V07-08) ; lot M, mesure de fluidité (hors plan), fait (#120) ; lot 31 fait (#121 : V07-06, V07-10) ; lot 32 (facultatif) reporté. **0.8.0 · Bêta** : lot 33 en relecture (#122 : V08-01, V08-02, V08-13) ; le lot 34 (production) est fait par Melki. 0.5.0 · Suivi pastoral et statuts, toutes les tâches faites : lot 12 fait (#100 : V05-03, V05-04) ; lot 13 fait (#101 : V05-16, V05-17) ; lot 14 fait (#102 : V05-01, V05-02, V05-15) ; lot 15 fait (#103 : V05-05, V05-06, V05-07) ; lot 16 fait (#104 : V05-08, V05-09, V05-14) ; lot 17 fait (#105 : V05-10, V05-13) ; lot 18 fait (#106 : V05-11, V05-12) : **toutes les tâches de la 0.5.0 sont faites**, clôture formelle en attente. 0.4.0 : toutes les tâches fusionnées (#94 à #99), clôture formelle en attente. 0.3.0 : 15 tâches faites (#92), clôture formelle en attente. Ordre de travail jusqu'au pilote : [`LOTS.md`](LOTS.md) |
| Fiche | [`versions/v0.6.0-espace-fidele.md`](versions/v0.6.0-espace-fidele.md) |
| Dernière version close | 0.1.0 · Socle technique (17 novembre 2026). **0.2.0 : toutes ses tâches sont faites (dernière : #84, 20 novembre) ; clôture formelle en attente** (étiquette `v0.2.0` et `CHANGELOG.md`, `/cloture`) |
| Prochain jalon | Démonstration 1 reportée (elle n'a pas eu lieu le 15 novembre) : **date à fixer avec le pasteur** ; l'inscription par QR (lot 5) et les foyers (lot 6a) sont démontrables en préproduction |
| Retard ou alerte | **Environ 11 jours de retard** : la 0.3.0 était prévue du 9 au 15 novembre. Rythme depuis le 19 novembre (travail par lots) : environ 5 lots par jour de travail. **Reste ≈ 81 tâches (≈ 188 h) en 25 lots** ; le gel du 13 décembre exige de trancher le report des tâches S (voir `LOTS.md`). **Préproduction à jour jusqu'au lot 17** : relancer « Migrations vers la préproduction » (les deux migrations du lot 18 attendent). **Minutes GitHub Actions** : 1 801 sur 2 000 utilisées en novembre (offre gratuite) ; le lot de stabilisation (#107) réduit la consommation, mais sans moyen de paiement la CI s'arrêtera si le quota est atteint avant le 1er décembre. **Test instable connu** : `pointage.spec.ts` (lot 9), lecture du QR par la caméra simulée. Écarts acceptés à la clôture de la 0.1.0 : CI non obligatoire faute de protection de branche (décision 23, à revoir avant la 0.8.0) |
| Mis à jour le | 25 novembre 2026 |

Ce document liste **toutes** les versions de l'application, de la toute première ligne de code jusqu'aux applications mobiles de 2027. Chaque version a sa fiche détaillée dans [`versions/`](versions/), avec ses tâches numérotées, ses critères d'acceptation et ce qu'elle vous apprend.

---

## 1. Comment lire un numéro de version

Le code suit le **versionnage sémantique** `MAJEUR.MINEUR.CORRECTIF` (décision « Versionnage et livraison » de l'architecture).

| Partie | On l'augmente quand… | Exemple |
| --- | --- | --- |
| MAJEUR | Jalon produit ou changement incompatible (ex. API `/v2`) | 1.0.0 (pilote), 2.0.0 (applications mobiles) |
| MINEUR | Un lot de fonctionnalités est terminé et démontrable | 0.4.0 (présences par QR) |
| CORRECTIF | Seulement des corrections, aucune nouveauté | 1.0.1 (bogue du pointage corrigé) |

**Avant 1.0.0**, tout est « en construction » : chaque version MINEURE est une étape du chantier. **À partir de 1.0.0**, des vraies personnes utilisent l'application ; on ne casse plus rien sans migration ni annonce.

Chaque version terminée reçoit une **étiquette Git** (`v0.4.0`), une entrée dans `CHANGELOG.md` et une démonstration.

---

## 2. Vue d'ensemble, de A à Z

### Phase 1 · Construire le pilote (26 octobre → 31 décembre 2026)

| Version | Nom | Dates | Semaine du cahier | Contenu en une ligne | Heures estimées |
| --- | --- | --- | --- | --- | --- |
| [0.0.0](versions/v0.0.0-preparation.md) | Préparation | 26 → 27 oct. | 2 | Outils installés, comptes créés, dépôt GitHub, règles d'équipe | 7 h |
| [0.1.0](versions/v0.1.0-socle.md) | Socle technique | 27 oct. → 1er nov. | 2 | Monorepo, Next.js, Supabase local, plan de contrôle, thème, traductions, CI, déploiement, thème de la charte | 39 h |
| [0.2.0](versions/v0.2.0-comptes-acces.md) | Comptes et accès | 2 → 8 nov. | 3 | Connexion, personnes, appartenances, rôles, RLS, invitations, double authentification, journal d'audit | 49 h |
| [0.3.0](versions/v0.3.0-inscription-groupes.md) | Inscription, fiches et groupes | 9 → 15 nov. | 4 | Inscription par QR, consentement, foyers et enfants, fiches, tribus, départements, réglages, modules | 44 h |
| [0.4.0](versions/v0.4.0-presences.md) | Présences | 16 → 22 nov. | 5 | Cultes, QR tournant, confirmation, carte QR, pointage manuel hors ligne, visiteurs, présence après l'inscription | 36 h |
| [0.5.0](versions/v0.5.0-suivi-statuts.md) | Suivi pastoral et statuts | 23 → 29 nov. | 6 | Alertes d'absence, notes confidentielles, visites, statuts, officialisation, archivage, suppression | 38 h |
| [0.6.0](versions/v0.6.0-espace-fidele.md) | Espace fidèle | 30 nov. → 6 déc. | 7 | Accueil, verset, messages ciblés, anniversaires, direct, agenda, PWA, notifications, « Moi », série | 70 h |
| [0.7.0](versions/v0.7.0-dons-pilotage.md) | Dons et pilotage · **gel** | 7 → 13 déc. | 8 | Dons, tableau de bord, exports Excel, « À faire », démarrage, mode formation | 39 h |
| [0.8.0](versions/v0.8.0-beta.md) | Bêta | 14 → 20 déc. | 9 | Production créée, bêta avec 10 à 15 responsables, corrections, test de restauration | 31 h |
| [1.0.0](versions/v1.0.0-pilote.md) | **Pilote** | 21 → 31 déc. | 10 | Import des membres, formation, lancement au culte du 31 décembre | 20 h |
| | | | | **Total du pilote** | **≈ 372 h** |

**Jalons fixes, promis à l'église** (cahier, section 9) :

| Date | Jalon |
| --- | --- |
| Dimanche 15 novembre | Démonstration 1 : connexion, inscription par QR, fiches, tribus et départements (fin de 0.3.0) |
| Dimanche 6 décembre | Démonstration 2 : présences, suivi pastoral, espace fidèle (fin de 0.6.0) |
| **Dimanche 13 décembre** | **Gel des fonctionnalités** : après cette date, on corrige, on n'ajoute plus rien (fin de 0.7.0) |
| Dimanche 20 décembre | Démonstration 3 : version bêta corrigée (fin de 0.8.0) |
| **Jeudi 31 décembre** | **Lancement du pilote, version 1.0.0** |

Un point d'avancement est envoyé au pasteur chaque fin de semaine.

### Phase 2 · Console Kaïro et administration complète (novembre 2026 → printemps 2027)

Décision du 26 octobre 2026 : **la console qui crée et fait tourner les communautés, et l'administration complète de chaque église, passent avant tout le reste** (IA, modules complémentaires). La console peut être construite **en parallèle du pilote** par une équipe dédiée (voir §4 bis), sans rien mettre en production avant le lancement.

| Version | Nom | Période visée | Équipe | Contenu | Heures |
| --- | --- | --- | --- | --- | --- |
| [1.0.x](versions/v1.x-2027.md#10x--correctifs-du-pilote) | Correctifs du pilote | Janvier | A et B | Corrections remontées par les fidèles et les responsables | — |
| [1.1.0](versions/v1.1.0-console-fondations.md) | **Console, fondations** | Dès le 9 nov. avec une équipe console ; sinon janv. → févr. | Console | Application séparée et non indexée, équipe Kaïro avec double authentification, assistant de création d'une communauté, églises, territoires, apparence, modules, adresses, premier super admin, journal | 82 h |
| [1.2.0](versions/v1.2.0-administration-complete.md) | **Administration de l'église, complète** | 11 janv. → 14 mars | A et B | Vue du pasteur sur téléphone, dons avancés, rapports, reçus fiscaux, « Écrire à l'église », « Messages reçus », Vertumètre, niveau « Toutes les églises » | 96 h |
| [1.3.0](versions/v1.3.0-console-exploitation.md) | **Console, exploitation** | Déc. → janv. avec une équipe console ; sinon mars → avril | Console | Modules et versions, activation progressive, interrupteur d'urgence, accès, accès de soutien, domaines automatisés, sauvegardes, alertes, site vitrine | 78 h |
| [1.4.0](versions/v1.4.0-console-facturation.md) | **Console, facturation** | Févr. → mars avec une équipe console ; sinon avril → mai | Console | Formules, coûts réels, répartition, Stripe, factures en deux lignes, taxes, impayés, écrans de facturation | 58 h |

Jalon de la phase : **créer une nouvelle communauté complète en moins d'une heure, depuis la console, sans une ligne de code ni de SQL**, et la facturer clairement.

### Phase 3 · Faire grandir la plateforme (2027)

| Version | Nom | Période visée | Contenu |
| --- | --- | --- | --- |
| [1.5.0](versions/v1.x-2027.md#150--vie-spirituelle) | Vie spirituelle | Printemps | Lecture quotidienne, prière guidée, badges, demandes de prière, inscriptions aux événements, commentaires encadrés, statistiques avancées, participation au culte en ligne |
| [1.6.0](versions/v1.x-2027.md#160--gestion-du-stock) | Gestion du stock | Printemps → été | Objets, étiquettes QR, prêts et retours, inventaire |
| [1.7.0](versions/v1.x-2027.md#170--langues-et-services) | Langues et services | Été | Anglais et espagnol complets, planning des équipes, détection du direct |
| [2.0.0](versions/v1.x-2027.md#200--applications-mobiles) | **Applications mobiles** | Été | Expo : Google Play et App Store, publication depuis la console |
| [2.1.0](versions/v1.x-2027.md#210--expansion) | Expansion | Automne | Transferts, doublons, rôles personnalisables, supervision par territoire avec alertes et objectifs, dons en ligne |
| [2.2.0](versions/v1.x-2027.md#220--confort-plateforme-et-modules-complémentaires) | Confort, plateforme et modules complémentaires | Fin 2027 | Recherche rapide, page d'état, application commune « Kaïro », cellules régionales, API publique, module d'IA, autres langues, boutique |

---

## 3. Le budget temps, en toute honnêteté

Le pilote représente **environ 372 heures de travail** à deux, dont **321 h avant le gel du 13 décembre**. Sur ces 321 h, environ 32 h sont des tâches « S » (souhaitables) ; les tâches essentielles et préparatoires en font donc **environ 289 h**. Entre le 26 octobre et le 13 décembre, il y a 7 semaines.

| Rythme à deux | Heures d'ici le gel | Verdict |
| --- | --- | --- |
| 20 h par semaine | ≈ 140 h | **Insuffisant** : la moitié des tâches essentielles ne tient pas. Il faut revoir le périmètre avec le pasteur **dès maintenant**, pas en décembre. |
| 30 h par semaine | ≈ 210 h | **Trop juste** : environ 70 h de tâches essentielles à reporter. À discuter avec le pasteur avant le 8 novembre. |
| 40 h par semaine (20 h chacun) | ≈ 280 h | **Tenable de justesse** : les tâches essentielles tiennent presque toutes (environ 9 h à absorber par l'avance prise sur les premières versions ou la marge de la bêta), les « S » passent pendant la bêta ou en janvier |
| 45 h et plus par semaine | ≈ 315 h | Presque tout le périmètre tient, sans marge |

Ce que cela veut dire concrètement : **visez 20 h chacun par semaine**, mesurez vos heures réelles dès la version 0.1.0 (champ « Écart avec l'estimation » de chaque rétrospective), et si après 0.2.0 vous êtes en dessous, faites le point avec le pasteur le dimanche 8 novembre. Annoncer un report tôt est professionnel ; l'annoncer le 20 décembre ne l'est pas.

Claude Code fait gagner beaucoup de temps sur le code répétitif (écrans de liste, formulaires, tests), mais pas sur la compréhension, les décisions et la vérification. Les estimations en tiennent déjà compte. Elles sont aussi faites pour des développeurs qui apprennent : elles baisseront à partir de 0.4.0, quand les gestes deviendront familiers.

**Chaque tâche porte une priorité :**

- **E · Essentielle** : sans elle, le pilote ne fonctionne pas. Elle ne glisse jamais.
- **S · Souhaitable** : promise dans le cahier, mais peut passer en janvier si le retard dépasse une semaine. **On prévient alors le pasteur par écrit** (transparence) : rien ne disparaît en silence.
- **P · Préparatoire** : une fondation pour 2027 (table vide, champ prévu). Rapide, mais à ne pas oublier.

**Règle d'alerte :** si une version finit avec plus de 3 jours de retard, on fait le point le dimanche soir et on décide ensemble quelles tâches « S » glissent.

---

## 4. Qui fait quoi

La répartition n'est pas encore décidée. Voici celle que nous recommandons, pensée pour que **vous appreniez tous les deux le front, le back et la base de données** : chacun porte des fonctions complètes, de la table jusqu'à l'écran (« tranches verticales »), et relit le travail de l'autre.

| Rôle | Personne | Responsabilités permanentes |
| --- | --- | --- |
| **Dév A · Produit** | Melki | Lien avec le pasteur, cahier et planche, priorités, démonstrations, textes de l'interface, points de la semaine |
| **Dév B · Plateforme** | L'associé | Gardien de la sécurité (RLS, tests d'isolation), CI, migrations, environnements, sauvegardes |
| **Les deux** | A et B | Chacun prend des tâches complètes ; chaque demande de fusion est relue par l'autre avant d'entrer dans `main` |

Dans chaque fiche de version, la colonne **Qui** propose un responsable (A ou B) pour chaque tâche. Vous pouvez échanger librement : ce qui compte, c'est qu'**une tâche n'ait qu'un seul responsable** et que **personne ne fusionne son propre code sans relecture**.

Si l'un de vous préfère se spécialiser (front pour l'un, back pour l'autre), changez simplement la colonne **Qui** ; les tâches restent les mêmes.

---

## 4 bis. Une équipe console en parallèle du pilote

Les versions 1.1.0, 1.3.0 et 1.4.0 sont écrites pour être confiées à d'autres personnes (« équipe console », C1, C2…) pendant que Melki et son associé construisent le pilote.

| Règle | Détail |
| --- | --- |
| Avant le premier accès | Entente signée : confidentialité **et cession à Kaïro des droits sur le code produit** (sans écrit, le code appartient à la personne qui l'a écrit), rémunération ou bénévolat, durée. Voir [ACCUEIL-CONTRIBUTEUR.md](guides/ACCUEIL-CONTRIBUTEUR.md) |
| Accès | Dépôt GitHub seulement, avec le rôle « Write » ; **aucun** accès à la préproduction partagée, à la production, à Vercel ni aux clés. Travail en local uniquement |
| Départ | Au plus tôt quand 0.1.0 est close et que V02-01, V02-06, V02-09 et V02-12 sont fusionnées (vers le 9 novembre) |
| Relecture | Chaque demande de fusion de la console est relue par Dév B (sécurité, migrations), qui reste responsable de ce qui entre dans `main` (`.github/CODEOWNERS`) |
| Charge pour l'équipe du pilote | Environ **2 à 3 h par semaine** pour Dév B (relectures, questions). À compter dans le budget du pilote : c'est le prix de la parallélisation |
| Production | Rien de la console en production avant le lancement du pilote ; rien qui touche `packages/` ou `supabase/` pendant le gel (13 → 31 décembre) |

Ajouter des personnes ne fait gagner du temps que si elles travaillent sur une partie **séparée**, avec des règles claires : c'est pour cela que la console est une application à part, qui ne lit jamais les données des fidèles (décision 20).

---

## 5. Le cycle de vie d'une version

Chaque version suit les mêmes étapes, toujours dans le même ordre.

1. **Lancement (dimanche soir, 30 min)** : relire la fiche de la version, confirmer qui fait quoi, créer les tickets GitHub (un par tâche).
2. **Construction** : une branche par tâche (`feat/V04-03-qr-tournant`), petits commits, demande de fusion dès que la tâche est finie.
3. **Relecture** : l'autre relit avec la [grille de relecture](guides/WORKFLOW-GIT.md#relire-une-demande-de-fusion). La CI doit être verte.
4. **Fusion dans `main`** : le site de préproduction se met à jour automatiquement.
5. **Clôture de la version** : tous les critères d'acceptation cochés, `CHANGELOG.md` mis à jour, étiquette `vX.Y.0`, démonstration de 10 minutes entre vous (ou au pasteur aux jalons).
6. **Rétrospective (15 min)** : ce qui a bien marché, ce qui a bloqué, une seule chose à changer pour la version suivante. À noter dans la fiche, section « Rétrospective ».

La définition de « terminé » est la même pour tout : [DEFINITION-OF-DONE.md](guides/DEFINITION-OF-DONE.md).

---

## 6. Correspondance des documents

| Document | Version en vigueur | Où |
| --- | --- | --- |
| Cahier des charges (client, signé) | 1.7 | Fourni à l'église |
| Planche de maquettes | 1.6 | Édition pour l'église et version interne |
| Décisions d'architecture | 2.0 | Interne, `Architecture_Kairo_v2.0.pdf` |
| Identité de marque | Logo 1.0 | `Kairo_Logo_v1.0.zip` |
| Code | 0.0.0 → 1.0.0 au pilote | Ce dépôt |

**Visibilité sur Internet** (décision 19) : seul le site vitrine `kairo.app` est trouvable par les moteurs de recherche. L'espace fidèle, l'administration des églises et la console ne le sont jamais, et on n'y entre que par invitation ou par le QR tournant de l'église.

**Règle d'or :** si le code doit faire autre chose que ce que dit le cahier, on ne change pas le code en douce. On note l'écart, on en parle au pasteur, puis on met à jour le cahier (nouvelle version) **et** cette feuille de route.

---

## 7. Historique de ce document

| Version | Date | Changements |
| --- | --- | --- |
| 1.5 | 26 octobre 2026 | Phase 2 : console Kaïro (1.1.0, 1.3.0, 1.4.0) et administration complète (1.2.0) avec fiches détaillées ; équipe console en parallèle (§4 bis) ; décision 20 ; versions suivantes renumérotées (1.5.0 à 2.2.0) ; vitrine déplacée en 1.3.0 |
| 1.4 | 26 octobre 2026 | Section « État du projet » lue par Claude Code ; commandes `/etat` et `/cloture` ; planches v1.6 dans `docs/design/` |
| 1.3 | 26 octobre 2026 | Un seul QR pour les fidèles (inscription et présence) ; présence enregistrée à la fin de l'inscription (V04-14) ; participation au culte en ligne en 1.4.0 |
| 1.2 | 26 octobre 2026 | Charte graphique de Vases d'honneur intégrée (`docs/design/`) ; tâche V01-20 |
| 1.1 | 26 octobre 2026 | Site vitrine `kairo.app` en 1.1.0 ; règles d'indexation et d'accès (décision 19) ; console non indexée en 2.1.0 ; affiches QR sans inscription libre (V10-06) ; tâche V01-19 |
| 1.0 | 25 octobre 2026 | Première version : 10 versions du pilote, 10 versions 2027, répartition, budget temps |
