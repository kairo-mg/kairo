# Bêta de Kaïro · guide des testeurs

**Du lundi 14 au dimanche 20 décembre 2026.** Merci d'essayer l'application avant son lancement le 31 décembre !

## Ce qu'il faut savoir

- **Tout est fictif.** Vous travaillez dans l'**Église test** : les personnes, les cultes et les dons sont inventés. Rien de ce que vous faites ne touche les vraies données de l'église. N'y mettez **aucune vraie personne** (ni nom, ni courriel, ni téléphone).
- **Votre accès.** Vous recevez une invitation par courriel. Suivez le lien, choisissez votre mot de passe, puis activez la **double authentification** (une application comme Google Authenticator ou Microsoft Authenticator sur votre téléphone). Elle est obligatoire pour l'administration.
- **Sur quel appareil.** L'administration se fait sur ordinateur ou tablette. L'espace des fidèles se teste sur **votre téléphone** : ajoutez-le à l'écran d'accueil (Réglages › Aide › Installer l'application).

## Votre mission (environ 20 minutes)

| Votre rôle | Faites ceci |
| --- | --- |
| Pasteur | Ouvrez le **Tableau de bord** : lisez les présences des dernières semaines. Ouvrez **Fidèles à suivre** et notez une visite fictive. |
| Super admin | Invitez un responsable fictif (**Invitations**), créez une tribu (**Tribus et départements**), puis déposez un fichier Excel inventé dans **Importer des membres**. |
| Trésorier | Dans **Dons**, saisissez la quête d'un dimanche passé, puis téléchargez le fichier Excel des dons dans **Exports**. |
| Accueil | Dans **Pointage accueil**, pointez trois personnes au prochain culte, dont un visiteur. |
| Responsable de tribu | Dans **Messages et annonces**, envoyez un message à votre tribu. |
| Responsable de département | Ouvrez **Demandes d'adhésion** et répondez à une demande. |
| Média | Dans **Lancer le direct**, mettez un lien de direct fictif, puis arrêtez-le. |
| Tout le monde, sur le téléphone | Ouvrez l'**Agenda**, enregistrez un culte, puis regardez **Moi**. |

## Ce que nous voulons savoir

Tout ce qui **bloque**, ce qui est **difficile** et ce qui **manque**. Il n'y a pas de mauvaise remarque.

- **Dans l'administration** : en bas du menu, **Donner mon avis**.
- **Sur le téléphone** : **Moi › Réglages › Aide › Donner mon avis**.
- Dites **sur quel écran** vous étiez et **ce que vous faisiez**. Une capture d'écran envoyée à Melki aide aussi.

Chaque retour est lu et classé : **bloquant** (corrigé avant le 31 décembre, sans exception), **important** (corrigé si le temps le permet), **plus tard** (pour 2027).

## Les dates

| Quand | Quoi |
| --- | --- |
| Lundi 14 décembre | Invitations envoyées ; séance d'une heure ensemble (en personne si possible) |
| Du 14 au 18 décembre | Vos missions et vos retours |
| Dimanche 20 décembre | Démonstration de la version corrigée au pasteur |

Une question, un blocage ? Écrivez à Melki ou à son associé.

---

## Pour l'équipe (pas pour les testeurs)

1. **Préproduction seulement.** Après les migrations (CI), coller dans l'éditeur SQL de `kairo-staging` : `supabase/seed-preprod.sql` (s'il n'est pas déjà passé), puis `supabase/seed-preprod-demo.sql` (modules, tribus, départements, 30 personnes fictives sans compte, 8 dimanches passés avec présences et quêtes, 4 dimanches à venir). Tous deux sont rejouables.
2. **Comptes.** Le premier super admin de l'Église test est invité par l'équipe Kaïro ; il invite ensuite chaque responsable avec son rôle (**Invitations**). Jamais de compte créé à la main dans la base.
3. **Tri.** Chaque soir, le super admin trie les retours (**Donner mon avis** › Retours reçus). Les bloquants deviennent des tâches V08-03.
4. À la fin de la semaine : aucune donnée de la bêta ne passe en production (la production est un projet distinct, V08-04).
