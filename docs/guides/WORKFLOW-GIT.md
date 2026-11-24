# Travailler à deux avec Git

## Le circuit d'une tâche

```
ticket V04-03 ──► branche feat/V04-03-qr-tournant ──► commits ──► demande de fusion
     ▲                                                                   │
     │                                                       CI verte + relecture de l'autre
     │                                                                   │
  Terminé ◄── préproduction mise à jour ◄── « Squash and merge » dans main ◄┘
```

### Pas à pas

```bash
# 1. Partir d'un main à jour
git checkout main
git pull

# 2. Créer la branche de la tâche
git checkout -b feat/V04-03-qr-tournant

# 3. Travailler par petits commits
git add -p                     # choisir précisément ce qu'on ajoute
git commit -m "feat(presences): jeton HMAC par fenêtre de 30 s"

# 4. Rester à jour avec main (au moins une fois par jour)
git fetch origin
git rebase origin/main         # résoudre les conflits s'il y en a

# 5. Pousser et ouvrir la demande de fusion
git push -u origin feat/V04-03-qr-tournant
gh pr create --fill            # le gabarit de demande de fusion s'ouvre
```

**Fusionner** (après l'approbation de l'autre développeur), **toujours avec cette commande**, jamais par le bouton de GitHub :

```bash
gh pr checks 42 && gh pr merge 42 --squash --delete-branch
```

`gh pr checks` sort en erreur si une vérification est **rouge ou encore en cours** : la fusion ne part alors pas. C'est notre seule barrière, car GitHub ne protège pas `main` sur notre offre (décision 23).

Après la fusion : `git checkout main && git pull && git branch -d feat/V04-03-qr-tournant`.

**Si la demande contenait une migration**, la lancer ensuite sur la préproduction : l'interrupteur automatique (`STAGING_MIGRATIONS`) est éteint, donc rien ne part tout seul. Sinon, la préproduction tourne avec un code plus récent que sa base, et peut tomber en panne.

```bash
gh workflow run "Migrations vers la préproduction" --ref main
gh run watch "$(gh run list --workflow "Migrations vers la préproduction" --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Lire le `--dry-run` dans le journal, puis vérifier la préproduction. Seul un humain lance cette commande (`CLAUDE.md` : jamais de commande sur la préproduction par Claude Code).

## Règles d'or

1. **On ne pousse jamais directement sur `main`**. Attention : rien ne l'empêche techniquement (pas de protection de branche sur notre offre, décision 23) ; c'est une règle d'équipe.
2. **On ne fusionne jamais sa propre demande sans l'approbation de l'autre.**
3. **Des demandes de fusion relisibles** : moins de 400 lignes modifiées pour une tâche seule ; environ 1 000 lignes au plus (hors tests et captures) pour un **lot** (voir plus bas). Au-delà, la relecture devient superficielle : on découpe (d'abord la migration et ses tests, puis l'écran).
4. **Une migration par tâche, trois au plus par lot**, et un seul développeur à la fois sur les migrations, pour éviter deux horodatages qui se croisent. Annoncez « je prends une migration » dans le canal.
5. Une demande de fusion en brouillon (« Draft ») peut être ouverte tôt pour montrer l'avancement et demander de l'aide.
6. On ne réécrit pas l'historique d'une branche que l'autre utilise (`push --force` interdit sur une branche partagée ; `--force-with-lease` toléré sur sa propre branche après un rebase).

## Travailler par lots (décidé le 19 novembre 2026)

Pour aller plus vite **sans** baisser la garde, plusieurs tâches d'une même version partent ensemble : une branche, une demande de fusion, une CI, une relecture, une fusion, une seule migration en préproduction.

1. **Un lot = un thème cohérent** : mêmes tables, mêmes écrans ou même parcours. Jamais deux versions dans un lot.
2. **Environ 8 h estimées au plus**, soit environ 1 000 lignes hors tests et captures, et trois migrations au plus.
3. **Les sujets sensibles restent seuls ou en petit lot** : RLS d'une nouvelle donnée personnelle, notes pastorales, dons nominatifs, enfants de moins de 14 ans, consentements (Loi 25). Ils méritent une relecture concentrée.
4. **Un commit par tâche** (avec `Refs: Vxx-yy`), et **une section par tâche** dans la description de la demande de fusion (Quoi, Comment tester). La colonne « État » de chaque tâche du lot passe à « En relecture (#N) », puis « Fait (#N) ». **« En relecture (#N) » s'écrit dans le dernier commit du lot, AVANT d'ouvrir la demande** (le numéro est le prochain numéro libre du dépôt : `gh pr list --state all --limit 1` + 1, vérifié après l'ouverture) : un commit poussé après l'ouverture relance toute la CI pour rien. « Fait (#N) » s'écrit au début du lot suivant.
5. **Rien ne change dans les exigences** : tests de chaque tâche, preuve par l'erreur pour la RLS, CI verte (règle 21), fiche à jour.
6. **Fusion par écrasement, comme toujours** (règle 21) : on annule un lot entier, pas une tâche seule. C'est acceptable parce que le lot est cohérent.
7. Nom de la branche : `feat/lot-<lettre ou numéro>-<thème>` (par exemple `feat/lot-A-fin-comptes`).

## Ouvrir une bonne demande de fusion

Le gabarit (`.github/pull_request_template.md`) demande :

- **Quoi** : la tâche (`V04-03`) et ce qui change, en deux phrases.
- **Pourquoi** : le lien avec le cahier ou l'architecture.
- **Comment tester** : les étapes pour que l'autre vérifie en local.
- **Captures d'écran** si l'interface change (téléphone et ordinateur).
- **Cases** : tests ajoutés, RLS vérifiée, textes dans `fr.json`, fiche de version cochée.

## Relire une demande de fusion

Relire, c'est **apprendre** autant que vérifier : c'est le meilleur moyen de connaître la partie du code que l'autre a écrite. Comptez 15 à 30 minutes. Relisez dans la journée : une demande qui attend bloque l'autre.

**Grille de relecture**

- [ ] Je comprends ce que fait le changement et pourquoi (sinon, je demande)
- [ ] La CI est verte
- [ ] J'ai lancé la branche en local et suivi « Comment tester »
- [ ] Sécurité : nouvelle table → RLS + tests ; données sensibles protégées ; aucun secret ; entrées validées par Zod côté serveur
- [ ] Architecture : pas de condition sur une communauté précise ; pas de couleur ni de texte en dur ; `getCell` et `hasModule` utilisés
- [ ] Les noms sont clairs et suivent les conventions
- [ ] Les cas d'erreur sont gérés (réseau, droits refusés, données vides)
- [ ] Les tests prouvent vraiment les critères d'acceptation
- [ ] L'interface correspond à la planche, sur téléphone et sur ordinateur

**Ton des commentaires** : on commente le code, pas la personne. Préfixez pour être clair :

- `bloquant :` doit être corrigé avant la fusion
- `suggestion :` à l'appréciation de l'auteur
- `question :` je veux comprendre
- `bravo :` ça aussi, ça se dit

Astuce : demandez d'abord à Claude Code `/revue` sur la branche, puis faites votre propre relecture. Claude Code trouve des oublis ; vous seul savez si le résultat correspond à ce que l'église attend.

## Résoudre un conflit

1. `git rebase origin/main` signale les fichiers en conflit.
2. Ouvrez chaque fichier, gardez la bonne version (souvent un mélange des deux), retirez les marqueurs `<<<<<<<`, `=======`, `>>>>>>>`.
3. `git add <fichier>` puis `git rebase --continue`.
4. Relancez les tests avant de pousser.
5. En cas de doute sur le code de l'autre : appelez-le. Deux minutes d'appel évitent une heure de bogue.

## Le rituel du dimanche soir (45 min)

| Durée | Sujet |
| --- | --- |
| 10 min | Démonstration de ce qui a été fusionné cette semaine |
| 10 min | Fiche de version : tâches cochées, critères, retard éventuel |
| 10 min | Rétrospective si une version se termine |
| 5 min | Point d'avancement au pasteur (rédigé par A, relu par B) |
| 10 min | Répartition des tâches de la semaine suivante ; mise à jour de « État du projet » dans `ROADMAP.md` |
