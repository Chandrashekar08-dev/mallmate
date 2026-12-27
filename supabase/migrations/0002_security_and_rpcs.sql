-- MallMate Phase 2: Security Functions, Triggers, RLS Policies, Grants, and RPCs

-- Helper: is_super_admin()
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = 'super_admin'
      and mall_id is null
  );
$$;

-- Helper: has_mall_access(mall)
create or replace function public.has_mall_access(mall uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = 'mall_admin'
      and mall_id = mall
  );
$$;

-- Trigger: auto-create profile and user_preferences on auth.users insert
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RPC: record_event(mall, kind, place)
create or replace function public.record_event(
  p_mall_id uuid,
  p_kind text,
  p_place_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind not in (
    'mall_open', 'search', 'place_view', 'route',
    'parking_save', 'exit_reminder', 'find_car', 'assistant_query'
  ) then
    raise exception 'Invalid analytics event kind: %', p_kind;
  end if;

  if not exists (select 1 from public.malls where id = p_mall_id and is_published = true) then
    return;
  end if;

  if p_place_id is not null and not exists (
    select 1 from public.places where id = p_place_id and mall_id = p_mall_id
  ) then
    raise exception 'place_id does not belong to mall_id';
  end if;

  insert into public.analytics_events (mall_id, kind, place_id)
  values (p_mall_id, p_kind, p_place_id);
end;
$$;

-- RPC: resolve_qr(code)
create or replace function public.resolve_qr(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row record;
begin
  if p_code is null or p_code !~ '^[A-Z2-9]{10}$' then
    return null;
  end if;

  select
    q.id,
    q.mall_id,
    m.slug as mall_slug,
    q.code,
    q.kind,
    q.label,
    q.floor_id,
    q.node_id,
    q.zone_id,
    q.slot_label,
    q.place_id
  into v_row
  from public.qr_locations q
  join public.malls m on m.id = q.mall_id
  where q.code = p_code
    and q.is_active = true
    and m.is_published = true;

  if not found then
    return null;
  end if;

  return to_jsonb(v_row);
end;
$$;

-- RPC: end_parking_session(id)
create or replace function public.end_parking_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated int;
begin
  update public.parking_sessions
  set status = 'ended',
      ended_at = now()
  where id = p_session_id
    and user_id = auth.uid()
    and status = 'active';

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.malls enable row level security;
alter table public.floors enable row level security;
alter table public.floor_maps enable row level security;
alter table public.categories enable row level security;
alter table public.places enable row level security;
alter table public.parking_zones enable row level security;
alter table public.parking_slots enable row level security;
alter table public.nav_nodes enable row level security;
alter table public.nav_edges enable row level security;
alter table public.qr_locations enable row level security;
alter table public.parking_sessions enable row level security;
alter table public.user_preferences enable row level security;
alter table public.analytics_events enable row level security;
alter table public.analytics_daily enable row level security;

-- Policies: profiles (owner only)
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using (id = auth.uid());

-- Policies: user_preferences (owner only)
create policy "user_preferences_select_own" on public.user_preferences
  for select to authenticated using (user_id = auth.uid());
create policy "user_preferences_insert_own" on public.user_preferences
  for insert to authenticated with check (user_id = auth.uid());
create policy "user_preferences_update_own" on public.user_preferences
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "user_preferences_delete_own" on public.user_preferences
  for delete to authenticated using (user_id = auth.uid());

-- Policies: parking_sessions (owner only)
create policy "parking_sessions_select_own" on public.parking_sessions
  for select to authenticated using (user_id = auth.uid());
create policy "parking_sessions_insert_own" on public.parking_sessions
  for insert to authenticated with check (user_id = auth.uid());
create policy "parking_sessions_update_own" on public.parking_sessions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "parking_sessions_delete_own" on public.parking_sessions
  for delete to authenticated using (user_id = auth.uid());

-- Policies: user_roles (authenticated can read own roles; super_admin manages all)
create policy "user_roles_select_own_or_super" on public.user_roles
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
create policy "user_roles_insert_super" on public.user_roles
  for insert to authenticated with check (public.is_super_admin());
create policy "user_roles_update_super" on public.user_roles
  for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy "user_roles_delete_super" on public.user_roles
  for delete to authenticated using (public.is_super_admin());

-- Policies: categories (public read, super_admin write)
create policy "categories_select_all" on public.categories
  for select to anon, authenticated using (true);
create policy "categories_write_super" on public.categories
  for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- Policies: malls (published or admin read; super_admin create/delete; mall_admin update)
create policy "malls_select_published_or_admin" on public.malls
  for select to anon, authenticated using (is_published = true or public.has_mall_access(id));
create policy "malls_insert_super" on public.malls
  for insert to authenticated with check (public.is_super_admin());
create policy "malls_update_admin" on public.malls
  for update to authenticated using (public.has_mall_access(id)) with check (public.has_mall_access(id));
create policy "malls_delete_super" on public.malls
  for delete to authenticated using (public.is_super_admin());

-- Policies: floors
create policy "floors_select_published_or_admin" on public.floors
  for select to anon, authenticated using (
    exists (select 1 from public.malls m where m.id = mall_id and (m.is_published = true or public.has_mall_access(m.id)))
  );
create policy "floors_write_admin" on public.floors
  for all to authenticated using (public.has_mall_access(mall_id)) with check (public.has_mall_access(mall_id));

-- Policies: floor_maps
create policy "floor_maps_select_published_or_admin" on public.floor_maps
  for select to anon, authenticated using (
    exists (
      select 1 from public.floors f
      join public.malls m on m.id = f.mall_id
      where f.id = floor_id and (m.is_published = true or public.has_mall_access(m.id))
    )
  );
create policy "floor_maps_write_admin" on public.floor_maps
  for all to authenticated using (
    exists (select 1 from public.floors f where f.id = floor_id and public.has_mall_access(f.mall_id))
  ) with check (
    exists (select 1 from public.floors f where f.id = floor_id and public.has_mall_access(f.mall_id))
  );

-- Policies: places
create policy "places_select_published_or_admin" on public.places
  for select to anon, authenticated using (
    exists (select 1 from public.malls m where m.id = mall_id and (m.is_published = true or public.has_mall_access(m.id)))
  );
create policy "places_write_admin" on public.places
  for all to authenticated using (public.has_mall_access(mall_id)) with check (public.has_mall_access(mall_id));

-- Policies: nav_nodes
create policy "nav_nodes_select_published_or_admin" on public.nav_nodes
  for select to anon, authenticated using (
    exists (select 1 from public.malls m where m.id = mall_id and (m.is_published = true or public.has_mall_access(m.id)))
  );
create policy "nav_nodes_write_admin" on public.nav_nodes
  for all to authenticated using (public.has_mall_access(mall_id)) with check (public.has_mall_access(mall_id));

-- Policies: nav_edges
create policy "nav_edges_select_published_or_admin" on public.nav_edges
  for select to anon, authenticated using (
    exists (select 1 from public.malls m where m.id = mall_id and (m.is_published = true or public.has_mall_access(m.id)))
  );
create policy "nav_edges_write_admin" on public.nav_edges
  for all to authenticated using (public.has_mall_access(mall_id)) with check (public.has_mall_access(mall_id));

-- Policies: parking_zones
create policy "parking_zones_select_published_or_admin" on public.parking_zones
  for select to anon, authenticated using (
    exists (select 1 from public.malls m where m.id = mall_id and (m.is_published = true or public.has_mall_access(m.id)))
  );
create policy "parking_zones_write_admin" on public.parking_zones
  for all to authenticated using (public.has_mall_access(mall_id)) with check (public.has_mall_access(mall_id));

-- Policies: parking_slots
create policy "parking_slots_select_published_or_admin" on public.parking_slots
  for select to anon, authenticated using (
    exists (
      select 1 from public.parking_zones z
      join public.malls m on m.id = z.mall_id
      where z.id = zone_id and (m.is_published = true or public.has_mall_access(m.id))
    )
  );
create policy "parking_slots_write_admin" on public.parking_slots
  for all to authenticated using (
    exists (select 1 from public.parking_zones z where z.id = zone_id and public.has_mall_access(z.mall_id))
  ) with check (
    exists (select 1 from public.parking_zones z where z.id = zone_id and public.has_mall_access(z.mall_id))
  );

-- Policies: qr_locations
create policy "qr_locations_select_published_or_admin" on public.qr_locations
  for select to anon, authenticated using (
    exists (select 1 from public.malls m where m.id = mall_id and (m.is_published = true or public.has_mall_access(m.id)))
  );
create policy "qr_locations_write_admin" on public.qr_locations
  for all to authenticated using (public.has_mall_access(mall_id)) with check (public.has_mall_access(mall_id));

-- Policies: analytics_events (NO select, NO direct insert)
-- (RLS enabled with zero policies blocks all direct anon/authenticated access)

-- Policies: analytics_daily (readable only with has_mall_access)
create policy "analytics_daily_select_admin" on public.analytics_daily
  for select to authenticated using (public.has_mall_access(mall_id));

-- Table GRANTs for anon and authenticated
grant usage on schema public to anon, authenticated;

grant select on public.malls, public.floors, public.floor_maps, public.categories,
  public.places, public.stores, public.facilities, public.parking_zones,
  public.parking_slots, public.nav_nodes, public.nav_edges, public.qr_locations
  to anon, authenticated;

grant insert, update, delete on public.malls, public.floors, public.floor_maps,
  public.categories, public.places, public.parking_zones, public.parking_slots,
  public.nav_nodes, public.nav_edges, public.qr_locations
  to authenticated;

grant select, insert, update, delete on public.profiles, public.user_preferences,
  public.parking_sessions, public.user_roles
  to authenticated;

grant select on public.analytics_daily to authenticated;

grant execute on function public.record_event(uuid, text, uuid) to anon, authenticated;
grant execute on function public.resolve_qr(text) to anon, authenticated;
grant execute on function public.end_parking_session(uuid) to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.has_mall_access(uuid) to authenticated;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
