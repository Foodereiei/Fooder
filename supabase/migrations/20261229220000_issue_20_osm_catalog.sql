-- OSM catalog: anon may read searchable Shops and Food Courts.
-- Contributor Shops stay unsearchable. Anon still cannot import or approve.

alter table shops
  add column if not exists name_th text,
  add column if not exists name_en text;

grant select on table shops to anon;
grant select on table food_courts to anon;

create policy "anon reads searchable shops"
  on shops
  for select
  to anon
  using (searchable = true);

create policy "anon reads food courts"
  on food_courts
  for select
  to anon
  using (true);
