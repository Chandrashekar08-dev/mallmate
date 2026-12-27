-- MallMate Phase 2: Core Schema, Views, Indexes, and Integrity Triggers

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('super_admin', 'mall_admin');
  end if;
end $$;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Malls
create table if not exists public.malls (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  name text not null check (char_length(name) between 2 and 120),
  city text not null check (char_length(city) between 2 and 80),
  address text not null check (char_length(address) between 4 and 240),
  opening_hours jsonb not null default '{}'::jsonb,
  image_url text check (image_url is null or char_length(image_url) <= 500),
  is_demo boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. User Roles
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  mall_id uuid references public.malls(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_roles_scope_check check (
    (role = 'super_admin' and mall_id is null) or
    (role = 'mall_admin' and mall_id is not null)
  ),
  constraint user_roles_unique unique nulls not distinct (user_id, role, mall_id)
);
create index if not exists idx_user_roles_user_id on public.user_roles(user_id);
create index if not exists idx_user_roles_mall_id on public.user_roles(mall_id);

-- 4. Floors
create table if not exists public.floors (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  code text not null check (char_length(code) between 1 and 10),
  name text not null check (char_length(name) between 1 and 80),
  level_index int not null,
  is_parking boolean not null default false,
  created_at timestamptz not null default now(),
  constraint floors_mall_code_unique unique (mall_id, code)
);
create index if not exists idx_floors_mall_id on public.floors(mall_id);

-- 5. Floor Maps
create table if not exists public.floor_maps (
  id uuid primary key default gen_random_uuid(),
  floor_id uuid not null unique references public.floors(id) on delete cascade,
  svg_path text not null check (char_length(svg_path) between 1 and 300),
  width numeric not null check (width > 0),
  height numeric not null check (height > 0),
  metres_per_unit numeric not null default 0.1 check (metres_per_unit > 0),
  updated_at timestamptz not null default now()
);

-- 6. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(name) between 2 and 80),
  icon text not null check (char_length(icon) between 1 and 50),
  keywords text[] not null default '{}'
);

-- 7. Navigation Nodes
create table if not exists public.nav_nodes (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  floor_id uuid not null references public.floors(id) on delete cascade,
  x numeric not null,
  y numeric not null,
  kind text not null check (kind in ('walkway', 'place', 'parking_zone', 'parking_slot', 'elevator', 'escalator', 'stairs', 'ramp', 'entrance', 'exit', 'locator')),
  label text check (label is null or char_length(label) <= 120),
  connector_group text check (connector_group is null or char_length(connector_group) <= 80)
);
create index if not exists idx_nav_nodes_mall_id on public.nav_nodes(mall_id);
create index if not exists idx_nav_nodes_floor_id on public.nav_nodes(floor_id);

-- 8. Navigation Edges
create table if not exists public.nav_edges (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  from_node uuid not null references public.nav_nodes(id) on delete cascade,
  to_node uuid not null references public.nav_nodes(id) on delete cascade,
  kind text not null check (kind in ('walk', 'elevator', 'escalator', 'stairs', 'ramp')),
  distance_m numeric not null check (distance_m >= 0),
  is_accessible boolean not null default true,
  is_bidirectional boolean not null default true,
  constraint nav_edges_no_self_loop check (from_node <> to_node)
);
create index if not exists idx_nav_edges_mall_id on public.nav_edges(mall_id);
create index if not exists idx_nav_edges_from_node on public.nav_edges(from_node);
create index if not exists idx_nav_edges_to_node on public.nav_edges(to_node);

-- 9. Places (Stores & Facilities)
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  floor_id uuid not null references public.floors(id) on delete cascade,
  kind text not null check (kind in (
    'store', 'restaurant', 'washroom', 'elevator', 'escalator',
    'stairs', 'ramp', 'entrance', 'exit', 'atm', 'info_desk',
    'food_court', 'cinema', 'first_aid', 'other'
  )),
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  unit_number text check (unit_number is null or char_length(unit_number) <= 30),
  opening_hours jsonb,
  tags text[] not null default '{}',
  x numeric not null,
  y numeric not null,
  node_id uuid references public.nav_nodes(id) on delete set null,
  is_accessible boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_places_mall_id on public.places(mall_id);
create index if not exists idx_places_floor_id on public.places(floor_id);
create index if not exists idx_places_category_id on public.places(category_id);
create index if not exists idx_places_node_id on public.places(node_id);
create index if not exists idx_places_name_trgm on public.places using gin (name gin_trgm_ops);
create index if not exists idx_places_tags_gin on public.places using gin (tags);

create or replace view public.stores as
  select * from public.places
  where kind in ('store', 'restaurant', 'food_court', 'cinema');

create or replace view public.facilities as
  select * from public.places
  where kind not in ('store', 'restaurant', 'food_court', 'cinema');

-- 10. Parking Zones
create table if not exists public.parking_zones (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  floor_id uuid not null references public.floors(id) on delete cascade,
  code text not null check (char_length(code) between 1 and 20),
  vehicle_types text[] not null default '{car}',
  slot_from int not null check (slot_from >= 0),
  slot_to int not null check (slot_to >= slot_from),
  x numeric not null,
  y numeric not null,
  node_id uuid references public.nav_nodes(id) on delete set null,
  nearest_connector_place_id uuid references public.places(id) on delete set null,
  constraint parking_zones_floor_code_unique unique (floor_id, code)
);
create index if not exists idx_parking_zones_mall_id on public.parking_zones(mall_id);
create index if not exists idx_parking_zones_floor_id on public.parking_zones(floor_id);

-- 11. Parking Slots
create table if not exists public.parking_slots (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.parking_zones(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 20),
  x numeric not null,
  y numeric not null,
  node_id uuid references public.nav_nodes(id) on delete set null,
  constraint parking_slots_zone_label_unique unique (zone_id, label)
);
create index if not exists idx_parking_slots_zone_id on public.parking_slots(zone_id);

-- 12. QR Locations
create table if not exists public.qr_locations (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{10}$'),
  kind text not null check (kind in ('parking_slot', 'parking_zone', 'exit', 'entrance', 'locator')),
  label text not null check (char_length(label) between 1 and 120),
  floor_id uuid not null references public.floors(id) on delete cascade,
  node_id uuid references public.nav_nodes(id) on delete set null,
  zone_id uuid references public.parking_zones(id) on delete set null,
  slot_label text check (slot_label is null or char_length(slot_label) <= 20),
  place_id uuid references public.places(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_qr_locations_mall_id on public.qr_locations(mall_id);
create index if not exists idx_qr_locations_floor_id on public.qr_locations(floor_id);
create index if not exists idx_qr_locations_zone_id on public.qr_locations(zone_id);

-- 13. Parking Sessions
create table if not exists public.parking_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mall_id uuid not null references public.malls(id) on delete cascade,
  floor_id uuid not null references public.floors(id) on delete cascade,
  zone_id uuid references public.parking_zones(id) on delete set null,
  slot_label text not null check (char_length(slot_label) between 1 and 20),
  vehicle_type text not null default 'car' check (vehicle_type in ('car', 'motorcycle', 'scooter', 'bicycle', 'ev', 'other')),
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  note text check (note is null or char_length(note) <= 300),
  saved_via text not null default 'manual' check (saved_via in ('manual', 'qr')),
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists idx_parking_sessions_user_id on public.parking_sessions(user_id);
create index if not exists idx_parking_sessions_mall_id on public.parking_sessions(mall_id);
create unique index if not exists idx_parking_sessions_one_active_per_user
  on public.parking_sessions(user_id) where status = 'active';

-- 14. User Preferences
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  accessible_routes boolean not null default false,
  default_vehicle text not null default 'car' check (default_vehicle in ('car', 'motorcycle', 'scooter', 'bicycle', 'ev', 'other')),
  last_mall_id uuid references public.malls(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- 15. Analytics Events (anonymous, no user_id, no free text)
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  kind text not null check (kind in (
    'mall_open', 'search', 'place_view', 'route',
    'parking_save', 'exit_reminder', 'find_car', 'assistant_query'
  )),
  place_id uuid references public.places(id) on delete set null,
  day date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists idx_analytics_events_mall_day on public.analytics_events(mall_id, day);

-- 16. Analytics Daily
create table if not exists public.analytics_daily (
  id uuid primary key default gen_random_uuid(),
  mall_id uuid not null references public.malls(id) on delete cascade,
  day date not null,
  kind text not null,
  place_id uuid references public.places(id) on delete set null,
  count int not null check (count >= 0),
  constraint analytics_daily_unique unique nulls not distinct (mall_id, day, kind, place_id)
);
create index if not exists idx_analytics_daily_mall_day on public.analytics_daily(mall_id, day);

-- Cross-mall integrity trigger function
create or replace function public.enforce_same_mall_references()
returns trigger
language plpgsql
as $$
declare
  v_floor_mall uuid;
  v_zone_id uuid;
  v_zone_mall uuid;
begin
  if new.floor_id is not null then
    select mall_id into v_floor_mall from public.floors where id = new.floor_id;
    if v_floor_mall is distinct from new.mall_id then
      raise exception 'floor_id % belongs to a different mall than mall_id %', new.floor_id, new.mall_id;
    end if;
  end if;

  if tg_table_name in ('qr_locations', 'parking_sessions') then
    v_zone_id := (to_jsonb(new)->>'zone_id')::uuid;
    if v_zone_id is not null then
      select mall_id into v_zone_mall from public.parking_zones where id = v_zone_id;
      if v_zone_mall is distinct from new.mall_id then
        raise exception 'zone_id % belongs to a different mall than mall_id %', v_zone_id, new.mall_id;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_nav_nodes_same_mall on public.nav_nodes;
create trigger trg_nav_nodes_same_mall
  before insert or update on public.nav_nodes
  for each row execute function public.enforce_same_mall_references();

drop trigger if exists trg_places_same_mall on public.places;
create trigger trg_places_same_mall
  before insert or update on public.places
  for each row execute function public.enforce_same_mall_references();

drop trigger if exists trg_parking_zones_same_mall on public.parking_zones;
create trigger trg_parking_zones_same_mall
  before insert or update on public.parking_zones
  for each row execute function public.enforce_same_mall_references();

drop trigger if exists trg_qr_locations_same_mall on public.qr_locations;
create trigger trg_qr_locations_same_mall
  before insert or update on public.qr_locations
  for each row execute function public.enforce_same_mall_references();

drop trigger if exists trg_parking_sessions_same_mall on public.parking_sessions;
create trigger trg_parking_sessions_same_mall
  before insert or update on public.parking_sessions
  for each row execute function public.enforce_same_mall_references();
