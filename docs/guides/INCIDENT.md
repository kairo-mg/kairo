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
