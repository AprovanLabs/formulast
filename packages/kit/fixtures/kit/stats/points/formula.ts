import { defineFormula, f, mean } from 'formulast';

export default defineFormula({
  title: 'Menu points',
  summary: 'Plots dishes by price and margin with a trend line.',
  about: 'A fixture for tests. It plots dishes on a scatter chart with reference lines.',
  tags: ['menu', 'scatter'],
  inputs: {
    dishes: f.table({
      label: 'Dishes',
      min: 2,
      max: 40,
      columns: {
        dish: f.text({ label: 'Dish' }),
        kind: f.choice({ label: 'Kind', options: { main: 'Main', side: 'Side' } }),
        price: f.money({ label: 'Price', min: 1, max: 1000, currency: 'EUR' }),
        margin: f.percent({ label: 'Margin', min: 0, max: 100 }),
      },
    }),
  },
  outputs: {
    average: f.percent({ label: 'Average margin' }),
    middle: f.money({ label: 'Average price', currency: 'EUR' }),
    points: f.table({
      label: 'Points',
      columns: {
        dish: f.text({ label: 'Dish' }),
        kind: f.choice({ label: 'Kind', options: { main: 'Main', side: 'Side' } }),
        price: f.money({ label: 'Price', currency: 'EUR' }),
        margin: f.percent({ label: 'Margin' }),
        fit: f.percent({ label: 'Trend' }),
      },
    }),
  },
  chart: {
    type: 'scatter',
    table: 'points',
    x: 'price',
    y: ['margin'],
    group: 'kind',
    label: 'dish',
    trend: 'fit',
    lines: [
      { y: 'average', label: 'Average' },
      { x: 'middle', label: 'Mean price' },
    ],
  },
  compute: ({ dishes }) => {
    const average = mean(dishes.map((d) => d.margin));
    const middle = mean(dishes.map((d) => d.price));
    const vx = dishes.reduce((t, d) => t + (d.price - middle) ** 2, 0);
    const k = vx
      ? dishes.reduce((t, d) => t + (d.price - middle) * (d.margin - average), 0) / vx
      : 0;
    return {
      average,
      middle,
      points: dishes.map((d) => ({ ...d, fit: average + k * (d.price - middle) })),
    };
  },
  examples: [
    {
      title: 'Lunch',
      inputs: {
        dishes: [
          { dish: 'Soup', kind: 'side', price: 6, margin: 70 },
          { dish: 'Salad', kind: 'side', price: 8, margin: 62 },
          { dish: 'Pasta', kind: 'main', price: 14, margin: 65 },
          { dish: 'Steak', kind: 'main', price: 26, margin: 40 },
          { dish: 'Fish', kind: 'main', price: 22, margin: 48 },
        ],
      },
      outputs: { average: 57 },
    },
    {
      title: 'Pair',
      inputs: {
        dishes: [
          { dish: 'Tea', kind: 'side', price: 3, margin: 80 },
          { dish: 'Pie', kind: 'main', price: 9, margin: 60 },
        ],
      },
      outputs: { average: 70 },
    },
  ],
});
