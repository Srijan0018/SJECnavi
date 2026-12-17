# UPI orders: how the outlet confirms a payment

Customers pay first. An order is only real once **you** have seen the money in your own UPI / bank app.

## Daily routine (Supabase dashboard -> SQL editor)

1. See orders waiting for you:

   ```sql
   select * from public.upi_orders_to_verify;
   ```

   Each row has the order code (SJ-XXXXXX), the customer's name and phone, the amount, the items and the
   12-digit UPI transaction ID they entered.

2. Open your UPI app, find the payment with that transaction ID, and check the **amount** matches.

3. If it matches, confirm (amount in paise: Rs 92 = 9200):

   ```sql
   select public.confirm_upi_payment('SJ-XXXXXX', 9200);
   ```

   The customer's screen changes to "Order confirmed" within about 8 seconds.

4. If you cannot find the payment or the amount is wrong, reject it:

   ```sql
   select public.reject_upi_payment('SJ-XXXXXX', 'payment not received');
   ```

   Do not prepare the food for a rejected order.

Confirm and reject only work from the SQL editor / service role. Customers cannot run them.

## What protects you

- The server prices the order from the menu; the customer cannot change the amount.
- Only items with one fixed price can be paid online. Variant or range prices (for example Rs 40 / Rs 60) are paid at the counter.
- Each transaction ID can be used once, so one payment cannot confirm two orders.
- Limits per phone number and per site stop spam orders.
- `confirm_upi_payment` checks the amount you received against the order total.

## Honest limits

- A personal UPI ID cannot be verified automatically. A person (you) must check. For automatic verification you need a payment gateway (the Razorpay functions in this repo are the starting point).
- A customer can type a transaction ID that does not exist. That is why step 2 matters: never confirm without seeing the payment.
- Some UPI apps refuse pre-filled payment links to personal accounts. The QR code and the "Other UPI apps" button are the fallback.

## Set up

- Apply the migration: `npx supabase db push` (file `supabase/migrations/202612170002_upi_orders.sql`).
- Change the UPI ID or payee name in `data/payment-config.js`.
- Until the migration is applied, the app still works in a local mode: the order lives on the customer's phone only and the screen says so.
