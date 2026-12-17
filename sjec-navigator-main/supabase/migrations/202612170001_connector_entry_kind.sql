-- A connector can also be a level entrance between two floors that open onto different ground levels
-- (the Administrative Block's front door enters the Upper Ground floor with no steps).
alter table public.connectors drop constraint if exists connectors_kind_check;
alter table public.connectors
  add constraint connectors_kind_check check (kind in ('stairs', 'lift', 'entry'));
