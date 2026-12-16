-- Lassi Corner: make the items with a single printed price on the menu board payable online.
-- Run this in the Supabase SQL editor ONLY after the outlet has confirmed the board prices are current.
-- It sets an exact price and marks each item eligible; it does not switch checkout on (see the last statement).
update public.menu_items as m set
  price_paise = v.paise,
  price_estimated = false,
  checkout_eligible = true,
  source_note = 'Price printed on the Lassi Corner menu board; confirmed with the outlet.'
from (values
  ('menu-2-1-1', 7000),  -- Lassi Corner: Mango Lassi
  ('menu-2-1-2', 7000),  -- Lassi Corner: Black Currant Lassi
  ('menu-2-1-3', 7000),  -- Lassi Corner: Butterscotch Lassi
  ('menu-2-2-1', 5000),  -- Lassi Corner: Vanilla Milk Shake
  ('menu-2-2-2', 6000),  -- Lassi Corner: Banana Milk Shake
  ('menu-2-2-3', 6000),  -- Lassi Corner: Oreo Milk Shake
  ('menu-2-2-4', 6000),  -- Lassi Corner: Strawberry Milk Shake
  ('menu-2-2-5', 6000),  -- Lassi Corner: Black Currant Milk Shake
  ('menu-2-2-6', 7000),  -- Lassi Corner: Chocolate Milk Shake
  ('menu-2-3-1', 5000),  -- Lassi Corner: Hard Rock Coffee
  ('menu-2-3-2', 6000),  -- Lassi Corner: 8PM Coffee
  ('menu-2-3-3', 6000),  -- Lassi Corner: Coffee Italia
  ('menu-2-3-4', 7000),  -- Lassi Corner: Belgian Coffee
  ('menu-2-4-1', 2000),  -- Lassi Corner: Lime Juice
  ('menu-2-4-2', 3000),  -- Lassi Corner: Mint Lime Juice
  ('menu-2-4-3', 4000),  -- Lassi Corner: Watermelon Juice
  ('menu-2-5-1', 6000),  -- Lassi Corner: Veg Wrap
  ('menu-2-5-2', 7000),  -- Lassi Corner: Veg Schezwan Wrap
  ('menu-2-5-3', 7000),  -- Lassi Corner: Chicken Wrap
  ('menu-2-5-4', 8000),  -- Lassi Corner: Chicken Schezwan Wrap
  ('menu-2-5-5', 10000),  -- Lassi Corner: Zinger Wrap
  ('menu-2-6-1', 10000),  -- Lassi Corner: Chicken Peri Peri Momos
  ('menu-2-6-2', 10000),  -- Lassi Corner: Chicken Schezwan Momos
  ('menu-2-6-3', 10000),  -- Lassi Corner: Chicken Tikka Momos
  ('menu-2-6-4', 10000),  -- Lassi Corner: Paneer Momos
  ('menu-2-7-1', 6000),  -- Lassi Corner: Veg Sandwich
  ('menu-2-7-2', 7000),  -- Lassi Corner: Veg Schezwan Sandwich
  ('menu-2-7-3', 7000),  -- Lassi Corner: Paneer Sandwich
  ('menu-2-7-4', 7000),  -- Lassi Corner: Chicken Sandwich
  ('menu-2-7-5', 8000),  -- Lassi Corner: Chicken Schezwan Sandwich
  ('menu-2-8-1', 6000),  -- Lassi Corner: Salted Fries
  ('menu-2-8-2', 7000),  -- Lassi Corner: Peri Peri Fries
  ('menu-2-8-3', 15000),  -- Lassi Corner: Loaded Fries
  ('menu-2-9-1', 6000),  -- Lassi Corner: Veg Classic Burger
  ('menu-2-9-2', 8000),  -- Lassi Corner: Veg Cheese Burger
  ('menu-2-9-3', 7000),  -- Lassi Corner: Chicken Classic Burger
  ('menu-2-9-4', 9000),  -- Lassi Corner: Chicken Cheese Burger
  ('menu-2-9-5', 12000),  -- Lassi Corner: Zinger Cheese Burger
  ('menu-2-9-6', 13000),  -- Lassi Corner: Jalapeno Cheese Burger
  ('menu-2-10-1', 6000),  -- Lassi Corner: Zinger Patty
  ('menu-2-10-2', 3000),  -- Lassi Corner: Burger Patty
  ('menu-2-10-3', 2000),  -- Lassi Corner: Cheese Slice
  ('menu-2-11-1', 7000),  -- Lassi Corner: Cheese Pops
  ('menu-2-11-2', 7000),  -- Lassi Corner: Cheese Fingers (5)
  ('menu-2-11-3', 11000),  -- Lassi Corner: Pops Fingers (VPF)
  ('menu-2-11-4', 7000),  -- Lassi Corner: Garlic Shots (15)
  ('menu-2-12-1', 7000),  -- Lassi Corner: Chicken Cheese Pops
  ('menu-2-12-2', 8000),  -- Lassi Corner: Chicken Fingers (6)
  ('menu-2-12-3', 11000),  -- Lassi Corner: Pops Fingers (CPF)
  ('menu-2-12-4', 10000)  -- Lassi Corner: Sausages (5)
) as v(id, paise)
where m.id = v.id;

-- Switch online checkout on (needs the Razorpay functions deployed with RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET; use test keys first):
-- update public.checkout_settings set checkout_enabled = true where singleton;
