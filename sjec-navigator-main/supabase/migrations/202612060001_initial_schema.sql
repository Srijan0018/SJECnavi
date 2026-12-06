create table if not exists public.staff_directory (
  id text primary key,
  name text not null,
  designation text not null,
  department text not null,
  category text not null check (category in ('teaching', 'support')),
  source_url text not null,
  profile_url text,
  source_retrieved_at timestamptz not null,
  active boolean not null default true,
  unique (name, designation, department, category)
);

create index if not exists staff_directory_search_idx
  on public.staff_directory using gin (
    to_tsvector('simple', name || ' ' || designation || ' ' || department)
  );

create table if not exists public.food_outlets (
  id text primary key,
  name text not null unique,
  active boolean not null default true
);

create table if not exists public.menu_sections (
  id text primary key,
  outlet_id text not null references public.food_outlets(id) on delete cascade,
  name text not null,
  sort_order integer not null,
  unique (id, outlet_id),
  unique (outlet_id, name)
);

create table if not exists public.menu_items (
  id text primary key,
  outlet_id text not null references public.food_outlets(id) on delete cascade,
  section_id text not null,
  name text not null,
  price_label text not null,
  price_paise integer check (price_paise is null or price_paise > 0),
  price_estimated boolean not null default true,
  checkout_eligible boolean not null default false,
  active boolean not null default true,
  sort_order integer not null,
  source_note text not null default 'User-provided estimated menu; confirm with outlet.',
  foreign key (section_id, outlet_id)
    references public.menu_sections(id, outlet_id) on delete cascade,
  unique (section_id, name),
  check (price_estimated or price_paise is not null)
);

create index if not exists menu_items_outlet_idx
  on public.menu_items (outlet_id, section_id, sort_order);

create table if not exists public.checkout_settings (
  singleton boolean primary key default true check (singleton),
  checkout_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.checkout_settings (singleton, checkout_enabled)
values (true, false)
on conflict (singleton) do nothing;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  outlet_id text not null references public.food_outlets(id),
  customer_name text not null,
  customer_phone text not null,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null check (status in ('pending_payment', 'paid', 'failed', 'cancelled')),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id text not null references public.menu_items(id),
  item_name_snapshot text not null,
  unit_price_paise integer not null check (unit_price_paise > 0),
  quantity integer not null check (quantity between 1 and 25),
  line_total_paise integer not null check (line_total_paise > 0)
);

create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.order_rate_limits (
  client_key text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

create or replace function public.consume_order_rate_limit(
  p_client_key text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or length(p_client_key) <> 64 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.order_rate_limits (client_key, window_started_at, request_count)
  values (p_client_key, now(), 1)
  on conflict (client_key) do update
    set window_started_at = case
          when public.order_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
            then now()
          else public.order_rate_limits.window_started_at
        end,
        request_count = case
          when public.order_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
            then 1
          else public.order_rate_limits.request_count + 1
        end
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

alter table public.staff_directory enable row level security;
alter table public.food_outlets enable row level security;
alter table public.menu_sections enable row level security;
alter table public.menu_items enable row level security;
alter table public.checkout_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_rate_limits enable row level security;

create policy "Public can read staff directory"
  on public.staff_directory for select to anon, authenticated using (active);
create policy "Public can read food outlets"
  on public.food_outlets for select to anon, authenticated using (active);
create policy "Public can read menu sections"
  on public.menu_sections for select to anon, authenticated using (true);
create policy "Public can read active menu items"
  on public.menu_items for select to anon, authenticated using (active);
create policy "Public can read checkout state"
  on public.checkout_settings for select to anon, authenticated using (true);

grant select on public.staff_directory, public.food_outlets, public.menu_sections,
  public.menu_items, public.checkout_settings to anon, authenticated;
revoke all on public.orders, public.order_items, public.order_rate_limits
  from anon, authenticated;
grant all on public.staff_directory, public.food_outlets, public.menu_sections,
  public.menu_items, public.checkout_settings, public.orders, public.order_items,
  public.order_rate_limits to service_role;
revoke all on function public.consume_order_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_order_rate_limit(text, integer, integer)
  to service_role;
