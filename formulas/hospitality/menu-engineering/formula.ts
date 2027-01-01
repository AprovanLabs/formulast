import { check, defineFormula, f, sum } from 'formulast';
import { amount, money, name, named, pct } from '../_shared/common';

const KINDS = [
  { kind: 'Star', advice: 'Feature' },
  { kind: 'Plowhorse', advice: 'Reprice or cut cost' },
  { kind: 'Puzzle', advice: 'Promote' },
  { kind: 'Dog', advice: 'Rework or drop' },
];

const dish = (dish: string, sold: number, price: number, cost: number) => ({
  dish,
  sold,
  price,
  cost,
});

export default defineFormula({
  title: 'Menu engineering',
  summary:
    'Sorts menu items into stars, plowhorses, puzzles, and dogs by popularity and contribution margin.',
  about:
    'Kasavana and Smith’s method compares each dish with the rest of its menu section. A dish is popular when its share of items sold reaches 70% of an even share, so 7% on a ten-item menu. Its margin is high when price less plate cost is at least the sales-weighted average margin. Stars score on both, plowhorses sell well at a thin margin, puzzles earn well but sell slowly, and dogs do neither. Compare like with like, such as entrées with entrées. The method ignores labor and the role a dish plays in drawing guests, so use judgment before cutting.',
  tags: [
    'menu matrix',
    'menu mix',
    'contribution margin',
    'kasavana smith',
    'stars plowhorses puzzles dogs',
    'food cost',
    'restaurant',
    'which dishes should i drop',
  ],
  equation:
    'margin = price − plate cost\nmix = sold ÷ total sold\npopular if mix ≥ 70% ÷ number of dishes\nhigh margin if margin ≥ total margin ÷ total sold',
  sources: [
    {
      title:
        'Michael L. Kasavana and Donald I. Smith, Menu Engineering: A Practical Guide to Menu Analysis (1982)',
    },
    {
      title:
        'LeBruto, Quain, and Ashley, Menu Engineering: A Model Including Labor, FIU Hospitality Review (1995)',
      url: 'https://digitalcommons.fiu.edu/cgi/viewcontent.cgi?article=1237&context=hospitalityreview',
    },
  ],
  inputs: {
    menu: f.table({
      label: 'Menu items',
      min: 2,
      max: 60,
      columns: {
        dish: name('Dish'),
        sold: f.integer({ label: 'Sold', min: 0, max: 1e7 }),
        price: amount('Price', { min: 0.01, max: 1e5 }),
        cost: amount('Plate cost', { max: 1e5 }),
      },
    }),
    hurdle: f.percent({
      label: 'Popularity hurdle',
      help: 'Share of an even split that counts as popular.',
      min: 1,
      max: 100,
      default: 70,
      advanced: true,
    }),
  },
  outputs: {
    total: money('Total contribution margin'),
    average: money('Average margin per dish sold'),
    threshold: pct('Popularity threshold'),
    foodCost: pct('Overall food cost'),
    items: f.table({
      label: 'Menu items ranked',
      columns: {
        dish: f.text({ label: 'Dish' }),
        kind: f.text({ label: 'Category' }),
        mix: pct('Mix'),
        margin: money('Margin'),
        earned: money('Total margin'),
        advice: f.text({ label: 'Response' }),
      },
    }),
  },
  compute: ({ menu, hurdle }) => {
    const sold = sum(menu.map((m) => m.sold));
    check(sold > 0, 'At least one dish must have sales.', 'menu');
    const revenue = sum(menu.map((m) => m.sold * m.price));
    const cost = sum(menu.map((m) => m.sold * m.cost));
    const total = revenue - cost;
    const average = total / sold;
    const threshold = hurdle / menu.length;
    const items = menu
      .map((m, i) => {
        const mix = (m.sold / sold) * 100;
        const margin = m.price - m.cost;
        const popular = mix >= threshold - 1e-9;
        const high = margin >= average - 1e-9;
        const rank = (popular ? 0 : 2) + (high ? 0 : 1);
        return { rank, dish: named(m.dish, i, 'Dish'), mix, margin, earned: margin * m.sold };
      })
      .sort((a, b) => a.rank - b.rank || b.earned - a.earned)
      .map(({ rank, ...r }) => ({ ...r, ...KINDS[rank] }));
    return { total, average, threshold, foodCost: (cost / revenue) * 100, items };
  },
  examples: [
    {
      title: 'Dinner entrées for a month',
      inputs: {
        menu: [
          dish('Burger', 420, 18, 5.5),
          dish('Salmon', 260, 28, 9),
          dish('Pasta primavera', 310, 20, 4),
          dish('Caesar salad', 350, 14, 4.5),
          dish('Ribeye', 120, 42, 17),
          dish('Fish tacos', 90, 17, 6),
          dish('Mushroom risotto', 70, 24, 6),
          dish('Club sandwich', 200, 15, 5),
        ],
      },
      outputs: {
        total: 25725,
        average: 14.134615,
        threshold: 8.75,
        foodCost: 30.82818,
        items: [
          { dish: 'Pasta primavera', kind: 'Star' },
          { dish: 'Salmon', kind: 'Star' },
          { dish: 'Burger', kind: 'Plowhorse' },
          { dish: 'Caesar salad', kind: 'Plowhorse' },
          { dish: 'Club sandwich', kind: 'Plowhorse' },
          { dish: 'Ribeye', kind: 'Puzzle' },
          { dish: 'Mushroom risotto', kind: 'Puzzle' },
          { dish: 'Fish tacos', kind: 'Dog' },
        ],
      },
    },
    {
      title: 'Two dishes',
      inputs: { menu: [dish('Soup', 60, 10, 4), dish('Stew', 40, 10, 6)] },
      outputs: {
        total: 520,
        average: 5.2,
        threshold: 35,
        items: [
          { kind: 'Star', mix: 60 },
          { kind: 'Plowhorse', margin: 4 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { menu: [dish('A', 0, 10, 4), dish('B', 0, 10, 4)] }, message: 'must have sales' },
  ],
});
