-- UPI orders: the customer PAYS FIRST, and the outlet confirms only after seeing the payment.
--
--   1. create_upi_order      the server prices the cart from the menu (the browser cannot change the amount) and gives the
--                            order a code such as SJ-K7M2QX. Status: pending_payment.
--   2. the customer pays with any UPI app; the amount and the code are already in the payment note.
--   3. submit_upi_payment    the customer sends the 12-digit UPI transaction ID. Each ID works once, for one order.
--                            Status: payment_submitted. The order is NOT confirmed yet.
--   4. confirm_upi_payment   the outlet opens its own UPI/bank app, sees a payment with that amount, code and ID, and
--                            marks the order paid (or rejects it). Only the service role can do this.
-- Nothing here trusts the browser: prices, limits and status changes are all decided in the database.

alter table public.orders
  add column if not exists payment_method text not null default 'razorpay',
  add column if not exists order_code text,
  add column if not exists upi_reference text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists verified_at timestamptz,
  add column if not exists verify_note text;

-- drop the old status / payment_method checks whatever they are named, then add the new ones
do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.orders'::regclass
      and c.contype = 'c'
      and (pg_get_constraintdef(c.oid) like '%status%' or pg_get_constraintdef(c.oid) like '%payment_method%')
  loop
    execute format('alter table public.orders drop constraint %I', r.conname);
  end loop;
end
$$;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('razorpay', 'upi'));
alter table public.orders add constraint orders_status_check
  check (status in ('pending_payment', 'payment_submitted', 'paid', 'failed', 'cancelled'));

create unique index if not exists orders_order_code_key on public.orders (order_code) where order_code is not null;
-- one UPI transaction can only ever pay for one order
create unique index if not exists orders_upi_reference_key on public.orders (upi_reference) where upi_reference is not null;
create index if not exists orders_upi_phone_idx on public.orders (customer_phone, created_at desc) where payment_method = 'upi';

-- A paid or cancelled order is final. A rejected UPI payment stays rejected, and a submitted payment keeps its amount.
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
  if old.payment_method = 'upi' then
    if old.status = 'failed' and new.status is distinct from old.status then
      raise exception 'Order % was rejected and cannot be reopened', old.id using errcode = 'check_violation';
    end if;
    if old.status <> 'pending_payment' and new.amount_paise is distinct from old.amount_paise then
      raise exception 'The amount of a submitted payment cannot change' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

-- "+91 98765-43210" -> 9876543210 (null when it is not an Indian mobile number)
create or replace function public.normalise_mobile(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when d ~ '^[6-9][0-9]{9}$' then d end
  from (
    select case
      when length(x) = 12 and left(x, 2) = '91' then substr(x, 3)
      when length(x) = 11 and left(x, 1) = '0' then substr(x, 2)
      else x
    end as d
    from (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as x) s
  ) t;
$$;

create or replace function public.create_upi_order(
  p_outlet_id text,
  p_customer_name text,
  p_customer_phone text,
  p_items jsonb
) returns table (code text, total_paise integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := public.normalise_mobile(p_customer_phone);
  v_cart jsonb;
  v_wanted integer;
  v_found integer;
  v_total integer;
  v_order_id uuid;
  v_code text;
  v_tries integer := 0;
begin
  if length(v_name) < 2 or length(v_name) > 100 then
    raise exception 'Enter your name (2 to 100 characters)';
  end if;
  if v_phone is null then
    raise exception 'Enter a valid 10-digit mobile number';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 40 then
    raise exception 'An order needs between 1 and 40 items';
  end if;
  if not exists (select 1 from public.food_outlets f where f.id = p_outlet_id and f.active) then
    raise exception 'This outlet is not taking orders';
  end if;

  -- fake or repeated attempts: a few open orders per phone, and a ceiling for the whole site
  if (select count(*) from public.orders o
        where o.payment_method = 'upi' and o.customer_phone = v_phone
          and o.status in ('pending_payment', 'payment_submitted')
          and o.created_at > now() - interval '1 hour') >= 3 then
    raise exception 'You already have open orders. Finish paying for them, or try again in a while';
  end if;
  if (select count(*) from public.orders o
        where o.payment_method = 'upi' and o.status = 'pending_payment'
          and o.created_at > now() - interval '10 minutes') >= 300 then
    raise exception 'Too many orders right now. Please try again in a few minutes';
  end if;

  select jsonb_agg(jsonb_build_object('id', x.id, 'qty', x.qty))
    into v_cart
  from (
    select e->>'id' as id, sum(coalesce((e->>'quantity')::integer, 0)) as qty
    from jsonb_array_elements(p_items) as e
    group by 1
  ) x;
  if exists (select 1 from jsonb_to_recordset(v_cart) as c(id text, qty integer) where c.qty < 1 or c.qty > 25) then
    raise exception 'Each item can be ordered 1 to 25 times';
  end if;
  v_wanted := jsonb_array_length(v_cart);

  -- price every line from the menu; only a fixed price such as ₹40 can be paid online
  select count(*), coalesce(sum(((regexp_replace(m.price_label, '[^0-9]', '', 'g'))::integer * 100) * c.qty), 0)
    into v_found, v_total
  from jsonb_to_recordset(v_cart) as c(id text, qty integer)
  join public.menu_items m
    on m.id = c.id
   and m.outlet_id = p_outlet_id
   and m.active
   and m.price_label ~ '^₹[0-9]{1,5}$';
  if v_found <> v_wanted then
    raise exception 'Some items cannot be paid online (the price varies, or the item is unavailable). Pay for those at the counter';
  end if;
  if v_total < 100 or v_total > 500000 then
    raise exception 'The total must be between ₹1 and ₹5,000 to pay online';
  end if;

  loop
    v_code := 'SJ-' || (
      select string_agg(substr(c_alphabet, 1 + floor(random() * 32)::integer, 1), '')
      from generate_series(1, 6)
    );
    begin
      insert into public.orders (outlet_id, customer_name, customer_phone, amount_paise, status, payment_method, order_code)
      values (p_outlet_id, v_name, v_phone, v_total, 'pending_payment', 'upi', v_code)
      returning id into v_order_id;
      exit;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries > 5 then raise; end if;
    end;
  end loop;

  insert into public.order_items
    (order_id, menu_item_id, item_name_snapshot, unit_price_paise, quantity, line_total_paise)
  select v_order_id, m.id, m.name,
         (regexp_replace(m.price_label, '[^0-9]', '', 'g'))::integer * 100, c.qty,
         (regexp_replace(m.price_label, '[^0-9]', '', 'g'))::integer * 100 * c.qty
  from jsonb_to_recordset(v_cart) as c(id text, qty integer)
  join public.menu_items m on m.id = c.id;

  return query select v_code, v_total;
end;
$$;

-- The customer says "I paid" and gives the 12-digit UPI transaction ID. The order is still not confirmed.
create or replace function public.submit_upi_payment(
  p_code text,
  p_phone text,
  p_reference text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref text := regexp_replace(coalesce(p_reference, ''), '\s', '', 'g');
  v_phone text := public.normalise_mobile(p_phone);
  v_id uuid;
begin
  if v_ref !~ '^[0-9]{12}$' then
    raise exception 'The UPI transaction ID is 12 digits. Find it in your UPI app under the payment details';
  end if;
  update public.orders o
     set upi_reference = v_ref, status = 'payment_submitted', payment_submitted_at = now()
   where o.order_code = upper(btrim(coalesce(p_code, '')))
     and o.customer_phone = v_phone
     and o.payment_method = 'upi'
     and o.status = 'pending_payment'
  returning o.id into v_id;
  if v_id is null then
    raise exception 'We could not find an unpaid order with this code and number';
  end if;
  return 'payment_submitted';
exception when unique_violation then
  raise exception 'This UPI transaction ID has already been used for another order';
end;
$$;

-- The customer's screen polls this to see when the outlet has confirmed the payment.
create or replace function public.upi_order_status(p_code text, p_phone text)
returns table (status text, total_paise integer)
language sql
security definer
stable
set search_path = ''
as $$
  select o.status, o.amount_paise
  from public.orders o
  where o.order_code = upper(btrim(coalesce(p_code, '')))
    and o.customer_phone = public.normalise_mobile(p_phone)
    and o.payment_method = 'upi';
$$;

-- Outlet only. p_received_paise is what the outlet actually received; it must equal the order amount.
create or replace function public.confirm_upi_payment(
  p_code text,
  p_received_paise integer default null,
  p_note text default null
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.orders o
     set status = 'paid', verified_at = now(), verify_note = p_note
   where o.order_code = upper(btrim(coalesce(p_code, '')))
     and o.payment_method = 'upi'
     and o.status = 'payment_submitted'
     and (p_received_paise is null or p_received_paise = o.amount_paise)
  returning o.id into v_id;
  if v_id is null then
    raise exception 'No order is waiting for verification with this code and amount';
  end if;
  return 'paid';
end;
$$;

create or replace function public.reject_upi_payment(p_code text, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.orders o
     set status = 'failed', verified_at = now(), verify_note = p_note
   where o.order_code = upper(btrim(coalesce(p_code, '')))
     and o.payment_method = 'upi'
     and o.status in ('payment_submitted', 'pending_payment')
  returning o.id into v_id;
  if v_id is null then
    raise exception 'No open order with this code';
  end if;
  return 'failed';
end;
$$;

-- What the outlet checks: every payment the customers say they made and that is not verified yet.
create or replace view public.upi_orders_to_verify as
select o.order_code,
       f.name as outlet,
       o.customer_name,
       o.customer_phone,
       o.amount_paise / 100.0 as amount_rupees,
       o.upi_reference as upi_transaction_id,
       o.payment_submitted_at,
       (select string_agg(oi.quantity || ' x ' || oi.item_name_snapshot, ', ' order by oi.id)
          from public.order_items oi where oi.order_id = o.id) as items
from public.orders o
join public.food_outlets f on f.id = o.outlet_id
where o.payment_method = 'upi' and o.status = 'payment_submitted'
order by o.payment_submitted_at;

revoke all on function public.normalise_mobile(text) from public, anon, authenticated;
revoke all on function public.create_upi_order(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.submit_upi_payment(text, text, text) from public, anon, authenticated;
revoke all on function public.upi_order_status(text, text) from public, anon, authenticated;
revoke all on function public.confirm_upi_payment(text, integer, text) from public, anon, authenticated;
revoke all on function public.reject_upi_payment(text, text) from public, anon, authenticated;
revoke all on public.upi_orders_to_verify from public, anon, authenticated;

grant execute on function public.create_upi_order(text, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function public.submit_upi_payment(text, text, text) to anon, authenticated, service_role;
grant execute on function public.upi_order_status(text, text) to anon, authenticated, service_role;
grant execute on function public.confirm_upi_payment(text, integer, text) to service_role;
grant execute on function public.reject_upi_payment(text, text) to service_role;
grant execute on function public.normalise_mobile(text) to service_role;
grant select on public.upi_orders_to_verify to service_role;
