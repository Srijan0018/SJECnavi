import { foodMenu } from '../data/food-menu.js';
const rows=[],skipped=[];
foodMenu.forEach((o,oi)=>o.sections.forEach((s,si)=>s.items.forEach((it,ii)=>{
  if(!s.onBoard) return;
  const m=/^₹\s*(\d+)$/.exec(String(it.price).trim());
  const id=`menu-${oi+1}-${si+1}-${ii+1}`;
  if(m) rows.push([id,Number(m[1])*100,it.name,o.outlet]); else skipped.push(`${o.outlet} / ${s.title} / ${it.name} (${it.price})`);
})));
let out=`-- Lassi Corner: make the items with a single printed price on the menu board payable online.
-- Run this in the Supabase SQL editor ONLY after the outlet has confirmed the board prices are current.
-- It sets an exact price and marks each item eligible; it does not switch checkout on (see the last statement).
update public.menu_items as m set
  price_paise = v.paise,
  price_estimated = false,
  checkout_eligible = true,
  source_note = 'Price printed on the Lassi Corner menu board; confirmed with the outlet.'
from (values
${rows.map(r=>`  ('${r[0]}', ${r[1]})  -- ${r[3]}: ${r[2]}`).join(',\n')}
) as v(id, paise)
where m.id = v.id;

-- Switch online checkout on (needs the Razorpay functions deployed with RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET; use test keys first):
-- update public.checkout_settings set checkout_enabled = true where singleton;
`;
if(skipped.length) out+=`\n-- Not made payable (no single printed price): ${skipped.length}\n${skipped.map(x=>'--   '+x).join('\n')}\n`;
import('node:fs').then(fs=>fs.writeFileSync('supabase/queries/enable-lassi-checkout.sql',out));
console.log(rows.length,'payable;',skipped.length,'skipped');
