-- Contributor form: anon may create Food Courts, contributor Shops,
-- pending Submissions, and upload photos. Anon still cannot read pending
-- Submissions, change Approval, update Shops, or mark a Shop searchable.

grant insert on table food_courts to anon;
grant insert on table shops to anon;
grant insert on table submissions to anon;

create policy "anon inserts food courts"
  on food_courts
  for insert
  to anon
  with check (true);

create policy "anon inserts contributor shops"
  on shops
  for insert
  to anon
  with check (source = 'contributor' and searchable = false);

create policy "anon inserts pending submissions"
  on submissions
  for insert
  to anon
  with check (status = 'pending');

create policy "anon uploads photos"
  on storage.objects
  for insert
  to anon
  with check (bucket_id = 'photos');
