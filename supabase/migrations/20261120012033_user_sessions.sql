-- V02-16 · Les appareils connectés d'une personne, et la déconnexion à distance (cahier 6.6).
--
-- Supabase Auth garde une session par appareil (auth.sessions). Une personne voit SES sessions, et seulement elles :
--   - my_sessions()               : ses appareils, sans l'adresse IP (minimisation, Loi 25 : le navigateur et la
--                                   dernière activité suffisent pour reconnaître un appareil) ;
--   - revoke_my_session(session)  : déconnecte UN de ses autres appareils (pas celui-ci : il a « Se déconnecter ») ;
--                                   double authentification exigée (aal2), comme toute l'administration ;
--   - my_session_is_active()      : la session de ce jeton existe-t-elle encore ? Le gabarit de l'administration la
--                                   vérifie à chaque page : un appareil déconnecté à distance est renvoyé à la connexion
--                                   dès sa requête suivante, sans attendre la fin de son jeton (une heure au plus).
-- Supprimer la session supprime aussi ses jetons de rafraîchissement (clé étrangère « on delete cascade » de Supabase).
-- « Tous les autres appareils » passe par Supabase Auth lui-même (signOut, portée « others »).
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

create function public.my_sessions()
returns table (id uuid, created_at timestamptz, last_active_at timestamptz, user_agent text, is_current boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         s.created_at,
         -- refreshed_at est enregistré sans fuseau par Supabase Auth : c'est de l'UTC
         greatest(s.created_at, s.updated_at, (s.refreshed_at at time zone 'UTC')),
         s.user_agent,
         s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
  from auth.sessions s
  where s.user_id = (select auth.uid())
    and (s.not_after is null or s.not_after > now())
  order by 3 desc;
$$;

create function public.revoke_my_session(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_aal2() then
    raise exception 'Double authentification exigée' using errcode = 'insufficient_privilege';
  end if;
  if p_session = nullif((select auth.jwt()) ->> 'session_id', '')::uuid then
    raise exception 'Cet appareil se déconnecte par « Se déconnecter »' using errcode = 'check_violation';
  end if;
  -- Seulement une session de la personne connectée : celle d'un autre compte n'est jamais trouvée
  delete from auth.sessions s where s.id = p_session and s.user_id = (select auth.uid());
  if not found then
    raise exception 'Appareil inconnu' using errcode = 'no_data_found';
  end if;
end;
$$;

create function public.my_session_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
      and s.user_id = (select auth.uid())
      and (s.not_after is null or s.not_after > now())
  );
$$;

revoke all on function public.my_sessions() from public, anon, authenticated, service_role;
revoke all on function public.revoke_my_session(uuid) from public, anon, authenticated, service_role;
revoke all on function public.my_session_is_active() from public, anon, authenticated, service_role;
grant execute on function public.my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;
grant execute on function public.my_session_is_active() to authenticated;
