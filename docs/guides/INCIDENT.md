# Procédure d'incident

À imprimer et à garder sur soi le dimanche. **Restez calmes : l'église peut toujours pointer sur papier.**

## Qui appeler

| Rôle | Personne | Téléphone |
| --- | --- | --- |
| Responsable de garde (dimanche) | *à remplir* | *à remplir* |
| Second | *à remplir* | *à remplir* |
| Contact à l'église (pasteur ou accueil) | *à remplir* | *à remplir* |

## 1. Constater (5 minutes)

- [ ] Ouvrir l'application sur deux appareils, deux réseaux (Wi-Fi et données mobiles)
- [ ] Regarder Sentry (erreurs des dernières minutes)
- [ ] Regarder l'état de Supabase et de Vercel (`status.supabase.com`, `vercel-status.com`)
- [ ] Noter l'heure de début et ce qui ne marche pas

## 2. Protéger le culte

- L'accueil passe au **pointage sur papier** (liste imprimée) : les présences seront saisies plus tard.
- Si le direct est concerné : l'équipe média publie le lien elle-même sur les réseaux de l'église.
- Prévenir le contact de l'église en une phrase : « Un problème technique, on s'en occupe, utilisez la liste papier. »

## 3. Réparer

| Cas | Action |
| --- | --- |
| Une mise en production récente a cassé quelque chose | Dans Vercel, **revenir au déploiement précédent** (« Instant Rollback ») |
| Service du fournisseur en panne | Attendre ; rien à faire de notre côté ; informer l'église |
| Un module défaillant | Le **désactiver** (page Accès et modules) : il disparaît sans redéploiement |
| Données abîmées | **Ne rien toucher en production.** Restaurer la sauvegarde dans un nouveau projet, comparer, puis décider à deux |
| Soupçon de fuite de données | Révoquer les clés concernées, retirer les accès, prévenir le pasteur et le responsable de la protection des renseignements : **l'église doit inscrire l'incident à son registre** et peut devoir le déclarer (Loi 25) |

**Jamais** de correction de code écrite en urgence et poussée sans relecture : on revient en arrière d'abord, on corrige ensuite, en semaine.

## Remplacement d'urgence d'un pasteur principal ou d'un super admin (« bris de glace », décision 37)

Le cas : la personne n'est plus joignable (départ, décès, compte perdu ou volé), et le rôle ne peut plus être transféré
de façon normale (le pasteur principal transfère lui-même son rôle ; un super admin invite son successeur). **Ce n'est
pas une procédure du dimanche matin** : elle prend au moins 72 heures, et c'est voulu.

**Avant le pilote (une seule fois)** : l'église désigne **par écrit** au moins deux contacts de confiance, membres de
l'église (par exemple deux anciens du conseil), avec un téléphone sur leur fiche. On les enregistre :
`pnpm admin:ouvrir-eglise ajouter-contact-confiance --eglise <uuid> --courriel <adresse> --note "<qui est-ce>" --operateur "<votre nom>"`.
On les revoit chaque année, et quand un contact quitte l'église (`retirer-contact-confiance`).

**Le jour où ça arrive** (deux personnes de l'équipe Kaïro, A et B) :

1. **A reçoit la demande** (courriel, appel) et la note avec son motif. A ne fait confiance à **aucune** adresse ni
   aucun numéro donné dans la demande elle-même.
2. **A enregistre la demande** :
   `pnpm admin:ouvrir-eglise demander-remplacement --eglise <uuid> --role pasteur-principal|super-admin --sortant <adresse> --entrant <adresse> --motif "<motif>" --operateur "A"`.
   La base refuse sans deux contacts de confiance. Un avis part aussitôt par courriel à la personne remplacée, à la
   personne qui reçoit le rôle, au pasteur principal, aux super admins et aux contacts de confiance.
3. **B appelle un contact de confiance**, au numéro **enregistré** (`etat-urgence --eglise <uuid>`), jamais à un numéro
   donné par la demande. B vérifie que le contact connaît la situation et approuve. Puis :
   `pnpm admin:ouvrir-eglise confirmer-remplacement --demande <uuid> --contact <uuid> --canal telephone --operateur "B"`.
   La base refuse si B a le même nom que A, si le contact est l'une des deux personnes concernées, ou si le canal est
   le courriel.
4. **Pendant 72 heures**, on attend. Si quelqu'un répond à l'avis (« c'est faux », « je suis joignable ») :
   `annuler-remplacement --demande <uuid> --motif "<pourquoi>" --operateur "<nom>"`. L'église est avertie.
5. **Après 72 heures**, sans opposition :
   `pnpm admin:ouvrir-eglise appliquer-remplacement --demande <uuid> --operateur "B"`. L'ancien rôle est archivé, le
   nouveau est créé, l'église est avertie. Le script liste les accès particuliers donnés par l'ancien titulaire : le
   nouveau pasteur principal les revoit (Administration › Accès particuliers).
6. **Si le compte a été volé** : dans Supabase (Authentication › Users), fermer les sessions de l'ancien compte et
   retirer son facteur de double authentification. Prévenir le pasteur : l'église inscrit l'incident à son registre
   (Loi 25).
7. Une note d'incident (section 4).

**Limite** : jusqu'à la console (1.1.0), « A » et « B » sont des noms saisis dans le script. La base refuse le même nom
deux fois ; c'est à l'équipe de respecter la règle des deux personnes réelles.

## 4. Après l'incident (dans les 48 h)

Une note de 10 lignes dans `docs/incidents/AAAA-MM-JJ-titre.md` :

- Ce qui s'est passé, avec les heures
- L'effet sur l'église (qui, combien de temps)
- La cause
- Ce qui l'a résolu
- Ce qu'on change pour que ça n'arrive plus (un ticket par action)

Pas de recherche de coupable : on cherche ce qui a permis l'erreur.

## Test de restauration

| Date | Sauvegarde restaurée | Durée totale | Résultat | Par |
| --- | --- | --- | --- | --- |
| *à remplir en 0.8.0* | | | | |
