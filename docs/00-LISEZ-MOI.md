# Documentation de l'équipe Kaïro

**Interne et confidentiel.** Ce dossier vit dans le dépôt privé GitHub de Kaïro et n'est jamais publié.

## Par où commencer

Lisez dans cet ordre, la première fois (environ 1 h 30) :

1. [ROADMAP.md](ROADMAP.md) : toutes les versions, les dates, le budget temps et qui fait quoi. La liste complète des tâches est dans [TACHES.md](TACHES.md).
2. [versions/v0.0.0-preparation.md](versions/v0.0.0-preparation.md) : ce que vous faites **lundi et mardi**.
3. [guides/WORKFLOW-GIT.md](guides/WORKFLOW-GIT.md) : comment travailler à deux sans vous marcher dessus.
4. [guides/DEFINITION-OF-DONE.md](guides/DEFINITION-OF-DONE.md) : quand une tâche est vraiment finie.
5. [guides/TRAVAILLER-AVEC-CLAUDE-CODE.md](guides/TRAVAILLER-AVEC-CLAUDE-CODE.md) : comment apprendre avec Claude Code sans perdre la main.
6. [../CLAUDE.md](../CLAUDE.md) : les règles que Claude Code applique (et vous aussi).

## Contenu

```
docs/
├── 00-LISEZ-MOI.md                 ce fichier
├── ROADMAP.md                      feuille de route, de 0.0.0 à 2.2.0, et état du projet
├── TACHES.md                       toutes les tâches détaillées sur une seule page
├── versions/                       une fiche par version
│   ├── v0.0.0-preparation.md
│   ├── v0.1.0-socle.md
│   ├── v0.2.0-comptes-acces.md
│   ├── v0.3.0-inscription-groupes.md
│   ├── v0.4.0-presences.md
│   ├── v0.5.0-suivi-statuts.md
│   ├── v0.6.0-espace-fidele.md
│   ├── v0.7.0-dons-pilotage.md
│   ├── v0.8.0-beta.md
│   ├── v1.0.0-pilote.md
│   ├── v1.1.0-console-fondations.md
│   ├── v1.2.0-administration-complete.md
│   ├── v1.3.0-console-exploitation.md
│   ├── v1.4.0-console-facturation.md
│   └── v1.x-2027.md                correctifs et versions 1.5.0 à 2.2.0
├── guides/                         comment on travaille
│   ├── ACCUEIL-CONTRIBUTEUR.md     pour une nouvelle personne (équipe console)
│   ├── CONVENTIONS.md              nommage, code, commits, versions
│   ├── WORKFLOW-GIT.md             branches, demandes de fusion, relecture
│   ├── DEFINITION-OF-DONE.md       la liste « terminé »
│   ├── ENVIRONNEMENTS.md           local, préproduction, production, secrets
│   ├── TESTS.md                    quoi tester et comment
│   ├── SECURITE-RLS.md             le guide de la sécurité dans la base
│   ├── TRAVAILLER-AVEC-CLAUDE-CODE.md
│   ├── INCIDENT.md                 que faire si ça tombe un dimanche matin
│   └── GLOSSAIRE.md                mots de l'église ↔ noms dans le code
├── design/                         apparence
│   ├── CHARTE-VASES-D-HONNEUR.md   couleurs, polices, règles de la charte de l'église
│   ├── planche-interne-v1.6.html   tous les écrans (ouvrir dans le navigateur)
│   └── planche-eglise-v1.6.html    édition remise à l'église
└── reference/                      ce qu'on construit
    ├── STACK.md                    chaque outil, son rôle, pourquoi lui
    ├── DECISIONS.md                les décisions d'architecture (1 à 20), résumées
    ├── MODELE-DE-DONNEES.md        tables, colonnes clés, qui lit quoi
    └── STRUCTURE-DU-DEPOT.md       l'arborescence du code
```

## Anatomie d'une fiche de version

Toutes les fiches ont les mêmes sections, pour que vous sachiez toujours où chercher :

| Section | À quoi elle sert |
| --- | --- |
| Carte d'identité | Dates, branche, étiquette, prérequis, jalon |
| Objectif | Ce qui est vrai à la fin, en une phrase compréhensible par le pasteur |
| Tâches | Tableau numéroté `Vxx-yy` : priorité (E, S, P), responsable proposé, estimation, références |
| Détail des tâches | Ce qu'il faut faire, pas à pas, avec les pièges connus |
| Critères d'acceptation | Ce qui doit être vrai pour clore la version (cases à cocher) |
| Tests attendus | Les tests qui prouvent les critères |
| Démonstration | Le scénario de 10 minutes à montrer |
| Ce que vous allez apprendre | Les notions nouvelles de la version |
| Demander à Claude Code | Des demandes prêtes à copier pour apprendre |
| Rétrospective | À remplir à la fin de la version |

## Règles de ce dossier

- Une fiche de version **se coche au fil de l'eau** : cochez les tâches et les critères dans la fiche elle-même, dans la même demande de fusion que le code.
- Une fiche close (étiquette posée) n'est plus modifiée, sauf sa section « Rétrospective ».
- Toute décision technique nouvelle s'ajoute à [reference/DECISIONS.md](reference/DECISIONS.md) avec un numéro qui suit (19, 20…), jamais en réécrivant une ancienne.
