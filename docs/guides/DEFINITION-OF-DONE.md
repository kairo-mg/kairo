# Définition de « terminé »

Une tâche n'est **terminée** que si **toutes** les cases ci-dessous sont vraies. « Ça marche chez moi » ne suffit pas.

## Pour chaque tâche

**Fonctionnel**
- [ ] Ce que demande la tâche est fait, tel que décrit dans la fiche de version (et le cahier)
- [ ] L'interface correspond à la planche v1.6, sur téléphone (360 px) et sur ordinateur
- [ ] Les cas d'erreur sont gérés avec un message clair et bienveillant (réseau absent, droits refusés, liste vide)

**Sécurité**
- [ ] Toute nouvelle table a `community_id`, `church_id`, la RLS activée, ses politiques et ses tests d'isolation
- [ ] Toute entrée est validée par Zod côté serveur
- [ ] Aucun secret dans le code ; aucune donnée personnelle réelle dans les tests ou les données de test
- [ ] Les données sensibles (notes, dons nominatifs) restent invisibles aux rôles non autorisés, **prouvé par un test**

**Qualité**
- [ ] Tests écrits et verts (voir [TESTS.md](TESTS.md))
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:db` passent ; la CI est verte
- [ ] Aucun texte en dur : tout est dans `fr.json`
- [ ] Accessibilité de base : boutons de 44 px, libellés sur les champs, contraste suffisant, navigation au clavier dans l'administration
- [ ] Types de la base régénérés si une migration a été ajoutée

**Équipe**
- [ ] Relue et approuvée par l'autre développeur
- [ ] Fusionnée dans `main` (« Squash and merge »), branche supprimée
- [ ] Vérifiée sur la préproduction après le déploiement
- [ ] Tâche cochée dans la fiche de version ; ticket fermé

## Pour chaque version

- [ ] Toutes les tâches **E** terminées ; les tâches **S** terminées ou reportées **par écrit**
- [ ] Tous les critères d'acceptation cochés
- [ ] Démonstration faite
- [ ] `CHANGELOG.md` à jour, version dans `package.json`, étiquette `vX.Y.Z` posée, release GitHub créée
- [ ] Rétrospective écrite dans la fiche
- [ ] Si un écart avec le cahier est apparu : noté, discuté avec le pasteur, cahier à mettre à jour
