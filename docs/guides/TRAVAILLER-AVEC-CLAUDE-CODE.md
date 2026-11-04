# Apprendre et construire avec Claude Code

Claude Code est un membre de l'équipe très rapide, qui connaît beaucoup de technologies, mais **qui ne connaît ni l'église, ni vos décisions, sauf ce que vous lui donnez**, et qui peut se tromper avec assurance. Votre rôle : décider, comprendre, vérifier.

## Le principe : vous restez l'auteur

Le but de ce projet est que vous **sachiez construire un SaaS de A à Z**. Si Claude Code écrit tout et que vous fusionnez sans comprendre, vous aurez une application, mais pas la compétence ; et le jour d'un incident un dimanche matin, vous serez perdus.

**Règle de l'équipe :** on ne fusionne pas un code qu'on ne serait pas capable d'expliquer ligne par ligne à l'autre.

## Ce que Claude Code sait déjà de Kaïro

Il lit `CLAUDE.md` à chaque session : le produit, la stack, les règles non négociables, les commandes. Pour une tâche, il lit la fiche de version si vous la lui indiquez (`/tache V04-03`). Pour le reste, **donnez-lui le contexte** : le fichier concerné, la section du cahier, l'erreur complète.

## Les deux modes

| Mode | Quand | Comment le demander |
| --- | --- | --- |
| **Explique-moi** | Notion nouvelle, première fois qu'on fait quelque chose | « Explique-moi… », « Pourquoi… », `/explique …` |
| **Fais-le** | Code répétitif, notion déjà comprise, tests, refactorisation | « Fais-le : … », `/tache …` puis « vas-y » |

Une bonne progression pour chaque notion nouvelle : **1)** Explique-moi → **2)** j'écris une première version → **3)** relis mon code et dis-moi ce qui ne va pas → **4)** la fois suivante, « fais-le » et je relis.

## Les commandes de l'équipe

Définies dans `.claude/commands/` :

| Commande | Ce qu'elle fait |
| --- | --- |
| `/explique <sujet>` | Explique un concept avec un exemple tiré de Kaïro, sans écrire le code à votre place, et finit par une question pour vérifier |
| `/tache <Vxx-yy>` | Lit la fiche de la tâche, liste les fichiers à créer ou modifier, propose un plan et **attend votre feu vert** |
| `/revue` | Relit la branche courante avec la grille de relecture de l'équipe |
| `/rls <table>` | Écrit ou vérifie les politiques RLS et les tests d'isolation d'une table |
| `/etat` | Lit l'état du projet, la fiche en cours, Git et les tickets : ce qui est fait, ce qui reste, ce qui bloque, la prochaine tâche |
| `/cloture` | Vérifie les critères d'acceptation d'une version et prépare sa clôture (CHANGELOG, étiquette, état du projet) |

## Bien demander

**Mauvais :** « fais l'inscription »
**Bon :** « /tache V03-02. Avant de coder, propose-moi la liste des fichiers, les schémas Zod de chaque étape et la façon dont l'état passe d'une étape à l'autre. On valide ensemble, puis tu écris l'étape Identité seulement. »

Ingrédients d'une bonne demande :
1. **La tâche** (identifiant de la fiche) et le **résultat attendu**.
2. **Les contraintes** (« sans nouvelle dépendance », « garde la structure existante »).
3. **La taille** : une étape à la fois. Les longues demandes produisent du code long et difficile à relire.
4. **La vérification** : « lance les tests et montre-moi le résultat ».

## Quand ça ne marche pas

- Collez **l'erreur complète** (pas « ça plante »), la commande lancée et ce que vous attendiez.
- Demandez d'abord le **diagnostic**, pas la correction : « Explique-moi pourquoi cette erreur arrive, puis propose deux solutions. »
- Si Claude Code tourne en rond (trois essais sans succès) : arrêtez, relisez vous-même, demandez à l'autre développeur, ou recommencez une session avec un résumé clair du problème.

## Ce qu'il faut toujours vérifier vous-même

- **La sécurité** : RLS, droits, données sensibles. Lancez les tests d'isolation, lisez les politiques.
- **Les noms de paquets** : vérifiez qu'un paquet proposé existe vraiment et qu'il est maintenu, avant de l'installer.
- **Les affirmations sur les prix, limites et versions** des services : vérifiez dans leur documentation, elles changent.
- **Le comportement réel** : ouvrez l'application, sur téléphone et sur ordinateur.
- **Les tests** : un test qui passe peut ne rien prouver. Cassez volontairement le code une fois pour voir le test échouer.

## Ce que Claude Code ne fait jamais dans ce dépôt

Écrit dans `CLAUDE.md` : pousser sur `main`, fusionner, modifier une migration fusionnée, toucher la préproduction ou la production, mettre de vraies données personnelles dans le code, désactiver une sécurité pour faire passer un test.

## Demandes utiles, prêtes à copier

**Comprendre le projet**
- « Lis docs/ROADMAP.md et la fiche de la version en cours, puis dis-moi ce qui reste à faire et ce qui bloque. »
- « Explique-moi l'architecture de Kaïro en partant d'une requête : un fidèle ouvre l'application, que se passe-t-il, du domaine jusqu'à la base ? »

**Apprendre une notion**
- « /explique les Server Actions de Next.js »
- « Je ne comprends pas ce fichier. Explique-le-moi bloc par bloc, comme à un étudiant de deuxième année. »
- « Donne-moi un petit exercice pour vérifier que j'ai compris la RLS, puis corrige ma réponse. »

**Construire**
- « /tache V05-01 »
- « Écris d'abord les tests de cette fonction avec moi, un cas à la fois. »
- « Refactorise ce composant pour séparer la logique dans packages/core, sans changer le comportement, et lance les tests. »

**Vérifier**
- « /revue »
- « Cherche dans cette branche tout ce qui pourrait permettre à une église de voir les données d'une autre. »
- « Cette page est-elle utilisable par une personne âgée sur un petit téléphone ? Liste les problèmes. »

**Préparer une démonstration ou un point au pasteur**
- « Résume en langage simple, sans jargon, ce qui a été fait cette semaine d'après les commits de main, pour le point d'avancement au pasteur. »
