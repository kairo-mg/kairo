# Sécurité dans la base : le guide de la RLS

## L'idée en une phrase

La clé publique de Supabase est dans le navigateur de tout le monde : n'importe qui peut donc envoyer des requêtes à la base. **Ce qui protège les données, ce n'est pas l'interface, ce sont les politiques RLS** (Row Level Security, sécurité au niveau des lignes) : pour chaque ligne, la base décide si la personne connectée a le droit de la lire ou de la modifier.

Le cahier (section 3) le promet à l'église : *« Même en cas d'erreur dans l'écran, une personne ne peut pas lire des données hors de son périmètre. »*

## Les règles

1. **RLS activée sur toutes les tables**, sans exception. Une table sans politique est fermée à tous : c'est le bon point de départ.
2. **Une politique par action et par type de lecteur** (`select`, `insert`, `update`, `delete`), avec un nom clair.
3. **Jamais de politique `using (true)`** sur des données personnelles.
4. Les conditions de droits passent par les fonctions communes (`has_role`, `in_scope`, `current_person_id`) : on ne réécrit pas la logique dans chaque politique.
   - **`has_role` est sûr par défaut** : sans `p_scope_id`, seuls les rôles sur **toute l'église** comptent. `has_role(church_id, array['tribe_leader'])` répond donc **non** à un responsable de tribu : pour sa tribu, passer le `p_scope_id` (ou `in_scope`).
   - `in_scope(membership)` suit la ligne « Fiches de sa tribu » de la matrice ci-dessous (la partie tribu arrive en 0.3.0).
5. Les fonctions `SECURITY DEFINER` (qui s'exécutent avec les droits de leur créateur) : `set search_path = ''`, noms de tables complets (`public.memberships`), vérification des droits **au début** de la fonction. On les utilise pour : les lectures journalisées (notes), les agrégats anonymes (Vertumètre), les lectures publiques minimales (thème par domaine).
6. **Tout droit d'administration exige la double authentification** (V02-11) : `has_role` et `is_principal_pastor` répondent **non** sans `aal2` (`public.has_aal2()`). Une politique qui passe par elles est donc fermée à un mot de passe volé, sans rien ajouter. Une politique qui n'utilise **pas** ces fonctions pour un droit d'administration doit appeler `public.has_aal2()` elle-même. Seules les données de la personne elle-même (sa fiche, ses appartenances) restent lisibles en `aal1` (les fidèles se connectent par code).
7. **Le `GRANT` d'abord, la RLS ensuite.** Postgres vérifie le droit sur la TABLE avant les politiques : une table sans `GRANT` répond « permission denied » (42501), même avec de bonnes politiques. Chaque migration qui crée une table écrit son `grant select … to authenticated` (si elle a des politiques de lecture) ; aucun droit par défaut n'est donné, ni en local ni sur Supabase hébergé (migration `explicit_table_grants`, trouvé en préproduction le 18 novembre 2026). Le test `supabase/tests/grants.test.sql` le vérifie.
8. **La clé secrète contourne la RLS.** Son usage (tâches planifiées, crochets) est rare, côté serveur, et chaque usage est commenté.

## Le modèle d'une politique

Exemple : qui peut lire une appartenance (`memberships`) ?

```sql
alter table public.memberships enable row level security;

-- Le droit sur la TABLE (vérifié avant les politiques) : lecture seulement, la RLS choisit les lignes
grant select on public.memberships to authenticated;

-- La personne voit sa propre appartenance
create policy memberships_select_self on public.memberships
  for select to authenticated
  using (person_id = public.current_person_id(community_id));

-- Le pasteur et le super admin voient les appartenances de leur église.
-- L'accueil utilise welcome_directory pour les noms et contacts (décision lot 9).
create policy memberships_select_church_staff on public.memberships
  for select to authenticated
  using (public.has_role(church_id, array['pastor','super_admin']::public.app_role[]));

-- Un responsable de tribu voit les appartenances de sa tribu
create policy memberships_select_tribe_leader on public.memberships
  for select to authenticated
  using (public.in_scope(id));
```

Les politiques `select` s'additionnent (si une seule dit oui, la ligne est visible). Pour `insert` et `update`, pensez à `with check` : il vérifie la ligne **après** modification (empêche par exemple de changer le `church_id` d'une ligne pour la « déplacer » chez soi).

## Le modèle d'un test d'isolation (pgTAP)

```sql
begin;
select plan(3);

-- Se mettre dans la peau du responsable de la Tribu 1 (données de test)
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uuid du responsable>","aal":"aal2"}';

select results_eq(
  $$ select count(*)::int from public.memberships where church_id = '<uuid Saint-Hyacinthe>' $$,
  array[4],
  'le responsable de la Tribu 1 voit les 4 membres de sa tribu'
);

select is_empty(
  $$ select 1 from public.memberships where church_id = '<uuid église test>' $$,
  'il ne voit aucune appartenance de l''église test'
);

select throws_ok(
  $$ update public.memberships set status = 'member' where id = '<uuid d''un membre>' $$,
  null, null,
  'il ne peut pas officialiser un membre'
);

select * from finish();
rollback;
```

(Selon la politique, un `update` interdit peut ne rien modifier au lieu de lever une erreur : testez alors que la ligne n'a pas changé.)

Des aides comme `tests.authenticate_as('pasteur@test.local')` rendent ces tests plus lisibles : créez-les en 0.2.0 dans `supabase/tests/_helpers.sql`.

## La matrice à garder verte

Pour chaque table sensible, la CI doit prouver ce tableau (extrait du cahier, sections 3 et 8) :

| Données | Fidèle | Resp. tribu | Resp. département | Accueil | Trésorier | Pasteur | Super admin | Autre église |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sa propre fiche | ✅ | — | — | — | — | — | — | — |
| Fiches de sa tribu | ❌ | ✅ | ❌ | Nom et contact par RPC | ❌ | ✅ | ✅ | ❌ |
| Notes confidentielles | ❌ | ✅ sa tribu | ❌ sauf délégation | ❌ | ❌ | ✅ principal ; adjoint ❌ sauf délégation | ❌ sauf délégation | ❌ |
| Notes en dossier restreint | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ principal seul | ❌ | ❌ |
| Dons nominatifs | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ sauf délégation | ❌ sauf délégation | ❌ |
| Totaux des dons | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ |
| Journal d'audit | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ lecture | ❌ |

**Décidé (décision 21, 6 novembre 2026).** Nous appliquons la règle la plus protectrice (cahier, section 8) : le super admin n'a accès ni aux notes confidentielles, ni aux dons nominatifs. Seul le pasteur principal peut accorder l'accès à une personne nommée (**délégation**, journalisée, avec `aal2`, la personne est avisée) ; le super admin ne peut jamais se l'accorder, ni se donner un rôle sensible. À reporter dans le cahier v1.8.

## Les pièges classiques

| Piège | Conséquence | Parade |
| --- | --- | --- |
| Oublier `enable row level security` | Table ouverte à tous | Test automatique « toutes les tables ont la RLS » (0.1.0) |
| Utiliser la clé secrète dans un composant | Toute la base exposée | Jamais de `NEXT_PUBLIC_` sur une clé secrète ; revue |
| Politique qui filtre par `church_id` passé par le client | La personne choisit l'église qu'elle veut lire | Toujours dériver les droits de `auth.uid()`, jamais d'un paramètre |
| Oublier `with check` | On peut déplacer une ligne vers une autre église | `with check` sur chaque politique `insert` et `update` |
| Fonction `SECURITY DEFINER` sans `search_path` | Détournement possible de la fonction | `set search_path = ''` |
| Vue sans `security_invoker` | La vue contourne la RLS des tables | `create view … with (security_invoker = true)` |
| Droits par défaut de Supabase : `TRUNCATE` (et `TRIGGER`, `REFERENCES`, `MAINTAIN`) pour `anon` et `authenticated` | **`TRUNCATE` ne passe pas par la RLS** : un compte qui ne voit aucune ligne peut vider la table | Retirés sur toutes les tables de `public` et dans les droits par défaut (V02-04) ; garde-fou `privileges.test.sql` |
| Ouvrir l'écriture « en attendant » | Un chemin d'écriture sans les garde-fous de sa tâche (rôles sensibles, invitations) | `insert`, `update`, `delete` retirés tant que la tâche qui écrit n'est pas faite ; elle redonne le droit explicitement, avec ses tests |
| Politique lente (sous-requête par ligne) | Tableau de bord lent | Fonctions `STABLE`, index sur les colonnes des conditions |

## Accueil : projections minimales (lot 9)

La RLS filtre des lignes, pas des colonnes. Pour empêcher la lecture des naissances par l’accueil, `in_scope` et la lecture des foyers ne lui ouvrent plus les lignes complètes des tiers. `welcome_directory` fournit uniquement noms et coordonnées ; `checkin_household` fournit les noms du foyer pour le pointage. Ces fonctions exigent les rôles autorisés et `aal2`, et la seconde exige le module Présences. Les droits propres à la personne et à ses autres rôles restent indépendants. L’affectation d’une tribu reste une action autorisée, sans donner accès aux adhésions personnelles.
