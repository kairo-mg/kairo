-- Correctif du 24 déc. 2026 · « Mot de passe actuel » demandé à quelqu'un qui n'a jamais choisi de mot de passe.
-- Supabase Auth donne un mot de passe ALÉATOIRE (empreinte bcrypt) à tout compte créé sans mot de passe : c'est le cas
-- des comptes créés par l'invitation personnelle d'un fidèle (member-invitations) et par la validation d'une demande du
-- QR imprimé (registration-requests), qui ne posaient pas la marque mot_de_passe_provisoire. my_password_state voyait
-- une empreinte sans marque et répondait « choisi » : Réglages demandait alors un mot de passe que la personne n'a
-- jamais eu (vu en production avec le pasteur principal, nommé après une inscription de ce genre).
--
-- Désormais, « choisi » demande une preuve que la personne a choisi le sien :
--   - la marque mot_de_passe_provisoire vaut false (posée quand elle l'enregistre : Réglages, activation admin) ;
--   - ou, pour les comptes plus anciens SANS marque, une invitation d'administration utilisée à cette adresse (l'écran
--     d'activation fait choisir le mot de passe ; ces comptes gardent l'ancien mot de passe exigé pour le changer).
-- Sans marque ni invitation utilisée : « aucun », le premier mot de passe se crée directement, comme après le QR.
-- Aucune donnée d'auth.users n'est modifiée ici.
create or replace function public.my_password_state()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce(u.encrypted_password, '') = '' then 'aucun'
    when u.raw_app_meta_data ->> 'mot_de_passe_provisoire' = 'false' then 'choisi'
    when u.raw_app_meta_data ->> 'mot_de_passe_provisoire' is null
      and exists (
        select 1 from public.invitations i
        where i.used_at is not null and i.email = lower(u.email)
      ) then 'choisi'
    else 'aucun'
  end
  from auth.users u
  where u.id = auth.uid();
$$;

revoke all on function public.my_password_state() from public, anon, authenticated, service_role;
grant execute on function public.my_password_state() to authenticated;
