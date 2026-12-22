-- Informations à jour pour tous les fidèles (22 déc.) · L'empreinte de ce que l'espace fidèle affiche.
-- L'application ouverte l'interroge toutes les 20 secondes (app/api/fidele/version) : quand l'empreinte change (une
-- annonce reçue ou retirée, une notification, le direct qui commence ou s'arrête, un programme ajouté, déplacé ou
-- retiré), l'écran se met à jour sans rechargement. Rien d'autre ne sort : un md5, jamais le contenu.
--
-- Pourquoi pas Supabase Realtime : le jeton de session est dans un cookie HttpOnly (packages/db/src/session.ts), le
-- navigateur ne peut donc pas s'abonner avec les droits de la personne, et l'adresse de la base ne se trouve que côté
-- serveur (getCell, règle 9). Une question légère au serveur garde ces deux règles.
--
-- SECURITY INVOKER : aucun droit nouveau. Elle compose my_notifications, my_messages, my_home_church et
-- current_live_session, qui gardent leurs vérifications, et lit services par la RLS de la personne (services_read).
-- null : pas de fiche dans cette communauté, ou session inactive.
create function public.fidele_version(p_community uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id(p_community);
  v_church uuid;
  v_empreinte text;
begin
  if v_person is null or not public.my_session_is_active() then
    return null;
  end if;
  select c.church_id into v_church from public.my_home_church(p_community) c;

  select concat_ws('|',
    v_church,
    -- Les notifications (nouveau message, direct, anniversaire, avis) : leur liste, pas leur lecture (lire une
    -- notification ne doit pas relancer l'écran)
    (select string_agg(n.id::text, ',' order by n.id) from public.my_notifications(p_community) n),
    -- Les messages reçus encore visibles : un message retiré par l'auteur disparaît de la liste
    (select string_agg(m.id::text, ',' order by m.id) from public.my_messages(p_community) m),
    -- Le direct en cours de son église (rien quand il s'arrête)
    (select l.id::text from public.current_live_session(v_church) l limit 1),
    -- Les programmes de son église qu'elle peut voir, de la veille aux 100 jours suivants (l'agenda en montre trois
    -- mois) : un ajout, un changement d'heure, de titre ou de lieu, un retrait
    (select string_agg(concat_ws('/', s.id, s.title, s.starts_at, s.ends_at, s.location), ',' order by s.id)
     from public.services s
     where s.church_id = v_church and s.archived_at is null
       and s.ends_at > now() - interval '1 day' and s.starts_at < now() + interval '100 days')
  ) into v_empreinte;
  return md5(v_empreinte);
end;
$$;

revoke all on function public.fidele_version(uuid) from public, anon, authenticated, service_role;
grant execute on function public.fidele_version(uuid) to authenticated;
