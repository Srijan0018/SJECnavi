-- SJEC Campus Navigator: campus database (DBMS project).
--
-- Adds to the food/orders schema from 202612060001_initial_schema.sql:
--   people     departments, designations, offices, staff, staff_departments
--   places     buildings, floors, place_types, places, connectors
--   locations  department_places, office_places, staff_places   (where staff can be found)
--   hub        fests, fest_highlights, fest_links, events, videos, notices, external_links
--   extras     feedback, menu_item_price_history
-- plus views, functions (search, location lookup, nearest places, atomic ordering) and triggers.
-- Design notes, the ER diagram and sample queries are in docs/DATABASE.md.

-- ───────────────────────── Domains ─────────────────────────

do $$
begin
  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'location_basis'
  ) then
    create domain public.location_basis as text
      check (value in ('published_by_college', 'campus_map', 'building_plan'));
  end if;
end
$$;

-- ───────────────────────── People ─────────────────────────

create table if not exists public.departments (
  id text primary key,
  name text not null unique,
  kind text not null check (kind in ('academic', 'support'))
);

create table if not exists public.designations (
  id text primary key,
  title text not null unique
);

create table if not exists public.offices (
  id text primary key,
  name text not null unique
);

create table if not exists public.staff (
  id text primary key,
  name text not null,
  designation_id text not null references public.designations(id),
  office_id text references public.offices(id),
  category text not null check (category in ('teaching', 'support')),
  profile_url text,
  source_url text not null,
  retrieved_at timestamptz not null,
  active boolean not null default true,
  unique (name, designation_id)
);

create index if not exists staff_designation_idx on public.staff (designation_id);
create index if not exists staff_office_idx on public.staff (office_id);

-- A person can belong to several departments (one HOD heads three), so this is many-to-many.
create table if not exists public.staff_departments (
  staff_id text not null references public.staff(id) on delete cascade,
  department_id text not null references public.departments(id) on delete restrict,
  primary key (staff_id, department_id)
);

create index if not exists staff_departments_department_idx on public.staff_departments (department_id);

-- ───────────────────────── Places ─────────────────────────

create table if not exists public.buildings (
  id text primary key,
  name text not null,
  short_name text not null,
  category text not null
    check (category in ('academic', 'administrative', 'landmark', 'hostel', 'amenity', 'utility', 'outdoor')),
  is_indoor boolean not null default false
);

create table if not exists public.floors (
  id text primary key,
  building_id text not null references public.buildings(id) on delete cascade,
  code text not null,
  name text not null,
  level_no integer not null,
  unique (building_id, code),
  unique (building_id, level_no),
  unique (id, building_id)
);

create table if not exists public.place_types (
  code text primary key,
  label text not null unique
);

-- Coordinates are metres in the campus map's own frame, not latitude/longitude.
create table if not exists public.places (
  id text primary key,
  building_id text not null,
  floor_id text not null,
  name text not null,
  type_code text not null references public.place_types(code),
  is_landmark boolean not null default false,
  needs_verification boolean not null default false,
  door_x numeric(8, 2),
  door_y numeric(8, 2),
  width_m numeric(6, 2) check (width_m is null or width_m > 0),
  depth_m numeric(6, 2) check (depth_m is null or depth_m > 0),
  -- a place's floor must belong to the same building as the place
  foreign key (floor_id, building_id) references public.floors(id, building_id),
  check ((door_x is null) = (door_y is null))
);

create index if not exists places_building_idx on public.places (building_id);
create index if not exists places_floor_idx on public.places (floor_id);
create index if not exists places_type_idx on public.places (type_code);
create index if not exists places_name_idx on public.places using gin (to_tsvector('simple', name));

create table if not exists public.connectors (
  id text primary key,
  building_id text not null references public.buildings(id) on delete cascade,
  code text not null,
  name text not null,
  kind text not null check (kind in ('stairs', 'lift', 'entry')),
  cost_per_floor numeric(5, 1) check (cost_per_floor is null or cost_per_floor >= 0),
  unique (building_id, code)
);

alter table public.food_outlets
  add column if not exists building_id text references public.buildings(id);

-- ───────────────────────── Where staff can be found ─────────────────────────
-- SJEC does not publish cabins. These tables hold what the project can honestly say, and how it knows it.

create table if not exists public.department_places (
  department_id text not null references public.departments(id) on delete cascade,
  role text not null check (role in ('head', 'dean', 'staff')),
  place_id text not null references public.places(id),
  label text not null,
  basis public.location_basis not null,
  note text not null default '',
  primary key (department_id, role, place_id)
);

create table if not exists public.office_places (
  office_id text not null references public.offices(id) on delete cascade,
  place_id text not null references public.places(id),
  label text not null,
  basis public.location_basis not null,
  note text not null default '',
  primary key (office_id, place_id)
);

-- Person-level rows win over department and office rows. Add a real cabin here.
create table if not exists public.staff_places (
  staff_id text not null references public.staff(id) on delete cascade,
  place_id text not null references public.places(id),
  label text not null default '',
  basis public.location_basis not null,
  note text not null default '',
  primary key (staff_id, place_id)
);

create index if not exists department_places_place_idx on public.department_places (place_id);
create index if not exists office_places_place_idx on public.office_places (place_id);
create index if not exists staff_places_place_idx on public.staff_places (place_id);

-- ───────────────────────── Campus hub ─────────────────────────

create table if not exists public.fests (
  id text primary key,
  name text not null,
  edition_year integer not null unique check (edition_year between 2000 and 2100),
  theme text,
  date_label text not null,
  venue text
);

create table if not exists public.fest_highlights (
  fest_id text not null references public.fests(id) on delete cascade,
  position integer not null check (position > 0),
  body text not null,
  primary key (fest_id, position)
);

create table if not exists public.fest_links (
  fest_id text not null references public.fests(id) on delete cascade,
  position integer not null check (position > 0),
  label text not null,
  url text not null check (url ~ '^https://'),
  primary key (fest_id, position)
);

create table if not exists public.events (
  id text primary key,
  title text not null,
  category text not null,
  event_date date not null,
  description text not null,
  image_url text check (image_url is null or image_url ~ '^https://'),
  source_url text not null unique check (source_url ~ '^https://'),
  fest_id text references public.fests(id) on delete set null
);

create index if not exists events_date_idx on public.events (event_date desc);

create table if not exists public.videos (
  youtube_id text primary key,
  title text not null,
  note text not null default '',
  fest_id text references public.fests(id) on delete set null
);

create table if not exists public.notices (
  id text primary key,
  title text not null,
  published_label text not null,
  summary text not null default '',
  source_url text not null check (source_url ~ '^https://')
);

create table if not exists public.external_links (
  id text primary key,
  kind text not null check (kind in ('channel', 'service')),
  label text not null,
  note text not null default '',
  url text not null check (url ~ '^https://'),
  unique (kind, url)
);

-- ───────────────────────── Feedback and audit ─────────────────────────

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (topic in ('map', 'faculty', 'hub', 'food', 'companion', 'other')),
  rating smallint check (rating between 1 and 5),
  message text not null check (char_length(btrim(message)) between 3 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.menu_item_price_history (
  id bigint generated always as identity primary key,
  menu_item_id text not null references public.menu_items(id) on delete cascade,
  old_price_label text not null,
  new_price_label text not null,
  old_price_paise integer,
  new_price_paise integer,
  changed_at timestamptz not null default now()
);

create index if not exists menu_item_price_history_item_idx
  on public.menu_item_price_history (menu_item_id, changed_at desc);

-- An order line must equal unit price x quantity. NOT VALID checks new rows without scanning old ones.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'order_items_line_total_matches') then
    alter table public.order_items
      add constraint order_items_line_total_matches
      check (line_total_paise = unit_price_paise * quantity) not valid;
  end if;
end
$$;

-- ───────────────────────── Triggers ─────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists checkout_settings_set_updated_at on public.checkout_settings;
create trigger checkout_settings_set_updated_at
  before update on public.checkout_settings
  for each row execute function public.set_updated_at();

-- A paid or cancelled order is final.
create or replace function public.guard_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('paid', 'cancelled') and new.status is distinct from old.status then
    raise exception 'Order % is % and cannot change to %', old.id, old.status, new.status
      using errcode = 'check_violation';
  end if;
  if old.status = 'paid' and new.amount_paise is distinct from old.amount_paise then
    raise exception 'The amount of a paid order cannot change'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_guard_status on public.orders;
create trigger orders_guard_status
  before update on public.orders
  for each row execute function public.guard_order_status();

-- Keep a history of menu price changes.
create or replace function public.log_menu_price_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.price_label is distinct from old.price_label
     or new.price_paise is distinct from old.price_paise then
    insert into public.menu_item_price_history
      (menu_item_id, old_price_label, new_price_label, old_price_paise, new_price_paise)
    values (old.id, old.price_label, new.price_label, old.price_paise, new.price_paise);
  end if;
  return new;
end;
$$;

drop trigger if exists menu_items_log_price on public.menu_items;
create trigger menu_items_log_price
  after update on public.menu_items
  for each row execute function public.log_menu_price_change();

-- ───────────────────────── Views ─────────────────────────

create or replace view public.v_staff_directory
with (security_invoker = true) as
select
  s.id,
  s.name,
  d.title as designation,
  s.category,
  coalesce(string_agg(dep.name, ', ' order by dep.name), '') as departments,
  o.name as office,
  s.profile_url,
  (d.title ~* '(\yprincipal\y|\ydirector\y|\ydean\y|\yhod\y|head of)') as is_leader,
  lower(
    s.name || ' ' || d.title || ' ' ||
    coalesce(string_agg(dep.name, ' ' order by dep.name), '') || ' ' ||
    coalesce(o.name, '')
  ) as search_text
from public.staff s
join public.designations d on d.id = s.designation_id
left join public.offices o on o.id = s.office_id
left join public.staff_departments sd on sd.staff_id = s.id
left join public.departments dep on dep.id = sd.department_id
where s.active
group by s.id, d.title, o.name;

create or replace view public.v_department_headcount
with (security_invoker = true) as
select
  dep.id,
  dep.name,
  dep.kind,
  count(s.id) as people
from public.departments dep
left join public.staff_departments sd on sd.department_id = dep.id
left join public.staff s on s.id = sd.staff_id and s.active
group by dep.id, dep.name, dep.kind;

create or replace view public.v_place_details
with (security_invoker = true) as
select
  p.id,
  p.name,
  t.label as place_type,
  b.id as building_id,
  b.name as building,
  b.short_name as building_short,
  f.code as floor_code,
  f.name as floor_name,
  f.level_no,
  p.is_landmark,
  p.needs_verification,
  p.door_x,
  p.door_y
from public.places p
join public.place_types t on t.code = p.type_code
join public.buildings b on b.id = p.building_id
join public.floors f on f.id = p.floor_id;

create or replace view public.v_events
with (security_invoker = true) as
select
  e.id,
  e.title,
  e.category,
  e.event_date,
  case when e.event_date >= current_date then 'upcoming' else 'completed' end as status,
  e.description,
  e.image_url,
  e.source_url,
  f.name as fest_name
from public.events e
left join public.fests f on f.id = e.fest_id;

create or replace view public.v_menu
with (security_invoker = true) as
select
  o.id as outlet_id,
  o.name as outlet,
  s.name as section,
  i.id as item_id,
  i.name as item,
  i.price_label,
  i.price_paise,
  i.checkout_eligible,
  b.name as building
from public.food_outlets o
join public.menu_sections s on s.outlet_id = o.id
join public.menu_items i on i.section_id = s.id and i.outlet_id = o.id and i.active
left join public.buildings b on b.id = o.building_id
where o.active;

-- Sales reports contain customer orders, so only the service role can read them.
create or replace view public.v_daily_sales
with (security_invoker = true) as
select
  (o.created_at at time zone 'Asia/Kolkata')::date as sale_date,
  fo.name as outlet,
  count(*) as paid_orders,
  sum(o.amount_paise) / 100.0 as revenue_inr
from public.orders o
join public.food_outlets fo on fo.id = o.outlet_id
where o.status = 'paid'
group by 1, 2;

create or replace view public.v_top_items
with (security_invoker = true) as
select
  fo.name as outlet,
  oi.item_name_snapshot as item,
  sum(oi.quantity) as units_sold,
  sum(oi.line_total_paise) / 100.0 as revenue_inr,
  dense_rank() over (partition by fo.name order by sum(oi.quantity) desc) as rank_in_outlet
from public.order_items oi
join public.orders o on o.id = oi.order_id and o.status = 'paid'
join public.food_outlets fo on fo.id = o.outlet_id
group by fo.name, oi.item_name_snapshot;

-- ───────────────────────── Functions ─────────────────────────

-- Every word typed must appear somewhere in the person's name, role, department or office.
create or replace function public.search_staff(p_query text, p_limit integer default 25)
returns setof public.v_staff_directory
language sql
stable
as $$
  select v.*
  from public.v_staff_directory v
  where not exists (
    select 1
    from unnest(string_to_array(lower(btrim(coalesce(p_query, ''))), ' ')) as w
    where w <> ''
      and v.search_text not like '%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  )
  order by v.is_leader desc, v.name
  limit least(greatest(coalesce(p_limit, 25), 1), 100);
$$;

-- Where can this person be found? The most specific source wins: the person, then their
-- department (HOD, Dean or other faculty), then their office.
create or replace function public.find_staff_places(p_staff_id text)
returns table (
  match_level text,
  place_id text,
  place_name text,
  building text,
  floor_name text,
  label text,
  basis public.location_basis,
  note text
)
language sql
stable
as $$
  with me as (
    select
      s.id,
      s.office_id,
      s.category,
      (d.title ~* '\ydean\y') as is_dean,
      (d.title ~* '\yhod\y|head of [a-z ]*dept') as is_hod
    from public.staff s
    join public.designations d on d.id = s.designation_id
    where s.id = p_staff_id
  ),
  candidates as (
    select 1 as lvl, 'person'::text as match_level, sp.place_id, sp.label, sp.basis, sp.note
    from me
    join public.staff_places sp on sp.staff_id = me.id

    union all

    select 2, 'department'::text, dp.place_id, dp.label, dp.basis, dp.note
    from me
    join public.staff_departments sd on sd.staff_id = me.id
    join public.department_places dp on dp.department_id = sd.department_id
    where me.category = 'teaching'
      and dp.role = (
        select r.role
        from public.department_places r
        where r.department_id = dp.department_id
          and r.role = any (array[
            case when me.is_dean then 'dean' end,
            case when me.is_hod then 'head' end,
            'staff'
          ])
        order by array_position(array['dean', 'head', 'staff'], r.role)
        limit 1
      )

    union all

    select 3, 'office'::text, op.place_id, op.label, op.basis, op.note
    from me
    join public.office_places op on op.office_id = me.office_id
    where me.category = 'support'
  ),
  best as (select min(lvl) as lvl from candidates)
  select distinct on (c.place_id)
    c.match_level,
    c.place_id,
    p.name,
    b.name,
    f.name,
    case when c.label = '' then p.name else c.label end,
    c.basis,
    c.note
  from candidates c
  join best on best.lvl = c.lvl
  join public.places p on p.id = c.place_id
  join public.buildings b on b.id = p.building_id
  join public.floors f on f.id = p.floor_id
  order by c.place_id;
$$;

-- Places on the same floor, nearest first (straight-line distance between doors, in metres).
create or replace function public.nearest_places(p_place_id text, p_limit integer default 5)
returns table (place_id text, name text, type_code text, distance_m numeric)
language sql
stable
as $$
  select
    q.id,
    q.name,
    q.type_code,
    round(sqrt(power(q.door_x - o.door_x, 2) + power(q.door_y - o.door_y, 2))::numeric, 1)
  from public.places o
  join public.places q on q.floor_id = o.floor_id and q.id <> o.id
  where o.id = p_place_id
    and o.door_x is not null
    and q.door_x is not null
  order by 4, q.id
  limit least(greatest(coalesce(p_limit, 5), 1), 50);
$$;

-- Creates an order and its lines in one transaction, pricing every line from the menu table.
-- p_items looks like [{"id": "menu-1-1-1", "quantity": 2}]. Raises if checkout is off, the cart is
-- empty, or any item is inactive, from another outlet, or not priced for checkout.
create or replace function public.create_order_with_items(
  p_outlet_id text,
  p_customer_name text,
  p_customer_phone text,
  p_items jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_cart jsonb;
  v_wanted integer;
  v_found integer;
  v_total integer;
  v_order_id uuid;
begin
  select checkout_enabled into v_enabled from public.checkout_settings where singleton;
  if not coalesce(v_enabled, false) then
    raise exception 'Checkout is not enabled';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'An order needs at least one item';
  end if;

  select jsonb_agg(jsonb_build_object('id', x.id, 'qty', x.qty))
    into v_cart
  from (
    select e->>'id' as id, sum((e->>'quantity')::integer) as qty
    from jsonb_array_elements(p_items) as e
    group by 1
  ) x;

  v_wanted := jsonb_array_length(v_cart);

  select count(*), coalesce(sum(m.price_paise * c.qty), 0)
    into v_found, v_total
  from jsonb_to_recordset(v_cart) as c(id text, qty integer)
  join public.menu_items m
    on m.id = c.id
   and m.outlet_id = p_outlet_id
   and m.active
   and m.checkout_eligible
   and m.price_paise is not null;

  if v_found <> v_wanted then
    raise exception 'One or more items are unavailable for this outlet';
  end if;

  insert into public.orders (outlet_id, customer_name, customer_phone, amount_paise, status)
  values (p_outlet_id, btrim(p_customer_name), btrim(p_customer_phone), v_total, 'pending_payment')
  returning id into v_order_id;

  insert into public.order_items
    (order_id, menu_item_id, item_name_snapshot, unit_price_paise, quantity, line_total_paise)
  select v_order_id, m.id, m.name, m.price_paise, c.qty, m.price_paise * c.qty
  from jsonb_to_recordset(v_cart) as c(id text, qty integer)
  join public.menu_items m on m.id = c.id;

  return v_order_id;
end;
$$;

-- ───────────────────────── Row level security and grants ─────────────────────────

alter table public.departments enable row level security;
alter table public.designations enable row level security;
alter table public.offices enable row level security;
alter table public.staff enable row level security;
alter table public.staff_departments enable row level security;
alter table public.buildings enable row level security;
alter table public.floors enable row level security;
alter table public.place_types enable row level security;
alter table public.places enable row level security;
alter table public.connectors enable row level security;
alter table public.department_places enable row level security;
alter table public.office_places enable row level security;
alter table public.staff_places enable row level security;
alter table public.fests enable row level security;
alter table public.fest_highlights enable row level security;
alter table public.fest_links enable row level security;
alter table public.events enable row level security;
alter table public.videos enable row level security;
alter table public.notices enable row level security;
alter table public.external_links enable row level security;
alter table public.feedback enable row level security;
alter table public.menu_item_price_history enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'departments', 'designations', 'offices', 'staff_departments', 'buildings', 'floors',
    'place_types', 'places', 'connectors', 'department_places', 'office_places', 'staff_places',
    'fests', 'fest_highlights', 'fest_links', 'events', 'videos', 'notices', 'external_links'
  ] loop
    execute format('drop policy if exists "Public can read %1$s" on public.%1$I', t);
    execute format('create policy "Public can read %1$s" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end
$$;

drop policy if exists "Public can read active staff" on public.staff;
create policy "Public can read active staff"
  on public.staff for select to anon, authenticated using (active);
grant select on public.staff to anon, authenticated;

drop policy if exists "Anyone can send feedback" on public.feedback;
create policy "Anyone can send feedback"
  on public.feedback for insert to anon, authenticated with check (true);
grant insert on public.feedback to anon, authenticated;

grant all on
  public.departments, public.designations, public.offices, public.staff, public.staff_departments,
  public.buildings, public.floors, public.place_types, public.places, public.connectors,
  public.department_places, public.office_places, public.staff_places,
  public.fests, public.fest_highlights, public.fest_links, public.events, public.videos,
  public.notices, public.external_links, public.feedback, public.menu_item_price_history
to service_role;

grant select on
  public.v_staff_directory, public.v_department_headcount, public.v_place_details,
  public.v_events, public.v_menu
to anon, authenticated, service_role;

revoke all on public.v_daily_sales, public.v_top_items from public, anon, authenticated;
grant select on public.v_daily_sales, public.v_top_items to service_role;

grant execute on function public.search_staff(text, integer) to anon, authenticated, service_role;
grant execute on function public.find_staff_places(text) to anon, authenticated, service_role;
grant execute on function public.nearest_places(text, integer) to anon, authenticated, service_role;

revoke all on function public.create_order_with_items(text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_order_with_items(text, text, text, jsonb) to service_role;
