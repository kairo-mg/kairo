# Accueillir une nouvelle personne dans l'équipe

Pour toute personne qui rejoint Kaïro, en particulier l'**équipe console** (versions 1.1.0, 1.3.0 et 1.4.0), pendant que Melki et son associé construisent le pilote.

## 1. Avant tout accès : l'entente écrite

**Aucun accès au dépôt avant la signature.** Le code de Kaïro et les documents de l'église sont confidentiels, et au Canada, sans écrit, les droits d'auteur sur un code appartiennent en principe à la personne qui l'a écrit, et non à Kaïro.

L'entente (à faire relire par un juriste ou une clinique juridique universitaire) couvre au minimum :

- [ ] **Confidentialité** : code, documents, informations sur les églises ; pendant et après la collaboration
- [ ] **Cession à Kaïro des droits** sur tout ce qui est produit pour le projet (code, textes, maquettes)
- [ ] **Rémunération** (montant, heures, facturation) ou bénévolat clairement indiqué, et éventuelle participation future
- [ ] **Durée**, conditions de fin, restitution et suppression des copies locales à la fin
- [ ] **Données personnelles** : interdiction d'utiliser ou de copier de vraies données de fidèles ; l'équipe console n'y a de toute façon jamais accès (décision 20)

## 2. Les accès, au strict minimum

| Accès | Équipe console | Équipe du pilote |
| --- | --- | --- |
| Dépôt GitHub `kairo` | Oui, rôle « Write » | Propriétaires |
| Merge dans `main` | Non : relecture obligatoire de Dév B (`CODEOWNERS`) | Après relecture de l'autre |
| Vercel, Supabase (préproduction et production), Resend, Stripe | **Non** | Oui |
| Coffre des mots de passe | **Non** | Oui |
| Canal de l'équipe | Oui | Oui |
| Tableau GitHub Project | Oui | Oui |

L'équipe console travaille **en local** (Supabase dans Docker, données de test fictives). Quand une fonction de la console a besoin d'un service externe (Vercel, Stripe), elle utilise des **comptes de test personnels** ou des API simulées, jamais les clés de Kaïro.

## 3. Première journée (environ 4 h)

1. Lire [00-LISEZ-MOI.md](../00-LISEZ-MOI.md), puis [ROADMAP.md](../ROADMAP.md) (§4 bis en particulier).
2. Lire `CLAUDE.md`, [CONVENTIONS.md](CONVENTIONS.md), [WORKFLOW-GIT.md](WORKFLOW-GIT.md), [DEFINITION-OF-DONE.md](DEFINITION-OF-DONE.md), [SECURITE-RLS.md](SECURITE-RLS.md).
3. Lire les décisions 1 à 5, 19 et 20 dans [DECISIONS.md](../reference/DECISIONS.md).
4. Installer les outils (tâche V00-01 de la fiche 0.0.0), cloner le dépôt, lancer `pnpm install`, `pnpm supabase start`, `pnpm db:reset`, `pnpm dev`.
5. Ouvrir Claude Code dans le dépôt et taper `/etat`.
6. Lire la fiche de sa version (par exemple [v1.1.0-console-fondations.md](../versions/v1.1.0-console-fondations.md)) et ses « Règles de travail en parallèle du pilote ».
7. Une réunion de 30 minutes avec Dév B : questions, choix de la première tâche.

## 4. Première tâche

Une petite tâche, pour apprendre le circuit avant les gros morceaux : par exemple **V11-02** (console non indexée et son test). Elle passe par une branche, une demande de fusion, la CI et la relecture de Dév B.

## 5. Règles de collaboration

- Une branche par tâche, petites demandes de fusion, relecture dans la journée.
- On annonce dans le canal avant de créer une migration.
- On ne modifie pas `apps/web`, `packages/` existants ou le schéma `public` sans en parler d'abord à l'équipe du pilote.
- Une question bloque plus de 30 minutes ? On la pose dans le canal : la poser tôt fait gagner du temps à tout le monde.
- Les décisions vont dans GitHub (ticket ou demande de fusion), pas seulement dans une discussion.
- Point d'avancement de l'équipe console chaque dimanche, intégré au rituel de l'équipe (10 minutes).

## 6. À la fin de la collaboration

- [ ] Retrait de l'accès GitHub le jour même
- [ ] Changement de tout secret que la personne aurait pu voir (normalement aucun)
- [ ] Suppression des copies locales confirmée par écrit, comme prévu à l'entente
- [ ] Ses tâches en cours réassignées, sa documentation à jour
