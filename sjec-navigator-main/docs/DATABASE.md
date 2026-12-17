# SJEC Campus Navigator: database

PostgreSQL (hosted on Supabase). The tables and views are described below; the schema is in
`supabase/migrations/`, the data in `supabase/seed.sql` (food) and `supabase/seed_campus.sql` (everything else).

![ER diagram](campus-database-er.png)

(`campus-database-er.svg` is the same diagram as vector; edit `campus-database.dot` and run
`dot -Tpng -Gdpi=130 docs/campus-database.dot -o docs/campus-database-er.png`.)

## Set it up

```bash
npm i -g supabase            # or: npx supabase ...
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push             # runs both migrations
psql "$DATABASE_URL" -f supabase/seed.sql -f supabase/seed_campus.sql   # DATABASE_URL: Project settings > Database
```

Local copy with Docker: `supabase start`, then `supabase db reset` (applies migrations and both seed files).
Regenerate the campus seed after changing a data file: `npm run build:campus-seed`.
Try the queries in `supabase/queries/demo_queries.sql`.

## Entities

| Group | Tables | What they hold |
|---|---|---|
| People | `departments`, `designations`, `offices`, `staff`, `staff_departments` | 300 people, 17 departments, 88 designations, 15 offices (copied from sjec.ac.in, 6 Dec 2026) |
| Places | `buildings`, `floors`, `place_types`, `places`, `connectors` | 26 buildings, 44 floors, 288 rooms/places, 12 stairs and lifts from the campus map |
| Finding people | `department_places`, `office_places`, `staff_places` | Where a person can be found, and how we know |
| Food | `food_outlets`, `menu_sections`, `menu_items`, `orders`, `order_items`, `checkout_settings` | Menus and payments (from the first migration) |
| Hub | `fests`, `fest_highlights`, `fest_links`, `events`, `videos`, `notices`, `external_links` | Events, TIARA archive, videos, notices, each with a source link |
| Other | `feedback`, `menu_item_price_history`, `order_rate_limits`, `staff_directory` | Feedback box, price audit trail, rate limiter, the raw staff snapshot the app reads today |

## Normalization (worked example: the staff list)

The raw snapshot `staff_directory` has one row per (person, department): name, designation, department, category.

* **1NF**: every column holds one value. A person who heads three departments appears in three rows.
* **2NF**: designation and category depend on the *person*, not on the (person, department) pair. They moved to `staff`; the pair became the link table `staff_departments`.
* **3NF**: `designation` text repeated 300 times and determines nothing else, but changing "Asst. Professor" would mean editing many rows. It moved to `designations`. Likewise the office a support person sits in moved to `offices`. No non-key column now depends on another non-key column.

The same reasoning separates `buildings` → `floors` → `places`, and `food_outlets` → `menu_sections` → `menu_items`.
`order_items` deliberately copies the item name and price at order time (a snapshot), so old bills do not change when the menu does.

## Integrity rules in the schema

* Primary keys on every table; composite keys on link tables (`staff_departments`, `department_places`, ...).
* Foreign keys with `on delete` rules; a **composite foreign key** makes a place's floor belong to the place's building.
* `CHECK` constraints for enumerations, ratings (1–5), positive prices, `line_total = unit_price × quantity`, https-only URLs, and "door x and y are both set or both empty".
* A **domain** (`location_basis`) for how we know a location: `published_by_college`, `campus_map`, `building_plan`.
* **Triggers**: `updated_at` on orders, paid/cancelled orders are final, menu price changes are logged in `menu_item_price_history`.
* **Row level security**: visitors can read public tables and insert feedback; orders, sales reports and the price history are service-role only.

## Views and functions

| Object | Purpose |
|---|---|
| `v_staff_directory` | person + designation + all departments + office, with a search text column |
| `v_department_headcount` | people per department (GROUP BY, LEFT JOIN) |
| `v_place_details` | place + type + building + floor |
| `v_events` | events with `upcoming` / `completed` worked out from today's date |
| `v_menu` | outlet, section, item, price, building |
| `v_daily_sales`, `v_top_items` | revenue per day, best sellers ranked per outlet (service role only) |
| `search_staff(q, limit)` | every typed word must match name, role, department or office |
| `find_staff_places(staff_id)` | person-level location, else department (Dean → HOD → faculty room), else office |
| `nearest_places(place_id, n)` | closest places on the same floor |
| `create_order_with_items(...)` | creates an order and its lines in one transaction, pricing from the menu table |

## Honest limits

* **Locations are not verified.** SJEC does not publish cabins, floors or blocks. `department_places` and `office_places` come from the map's building plans (`basis = building_plan`, marked unverified in the app). To record a real cabin insert a row into `staff_places`; it wins over department and office rows.
* **Map coordinates** (`door_x`, `door_y`, sizes) are metres in the campus map's own frame, not GPS.
* The SQL was **not run against a Postgres server** while it was written; `tests/database.test.js` checks the seed against the migration (columns, keys, foreign keys, enum checks) but cannot check SQL syntax. Run `supabase db reset` once and fix anything it reports.
* The web app still reads the bundled staff and hub data files and the food tables. `create_order_with_items`, `search_staff`, `find_staff_places`, `feedback` and the hub tables are ready but not called by the app yet.
