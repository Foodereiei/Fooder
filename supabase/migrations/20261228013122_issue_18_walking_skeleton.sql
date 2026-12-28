-- Round-one catalog: Food Court, Shop, Submission, photo Storage.
-- Postgres stores the photo path only.

create type shop_kind as enum ('storefront', 'cart', 'delivery_only');
create type shop_source as enum ('osm', 'contributor');
create type submission_status as enum ('pending', 'approved', 'rejected', 'hidden');

create table food_courts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  osm_id text unique
);

create table shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind shop_kind not null,
  food_court_id uuid references food_courts (id),
  latitude double precision,
  longitude double precision,
  landmark text,
  opening_hours text,
  order_link text,
  source shop_source not null,
  searchable boolean not null default false,
  osm_id text unique
);

create table submissions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id),
  dish_name text not null,
  photo_path text not null,
  price numeric,
  status submission_status not null default 'pending'
);

alter table food_courts enable row level security;
alter table shops enable row level security;
alter table submissions enable row level security;

-- Deny by default. Anon may read approved Submissions only.
revoke all on table food_courts from anon, authenticated;
revoke all on table shops from anon, authenticated;
revoke all on table submissions from anon, authenticated;

grant select on table submissions to anon;

create policy "anon reads approved submissions"
  on submissions
  for select
  to anon
  using (status = 'approved');

insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;
