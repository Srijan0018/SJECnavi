-- UPI orders: an unpaid order expires after 30 minutes, and the status check also returns the time the outlet confirmed
-- payment (the bill uses it). An expired order cannot be paid late, so a stale code cannot be reused.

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
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_id uuid;
begin
  if v_ref !~ '^[0-9]{12}$' then
    raise exception 'The UPI transaction ID is 12 digits. Find it in your UPI app under the payment details';
  end if;
  -- an order left unpaid for 30 minutes is closed
  update public.orders o set status = 'cancelled'
   where o.order_code = v_code and o.customer_phone = v_phone and o.payment_method = 'upi'
     and o.status = 'pending_payment' and o.created_at < now() - interval '30 minutes';
  if found then
    raise exception 'This order expired because it was not paid within 30 minutes. If money was deducted, show the transaction ID at the counter; otherwise place a new order';
  end if;
  update public.orders o
     set upi_reference = v_ref, status = 'payment_submitted', payment_submitted_at = now()
   where o.order_code = v_code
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

drop function if exists public.upi_order_status(text, text);
create or replace function public.upi_order_status(p_code text, p_phone text)
returns table (status text, total_paise integer, verified_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders o set status = 'cancelled'
   where o.order_code = upper(btrim(coalesce(p_code, ''))) and o.customer_phone = public.normalise_mobile(p_phone)
     and o.payment_method = 'upi' and o.status = 'pending_payment' and o.created_at < now() - interval '30 minutes';
  return query
    select o.status, o.amount_paise, o.verified_at
    from public.orders o
    where o.order_code = upper(btrim(coalesce(p_code, '')))
      and o.customer_phone = public.normalise_mobile(p_phone)
      and o.payment_method = 'upi';
end;
$$;

revoke all on function public.submit_upi_payment(text, text, text) from public, anon, authenticated;
revoke all on function public.upi_order_status(text, text) from public, anon, authenticated;
grant execute on function public.submit_upi_payment(text, text, text) to anon, authenticated, service_role;
grant execute on function public.upi_order_status(text, text) to anon, authenticated, service_role;
