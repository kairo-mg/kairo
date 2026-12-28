-- Informations à jour pour tous les fidèles (choix de Melki, 28 déc.) · Une personne qui arrive dans une église voit
-- les ANNONCES DE L'ACCUEIL encore en cours, envoyées avant son arrivée.
--
-- Une exception étroite à la décision 13 (« audience calculée puis figée ») :
--   - seulement les messages à TOUTE l'église (cible « church »), affichés sur l'accueil, envoyés il y a moins de
--     30 jours (la même fenêtre que l'accueil, my_messages) ;
--   - seulement si la personne répond AUJOURD'HUI au public du message (private.message_audience : statuts, sexe, âge,
--     et jamais un enfant pour un filtre d'adultes) ;
--   - les messages ciblés (tribu, département, responsables) restent figés à l'envoi ;
--   - ni notification ni courriel : l'annonce apparaît sur l'accueil et dans « Messages », la cloche ne sonne pas
--     pour des nouvelles déjà anciennes (règle 16, pas d'avalanche à l'arrivée).
-- Le moment : une appartenance qui DEVIENT active (créée, revenue d'une archive, ou d'un statut « parti » ou
-- « transféré »). Une appartenance déjà active qui change de statut ne reçoit rien de plus.
create function private.add_current_announcements()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is not null or new.status in ('transferred', 'left') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.archived_at is null and old.status not in ('transferred', 'left') then
    return new;
  end if;

  insert into public.message_recipients (community_id, church_id, message_id, person_id, email_status)
  select msg.community_id, msg.church_id, msg.id, new.person_id, 'skipped'
  from public.messages msg
  where msg.church_id = new.church_id
    and msg.status = 'sent' and msg.archived_at is null
    and msg.show_on_home and msg.sent_at > now() - interval '30 days'
    and msg.audience -> 'cible' ->> 'type' = 'church'
    and exists (select 1 from private.message_audience(new.church_id, msg.audience) a where a.membership_id = new.id)
  on conflict (message_id, person_id) do nothing;
  return new;
end;
$$;

revoke all on function private.add_current_announcements() from public, anon, authenticated, service_role;

create trigger add_current_announcements
  after insert or update of status, archived_at on public.memberships
  for each row execute function private.add_current_announcements();
