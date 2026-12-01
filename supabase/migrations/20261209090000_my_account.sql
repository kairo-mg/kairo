-- Lot G2 · « Mon compte » dans l'administration : « Mes accès et mes données ». La personne voit le journal de SES
-- consultations sensibles (notes confidentielles, visites pastorales, dons nominatifs… : les lectures journalisées
-- 'read_sensitive' de audit_log), par jour et par sorte, sur 90 jours. Transparence (Loi 25) : elle sait ce que le
-- journal retient d'elle. Jamais le contenu, ni la fiche consultée : un nombre par sorte et par jour.

create function public.my_sensitive_reads(p_church uuid)
returns table (day date, kind text, reads integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_person uuid;
begin
  if not public.my_session_is_active() or not public.has_aal2() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  v_person := public.current_person_id((select c.community_id from kairo.churches c where c.id = p_church));
  if v_person is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return query
    select (a.at at time zone 'UTC')::date, a.table_name, count(*)::integer
    from public.audit_log a
    where a.actor_person_id = v_person and a.church_id = p_church and a.action = 'read_sensitive'
      and a.at > now() - interval '90 days'
    group by 1, 2
    order by 1 desc, 2
    limit 200;
end;
$$;

-- Lot E4 · « Appareils connectés » dans l'espace fidèle : déconnecter un de SES autres appareils. Comme
-- revoke_my_session (V02-16), sans exiger la double authentification (un fidèle n'en a pas) : on ne fait que RETIRER un
-- accès, et seulement à soi. La session de la demande doit être encore active.
create function public.revoke_my_device(p_session uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.my_session_is_active() then
    raise exception 'Session inactive' using errcode = '42501';
  end if;
  if p_session = nullif((select auth.jwt()) ->> 'session_id', '')::uuid then
    raise exception 'Cet appareil se déconnecte par « Se déconnecter »' using errcode = '23514';
  end if;
  delete from auth.sessions s where s.id = p_session and s.user_id = (select auth.uid());
  if not found then
    raise exception 'Appareil inconnu' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.my_sensitive_reads(uuid), public.revoke_my_device(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.my_sensitive_reads(uuid), public.revoke_my_device(uuid) to authenticated;
