-- V01-06 · Clé étrangère de kairo.churches.territory_id vers public.territories
--
-- Cette clé n'a pas pu être posée dans la migration du plan de contrôle : la table territories
-- n'existait pas encore. Cette migration est NOUVELLE parce qu'on ne modifie jamais une migration
-- déjà fusionnée (règle 12).
--
-- La clé est composite (community_id, territory_id) : une église ne peut être rattachée qu'à un
-- territoire de SA communauté. Quand territory_id est nul, rien n'est vérifié (une église peut ne pas
-- avoir de territoire), car une clé étrangère ignore une ligne dont une colonne est nulle.
alter table kairo.churches
  add constraint churches_territory_fk
  foreign key (community_id, territory_id)
  references public.territories (community_id, id)
  on delete restrict;
