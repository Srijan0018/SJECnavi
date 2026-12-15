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
        onBoard: true,
        items: [
          ['Mango Lassi', '₹70', 'mango_lassi'],
          ['Black Currant Lassi', '₹70', 'mango_lassi'],
          ['Butterscotch Lassi', '₹70', 'mango_lassi'],
        ],
      },
      {
        title: 'Milk Shakes',
        onBoard: true,
        items: [
          ['Vanilla Milk Shake', '₹50', 'banana_milkshake'],
          ['Banana Milk Shake', '₹60', 'banana_milkshake'],
          ['Oreo Milk Shake', '₹60', 'banana_milkshake'],
          ['Strawberry Milk Shake', '₹60', 'banana_milkshake'],
          ['Black Currant Milk Shake', '₹60', 'banana_milkshake'],
          ['Chocolate Milk Shake', '₹70', 'banana_milkshake'],
        ],
      },
      {
        title: 'Cold Coffee',
        onBoard: true,
        items: [
          ['Hard Rock Coffee', '₹50', 'iced_coffee'],
          ['8PM Coffee', '₹60', 'iced_coffee'],
          ['Coffee Italia', '₹60', 'iced_coffee'],
          ['Belgian Coffee', '₹70', 'iced_coffee'],
        ],
      },
      {
        title: 'Juice',
        onBoard: true,
        items: [
          ['Lime Juice', '₹20', 'mojito'],
          ['Mint Lime Juice', '₹30', 'mojito'],
          ['Watermelon Juice', '₹40', 'mojito'],
        ],
      },
      {
        title: 'Wraps',
        onBoard: true,
        items: [
          ['Veg Wrap', '₹60', 'wrap'],
          ['Veg Schezwan Wrap', '₹70', 'wrap'],
          ['Chicken Wrap', '₹70', 'wrap'],
          ['Chicken Schezwan Wrap', '₹80', 'wrap'],
          ['Zinger Wrap', '₹100', 'wrap'],
        ],
      },
      {
        title: 'Momos',
        onBoard: true,
        items: [
          ['Chicken Peri Peri Momos', '₹100', 'samosa'],
          ['Chicken Schezwan Momos', '₹100', 'samosa'],
          ['Chicken Tikka Momos', '₹100', 'samosa'],
          ['Paneer Momos', '₹100', 'samosa'],
        ],
      },
      {
        title: 'Sandwich',
        onBoard: true,
        items: [
          ['Veg Sandwich', '₹60', 'grilled_sandwich'],
          ['Veg Schezwan Sandwich', '₹70', 'grilled_sandwich'],
          ['Paneer Sandwich', '₹70', 'grilled_sandwich'],
          ['Chicken Sandwich', '₹70', 'grilled_sandwich'],
          ['Chicken Schezwan Sandwich', '₹80', 'grilled_sandwich'],
        ],
      },
      {
        title: 'French Fries',
        onBoard: true,
        items: [
          ['Salted Fries', '₹60', 'fries'],
          ['Peri Peri Fries', '₹70', 'fries'],
          ['Loaded Fries', '₹150', 'fries'],
        ],
      },
      {
        title: 'Burger',
        onBoard: true,
        items: [
          ['Veg Classic Burger', '₹60', 'burger_fries'],
          ['Veg Cheese Burger', '₹80', 'burger_fries'],
          ['Chicken Classic Burger', '₹70', 'burger_fries'],
          ['Chicken Cheese Burger', '₹90', 'burger_fries'],
          ['Zinger Cheese Burger', '₹120', 'burger_fries'],
          ['Jalapeno Cheese Burger', '₹130', 'burger_fries'],
        ],
      },
      {
        title: 'Extras',
        onBoard: true,
        items: [
          ['Zinger Patty', '₹60', 'burger_fries'],
          ['Burger Patty', '₹30', 'burger_fries'],
          ['Cheese Slice', '₹20', 'burger_fries'],
        ],
      },
      {
        title: 'Veg Fried',
        onBoard: true,
        items: [
          ['Cheese Pops', '₹70', 'nuggets'],
          ['Cheese Fingers (5)', '₹70', 'nuggets'],
          ['Pops Fingers (VPF)', '₹110', 'nuggets'],
          ['Garlic Shots (15)', '₹70', 'nuggets'],
        ],
      },
      {
        title: 'Chicken Fried',
        onBoard: true,
        items: [
          ['Chicken Cheese Pops', '₹70', 'nuggets'],
          ['Chicken Fingers (6)', '₹80', 'nuggets'],
          ['Pops Fingers (CPF)', '₹110', 'nuggets'],
          ['Sausages (5)', '₹100', 'nuggets'],
        ],
      },
      {
        title: 'More Lassi (not on the menu board)',
        items: [
          ['Sweet Lassi / Salt Lassi', '₹40 / ₹60', 'sweet_lassi'],
          ['Banana / Strawberry / Blueberry Lassi', '₹50 / ₹70', 'lassi_variety'],
          ['Roohafza / Paan / Kesar Pista Lassi', '₹50 / ₹70', 'roohafza_lassi'],
          ['Mango Mint Lassi (Seasonal)', '₹60 / ₹80', 'mango_lassi'],
          ['Fruit Lassi', '₹65 / ₹85', 'strawberry_lassi'],
          ['Dry Fruit / Kesar Badam Lassi', '₹70 / ₹90', 'dry_fruit_lassi'],
          ['Lassi with Ice Cream (Vanilla / Strawberry / Paan / Fig & Honey)', '₹90–₹130', 'lassi_icecream'],
        ],
      },
      {
        title: 'More Shakes, Coffee & Coolers (not on the menu board)',
        items: [
          ['Rose Milk / Bornvita Shake / Chikku Shake', '₹75–₹90', 'banana_milkshake'],
          ['KitKat / Belgium Dark Chocolate Shake', '₹80–₹100', 'chocolate_milkshake'],
          ['Banana Dates Shake / Dry Fruit Shake', '₹105–₹120', 'banana_milkshake'],
          ['Mud Coffee / Coffee with Ice Cream', '₹80–₹110', 'iced_coffee'],
          ['Mint Lime Crusher / Lychee Cooler / Guava Soda', '₹75', 'mojito'],
          ['Blue Curacao / Virgin Mojito / Fresh Fruit Juices', '₹60–₹85', 'mojito'],
        ],
      },
      {
        title: 'More Snacks & Maggi (not on the menu board)',
        items: [
          ['Cheese Fries', '₹60–₹75', 'fries'],
          ['Veg Sticks / Crispy Veg Pops', '₹90–₹100', 'burger_fries'],
          ['Veg Nuggets / Chicken Nuggets / Chicken Popcorn', '₹80–₹115', 'nuggets'],
          ['Veg Maggi / Peri Peri Maggi / Cheese Maggi', '₹70–₹90', 'maggi'],
          ['Egg Maggi / Chicken Maggi', '₹85–₹105', 'maggi'],
        ],
      },
      {
        title: 'More Sandwiches, Burgers & Wraps (not on the menu board)',
        items: [
          ['Toasts, Corn & Club Sandwiches', '₹60–₹110', 'grilled_sandwich'],
          ['Aloo / Paneer / Mushroom Burgers', '₹50–₹100', 'burger_fries'],
          ['Paneer Wrap & Quesadillas', '₹80–₹120', 'wrap'],
        ],
      },
      {
        title: 'More: Pasta, French Toast & Combos (not on the menu board)',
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
      onBoard: section.onBoard === true,
    })),
  })),
}));

export const foodMenu = foodMenuData;
