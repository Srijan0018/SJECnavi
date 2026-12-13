const FOOD_PHOTO_ALT = {
  chai: 'Chai cups with hot milk tea',
  dosa: 'South Indian dosa served with ghee',
  chapati_curry: 'Chapati served with vegetable curry',
  rice_plate: 'Cooked rice served on a plate',
  thali: 'Indian thali meal with rice and sides',
  veg_biryani: 'Vegetable biryani with rice and vegetables',
  egg_curry: 'Egg curry served in a bowl',
  egg_biryani: 'Kerala-style egg biryani',
  chicken_curry_rice: 'Chicken and egg curry served with rice',
  biryani: 'Plate of dum biryani',
  cucumber_salad: 'Fresh salad with cucumber dressing',
  fried_rice: 'Plate of fried rice',
  gobi_manchurian: 'Gobi Manchurian cauliflower dish',
  chilli_chicken: 'Chilli chicken with mint mojitos',
  chicken_kebab: 'Chicken tangdi kebab',
  mango_lassi: 'Glasses of mango lassi',
  sweet_lassi: 'Glass of sweet lassi',
  roohafza_lassi: 'Sweet lassi with roohafza',
  lassi_variety: 'Five varieties of lassi',
  strawberry_lassi: 'Strawberry lassi',
  dry_fruit_lassi: 'Dry fruit lassi',
  lassi_icecream: 'Mango lassi ice cream',
  banana_milkshake: 'Banana milkshake',
  chocolate_milkshake: 'Chocolate milkshake',
  iced_coffee: 'Glass of iced coffee',
  mojito: 'Virgin mojito and fresh mocktail',
  fries: 'French fries',
  burger_fries: 'Burger served with French fries',
  nuggets: 'Chicken-style nuggets',
  maggi: 'Indian Maggi noodles',
  grilled_sandwich: 'Grilled cheese sandwich with tomato soup',
  wrap: 'Chicken and avocado wrap',
  pasta: 'Plate of red sauce pasta',
  french_toast: 'French toast with fruit and syrup',
  samosa: 'Indian samosa snack',
};

const foodMenuData = [
  {
    outlet: 'College Canteen',
    sections: [
      {
        title: 'Breakfast & Snacks',
        items: [
          ['Tea / Coffee', '₹12', 'chai'],
          ['Set Dosa', '₹40', 'dosa'],
          ['Paratha Kurma', '₹40', 'chapati_curry'],
          ['Rice Item of the Day', '₹40', 'rice_plate'],
        ],
      },
      {
        title: 'Meals & Rice · Lunch 11:30 AM–3:00 PM',
        items: [
          ['Extra Rice', '₹20', 'rice_plate'],
          ['Veg Meals', '₹55', 'thali'],
          ['Veg Biriyani', '₹65', 'veg_biryani'],
          ['Egg Meals', '₹70', 'egg_curry'],
          ['Egg Biryani', '₹80', 'egg_biryani'],
          ['Chicken Meals', '₹90', 'chicken_curry_rice'],
          ['Chicken Biriyani', '₹100', 'biryani'],
        ],
      },
      {
        title: 'Breads & Sides',
        items: [
          ['Extra Chapati', '₹12', 'chapati_curry'],
          ['Cucumber Salad', '₹20', 'cucumber_salad'],
          ['Paratha / Chapati Kurma', '₹40', 'chapati_curry'],
          ['Egg Curry with Paratha', '₹55', 'egg_curry'],
        ],
      },
      {
        title: 'Indo-Chinese & Specials',
        items: [
          ['Veg Fried Rice / Noodle', '₹65', 'fried_rice'],
          ['Gobi Manchurian / Chilly Dry', '₹65', 'gobi_manchurian'],
          ['Egg Fried Rice / Noodle', '₹75', 'fried_rice'],
          ['Chicken Fried Rice / Noodle', '₹95', 'fried_rice'],
          ['Paneer Chilly / Manchurian Dry', '₹95', 'gobi_manchurian'],
          ['Chilly Chicken / Manchurian', '₹100', 'chilli_chicken'],
          ['Chicken Kabab', '₹100', 'chicken_kebab'],
          ['Chicken Special', '₹110', 'chicken_curry_rice'],
        ],
      },
    ],
  },
  {
    outlet: 'Lassi Corner',
    sections: [
      {
        title: 'Lassi',
        items: [
          ['Sweet Lassi / Salt Lassi', '₹40 / ₹60', 'sweet_lassi'],
          ['Mango / Banana / Strawberry / Blueberry Lassi', '₹50 / ₹70', 'lassi_variety'],
          ['Roohafza / Paan / Kesar Pista Lassi', '₹50 / ₹70', 'roohafza_lassi'],
          ['Mango Mint Lassi (Seasonal)', '₹60 / ₹80', 'mango_lassi'],
          ['Fruit Lassi', '₹65 / ₹85', 'strawberry_lassi'],
          ['Dry Fruit / Butterscotch / Kesar Badam Lassi', '₹70 / ₹90', 'dry_fruit_lassi'],
          ['Lassi with Ice Cream (Vanilla / Strawberry / Paan / Fig & Honey)', '₹90–₹130', 'lassi_icecream'],
        ],
      },
      {
        title: 'Milkshakes, Cold Coffee & Coolers',
        items: [
          ['Rose Milk / Bornvita Shake / Chikku Shake', '₹75–₹90', 'banana_milkshake'],
          ['Oreo / KitKat / Chocolate / Belgium Dark Chocolate Shake', '₹80–₹100', 'chocolate_milkshake'],
          ['Banana Dates Shake / Dry Fruit Shake', '₹105–₹120', 'banana_milkshake'],
          ['Hard Rock Coffee / Mud Coffee / Coffee with Ice Cream', '₹80–₹110', 'iced_coffee'],
          ['Mint Lime Crusher / Lychee Cooler / Guava Soda', '₹75', 'mojito'],
          ['Blue Curacao / Virgin Mojito / Fresh Fruit Juices', '₹60–₹85', 'mojito'],
        ],
      },
      {
        title: 'Snacks, Fries & Maggi',
        items: [
          ['French Fries / Peri Peri Fries / Cheese Fries', '₹60–₹75', 'fries'],
          ['Loaded Fries / Veg Sticks / Crispy Veg Pops', '₹90–₹100', 'burger_fries'],
          ['Veg Nuggets / Chicken Nuggets / Chicken Popcorn', '₹80–₹115', 'nuggets'],
          ['Veg Maggi / Peri Peri Maggi / Cheese Maggi', '₹70–₹90', 'maggi'],
          ['Egg Maggi / Chicken Maggi', '₹85–₹105', 'maggi'],
        ],
      },
      {
        title: 'Sandwiches, Burgers & Wraps',
        items: [
          ['Sandwiches & Toasts (Veg, Corn, Paneer Tikka, Club)', '₹60–₹110', 'grilled_sandwich'],
          ['Burgers (Aloo, Veg, Paneer, Mushroom, Chicken)', '₹50–₹100', 'burger_fries'],
          ['Wraps & Quesadillas (Veg, Paneer, Chicken)', '₹80–₹120', 'wrap'],
        ],
      },
      {
        title: 'Pasta, French Toast & Combos',
        items: [
          ['Pasta & Fettuccine Selections', '₹90–₹140', 'pasta'],
          ['French Toast (Classic, Masala, Nutella)', '₹79–₹99', 'french_toast'],
          ['Value Combos (Lemonade/Juice with Samosa or Sandwich)', '₹79–₹99', 'samosa'],
        ],
      },
    ],
  },
].map((outlet) => ({
  ...outlet,
  sections: outlet.sections.map((section) => ({
    ...section,
    items: section.items.map(([name, price, photo]) => ({
      name,
      price,
      photo,
      photoAlt: FOOD_PHOTO_ALT[photo],
      estimated: true,
    })),
  })),
}));

export const foodMenu = foodMenuData;
