-- Demo queries for the SJEC campus database. Run in the Supabase SQL editor or: psql "$DATABASE_URL" -f supabase/queries/demo_queries.sql
-- Each block says which DBMS idea it shows.

-- 1. JOIN across four tables: every classroom with its building and floor.
select p.id, p.name, b.short_name as building, f.name as floor
from public.places p
join public.buildings b on b.id = p.building_id
join public.floors f on f.id = p.floor_id
where p.type_code = 'classroom'
order by b.short_name, f.level_no, p.name;

-- 2. GROUP BY + HAVING: buildings with more than ten mapped rooms.
select b.name, count(*) as rooms
from public.buildings b
join public.places p on p.building_id = b.id
group by b.id, b.name
having count(*) > 10
order by rooms desc;

-- 3. Many-to-many: people who belong to more than one department.
select s.name, count(*) as departments, string_agg(d.name, ', ' order by d.name) as which
from public.staff s
join public.staff_departments sd on sd.staff_id = s.id
join public.departments d on d.id = sd.department_id
group by s.id, s.name
having count(*) > 1
order by departments desc, s.name;

-- 4. View: headcount per department.
select * from public.v_department_headcount order by people desc;

-- 5. Subquery: departments with more people than the average department.
select name, people
from public.v_department_headcount
where people > (select avg(people) from public.v_department_headcount)
order by people desc;

-- 6. LEFT JOIN + IS NULL (anti-join): departments with no location on file.
select d.name
from public.departments d
left join public.department_places dp on dp.department_id = d.id
where dp.department_id is null and d.kind = 'academic'
order by d.name;

-- 7. Window function: rank each department's people by name within their department.
select d.name as department, s.name, row_number() over (partition by d.id order by s.name) as n
from public.staff s
join public.staff_departments sd on sd.staff_id = s.id
join public.departments d on d.id = sd.department_id
where d.kind = 'academic'
order by d.name, n
limit 30;

-- 8. CTE + set operation: places that are both a landmark and still need verification, vs only landmarks.
with landmarks as (select id from public.places where is_landmark),
     unverified as (select id from public.places where needs_verification)
select 'landmark and unverified' as kind, count(*) from (select id from landmarks intersect select id from unverified) x
union all
select 'landmark only', count(*) from (select id from landmarks except select id from unverified) y;

-- 9. Stored function: full-text style staff search (every word must match).
select name, designation, departments, office from public.search_staff('dean student', 10);

-- 10. Stored function: where can this person be found? (person -> department -> office)
select s.name, w.*
from public.staff s
cross join lateral public.find_staff_places(s.id) as w
where s.name = 'Dr Harivinod N';

-- 11. Stored function: nearest places on the same floor.
select * from public.nearest_places('1-NW', 5);

-- 12. View over the hub: events, newest first, with upcoming/completed computed from today's date.
select title, event_date, status from public.v_events order by event_date desc;

-- 13. Food menu through a view, cheapest quoted price first (labels are text such as '₹12').
select outlet, section, item, price_label
from public.v_menu
order by outlet, section, nullif(regexp_replace(price_label, '[^0-9]', '', 'g'), '')::int nulls last, item
limit 20;

-- 14. Trigger: changing a menu price writes a history row (rolled back so the demo leaves no trace).
begin;
  update public.menu_items set price_label = '₹99', price_paise = null where id = 'menu-1-1-1';
  select menu_item_id, old_price_label, new_price_label, changed_at
  from public.menu_item_price_history order by id desc limit 1;
rollback;

-- 15. Constraint: a place's floor must belong to its building (this INSERT is rejected).
begin;
  insert into public.places (id, building_id, floor_id, name, type_code)
  values ('DEMO-1', 'AB1', 'AB3-G', 'Wrong floor', 'office');
rollback;

-- 16. Transaction + trigger: a paid order cannot be turned back into a pending one.
begin;
  update public.checkout_settings set checkout_enabled = true;
  select public.create_order_with_items('outlet-1', 'Demo', '9999999999',
    '[{"id": "menu-1-1-1", "quantity": 1}]'::jsonb);
  -- Succeeds only if that item has checkout_eligible = true and a price_paise; otherwise it raises, which is also the point.
rollback;

-- 17. Sales reports (service role only): revenue per outlet per day and best sellers.
select * from public.v_daily_sales order by sale_date desc;
select * from public.v_top_items where rank_in_outlet <= 3 order by outlet, rank_in_outlet;
