import { defineFormula, f, sum } from 'formulast';
import { up } from '../_shared/press';

const RUNS = [12, 24, 48, 72, 144, 288, 500];

export default defineFormula({
  title: 'Screen print pricing',
  summary:
    'Prices a screen printing order per shirt from the screens, colors, print locations, and quantity.',
  about:
    'Every ink color at every print location needs its own screen, and dark garments usually need one more for a white underbase. Screen and setup costs are spread over the whole order, which is why small runs cost so much per shirt. Each shirt then carries the blank, a charge for every impression, and any finishing. Garment and printing markups are separate because many shops mark blanks up less than their own labor. The default rates are illustrative; use your shop’s numbers or a printer’s quote.',
  tags: [
    't-shirt printing cost',
    'screen printing quote',
    'custom shirts',
    'how much to screen print shirts',
    'apparel decoration',
    'screen setup fee',
    'merch pricing',
  ],
  equation:
    'screens = Σ (colors + underbase) over locations\nsetup = screens × cost per screen + setup per location + artwork\nprinting per shirt = screens × cost per impression + finishing\nprice = blanks ordered ÷ quantity × blank × (1 + garment markup) + (setup ÷ quantity + printing) × (1 + print markup)',
  inputs: {
    quantity: f.integer({ label: 'Shirts', min: 1, max: 1_000_000 }),
    locations: f.table({
      label: 'Print locations',
      min: 1,
      max: 8,
      columns: {
        place: f.text({ label: 'Location', maxLength: 40, default: '' }),
        colors: f.integer({ label: 'Colors', min: 1, max: 16, default: 1 }),
      },
    }),
    blank: f.money({ label: 'Blank garment cost', min: 0, max: 1000, default: 4 }),
    underbase: f.boolean({ label: 'White underbase for dark garments', default: false }),
    screen: f.money({
      label: 'Cost per screen',
      min: 0,
      max: 1000,
      default: 20,
      help: 'Film, emulsion, burning, and reclaiming.',
    }),
    impression: f.money({
      label: 'Cost per impression',
      min: 0,
      max: 100,
      default: 0.4,
      help: 'Ink and press labor for one color on one shirt.',
    }),
    garmentMarkup: f.percent({ label: 'Garment markup', min: 0, max: 500, default: 50 }),
    printMarkup: f.percent({ label: 'Printing markup', min: 0, max: 500, default: 60 }),
    locationSetup: f.money({
      label: 'Setup per location',
      min: 0,
      max: 1000,
      default: 10,
      advanced: true,
    }),
    artwork: f.money({
      label: 'Artwork and other one-time cost',
      min: 0,
      max: 100000,
      default: 0,
      advanced: true,
    }),
    finishing: f.money({
      label: 'Finishing per shirt',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Folding, bagging, or tagging.',
    }),
    spoilage: f.percent({ label: 'Garment spoilage', min: 0, max: 50, default: 2, advanced: true }),
    minimum: f.money({
      label: 'Minimum order charge',
      min: 0,
      max: 100000,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    each: f.money({ label: 'Price per shirt' }),
    total: f.money({ label: 'Order total' }),
    costEach: f.money({ label: 'Cost per shirt' }),
    profit: f.money({ label: 'Profit on the order' }),
    margin: f.optional(f.percent({ label: 'Margin', decimals: 1 })),
    screens: f.integer({ label: 'Screens' }),
    setup: f.money({ label: 'Setup cost' }),
    setupEach: f.money({ label: 'Setup cost per shirt' }),
    garments: f.integer({ label: 'Blanks to order' }),
    curve: f.table({
      label: 'Price by quantity',
      columns: {
        run: f.integer({ label: 'Shirts' }),
        price: f.money({ label: 'Price per shirt' }),
        order: f.money({ label: 'Order total' }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'curve',
    x: 'run',
    y: ['price'],
    title: 'Price per shirt by quantity',
  },
  compute: (i) => {
    const screens = sum(i.locations.map((l) => l.colors + (i.underbase ? 1 : 0)));
    const setup = screens * i.screen + i.locations.length * i.locationSetup + i.artwork;
    const quote = (q: number) => {
      const garments = up(q * (1 + i.spoilage / 100));
      const cloth = garments * i.blank;
      const print = setup + q * (screens * i.impression + i.finishing);
      const cost = cloth + print;
      const total = Math.max(
        i.minimum,
        cloth * (1 + i.garmentMarkup / 100) + print * (1 + i.printMarkup / 100),
      );
      return { garments, cost, total };
    };
    const q = i.quantity;
    const r = quote(q);
    return {
      each: r.total / q,
      total: r.total,
      costEach: r.cost / q,
      profit: r.total - r.cost,
      margin: r.total > 0 ? ((r.total - r.cost) / r.total) * 100 : null,
      screens,
      setup,
      setupEach: setup / q,
      garments: r.garments,
      curve: [...new Set([...RUNS, q])]
        .sort((a, b) => a - b)
        .map((run) => {
          const t = quote(run).total;
          return { run, price: t / run, order: t };
        }),
    };
  },
  examples: [
    {
      title: '100 shirts, front and back',
      inputs: {
        quantity: 100,
        locations: [
          { place: 'Front', colors: 2 },
          { place: 'Back', colors: 1 },
        ],
      },
      // 102 × 4 = 408; setup 80; print 80 + 120 = 200; total 612 + 320
      outputs: {
        screens: 3,
        garments: 102,
        setup: 80,
        costEach: 6.08,
        total: 932,
        each: 9.32,
        profit: 324,
      },
    },
    {
      title: 'Dark shirts with underbase',
      inputs: {
        quantity: 48,
        locations: [{ place: 'Front', colors: 3 }],
        underbase: true,
        blank: 5,
      },
      outputs: { screens: 4, garments: 49, setup: 90, total: 634.38, each: 13.21625 },
    },
    {
      title: 'Small order at the minimum',
      inputs: { quantity: 6, locations: [{ colors: 1 }], minimum: 150, spoilage: 0 },
      outputs: { total: 150, each: 25, costEach: 9.4 },
    },
    {
      title: 'Printing on supplied garments',
      inputs: {
        quantity: 200,
        locations: [{ place: 'Chest', colors: 1 }],
        blank: 0,
        screen: 25,
        impression: 0.5,
        locationSetup: 0,
        artwork: 40,
        finishing: 0.25,
        printMarkup: 0,
      },
      outputs: { total: 215, each: 1.075, profit: 0 },
    },
  ],
});
