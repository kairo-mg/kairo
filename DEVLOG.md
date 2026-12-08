
# Journal de développement — Kaïro

Ce journal retrace les grandes étapes de mon travail et de mon suivi du projet Kaïro : **ce qui a évolué, pourquoi et ce qu'il reste à faire**. Les entrées les plus récentes sont présentées en premier.

Il distingue les modifications que j'ai réalisées sur ma branche `dev/kgv` des évolutions développées sur `main` par l'équipe.

## 8 décembre 2026 — Récupération des dernières évolutions de `main`

**Pourquoi ?**

Le développement commun de Kaïro a beaucoup avancé depuis ma dernière synchronisation. Le projet sur `main` intègre désormais l'essentiel des fonctionnalités prévues jusqu'à la version `0.7.0`. Je voulais remettre ma branche personnelle au niveau du code commun, tout en conservant mon environnement Docker et mes fichiers de documentation.

**Ce que j'ai fait**

- Récupération des mises à jour distantes de `main`.
- Merge de `origin/main` dans `dev/kgv`.
- Conservation de mes ajouts personnels : `Dockerfile`, `compose.yaml`, `.dockerignore`, `README.md` et `DEVLOG.md`.
- Mise à jour de `dev/kgv` sur GitHub à la suite de cette synchronisation.

**Ce que cette synchronisation apporte à ma branche**

- Les développements déjà intégrés à `main`, notamment les comptes et accès, les inscriptions, les espaces d'administration, les présences, le suivi pastoral et l'espace fidèle.
- Les évolutions du projet jusqu'à la version `0.7.0`, sans reproduire sur ma branche les tâches déjà réalisées par l'équipe.

**À retenir**

Il s'agit d'une **synchronisation du code existant**, pas du développement personnel de ces fonctionnalités. Aucun test d'exécution ni test de connexion à Supabase n'a été réalisé dans le cadre de cette mise à jour.

**Suite prévue**

- Examiner l'impact des changements récents sur la configuration Docker.
- Reprendre un ticket personnel en coordination avec l'équipe, en évitant de refaire un travail déjà présent sur `main`.
- Continuer à documenter les mises à jour importantes dans ce journal.

**Branche :** `dev/kgv` — **Synchronisée avec `main`**

---

## 5 et 6 décembre 2026 — Point de suivi avant synchronisation

**Contexte**

La branche `main` a continué d'évoluer rapidement, avec de nouvelles interfaces et des fonctionnalités destinées au pilote. La version du projet a atteint `0.7.0`.

**Point de suivi**

- Prise en compte de l'écart grandissant entre `main` et `dev/kgv`.
- Nécessité de récupérer le code commun avant de commencer un nouveau chantier personnel.
- Maintien de Docker et de la documentation comme contributions propres à ma branche.

**Branche :** `dev/kgv` — **Pas de merge ce week-end**

---

## 28 et 29 novembre 2026 — Semaine sans merge

**Pourquoi cette pause ?**

Le projet commun poursuit son évolution sur `main`. De mon côté, je conserve `dev/kgv` comme espace de travail personnel, sans y intégrer de nouvelle version du code cette semaine.

**Bilan de la semaine du 23 au 29 novembre**

- Aucun merge de `main` vers `dev/kgv`.
- Pas de nouveau développement attribué à ma branche dans cette entrée.
- Les prochaines interventions devront tenir compte des fonctionnalités déjà ajoutées par l'équipe.

**Branche :** `dev/kgv` — **Aucune fusion cette semaine**

---

## 21 et 22 novembre 2026 — Suivi de l'avancement du projet

**Contexte**

Après la création de ma branche personnelle, le travail continue principalement sur `main`. La priorité est de garder une vue claire des évolutions du projet avant de reprendre un ticket.

**Point de suivi**

- Distinction entre le travail commun livré sur `main` et mes propres ajouts sur `dev/kgv`.
- Identification des prochains sujets à reprendre : intégration Docker et évolution de la plateforme.
- Pas de nouvelle fonctionnalité revendiquée dans cette entrée.

**Branche :** `dev/kgv` — **Suivi sans merge**

---

## 14 novembre 2026 — Synchronisation avec `main` et création de `dev/kgv`

**Pourquoi ?**

Récupérer les évolutions disponibles sur `main` tout en conservant la configuration Docker préparée auparavant. Disposer ensuite d'une branche personnelle pour organiser mes contributions.

**Ce que j'ai fait**

- Correction du formatage de `compose.yaml` avec Prettier.
- Intégration des modifications de `main` dans `chore/docker-dev` via la PR #52.
- Renommage de `chore/docker-dev` en `dev/kgv`, en local et sur GitHub.
- Configuration du suivi de la branche distante `origin/dev/kgv`.
- Préparation d'une documentation plus claire autour de Docker et du journal de développement.

**Branche :** `dev/kgv` — **Première synchronisation terminée**

---

## 7 novembre 2026 — Ajout de Docker

**Pourquoi ?**

Mettre en place un environnement de développement commun et faciliter le lancement de l'application web sans devoir installer séparément Node.js et pnpm sur chaque ordinateur.

**Ce que j'ai fait**

- Ajout du `Dockerfile` pour préparer l'environnement Next.js.
- Ajout de `compose.yaml` pour définir le service web et son port local.
- Ajout de `.dockerignore` pour exclure les dépendances, fichiers générés et fichiers sensibles du contexte de build.
- Ouverture d'un suivi documentaire pour expliquer l'utilité de ces fichiers et les changements importants.

**Branche :** `chore/docker-dev` — **Premiers fichiers Docker ajoutés**

---

*Signé < KGV />*
