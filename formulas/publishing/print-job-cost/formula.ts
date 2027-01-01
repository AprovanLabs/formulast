import { defineFormula, f } from 'formulast';
import { up } from '../_shared/press';

const RUNS = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];

export default defineFormula({
  title: 'Print job cost',
  summary:
    'Estimates the cost and price of a print job from paper, plates, and press time across quantities.',
  about:
    'Builds up a job the way print estimators do. Plates, makeready, and setup are paid once, so the cost per piece falls as the run grows. Paper, press running time, and finishing grow with the quantity. A form is one distinct press layout; a booklet usually needs several, and each repeats the plates and makeready. For digital printing, set plates to zero and enter the click charge per pass. The default rates are illustrative, so replace them with your shop’s own.',
  tags: [
    'print estimating',
    'offset printing cost',
    'printing quote',
    'cost per piece',
    'how much does printing cost',
    'makeready',
    'print run',
  ],
  equation:
    'sheets per form = ⌈quantity ÷ pieces per sheet⌉\nsheets pulled = forms × (⌈sheets × (1 + spoilage)⌉ + makeready sheets)\nplates = forms × colors front + forms × colors back\npress hours = forms × makeready + sheets × passes ÷ speed\nprice = cost × (1 + markup)',
  inputs: {
    quantity: f.integer({ label: 'Quantity', unit: 'pieces', min: 1, max: 10_000_000 }),
    perSheet: f.integer({ label: 'Pieces per press sheet', min: 1, max: 1000, default: 4 }),
    sheetCost: f.money({ label: 'Paper cost per 1,000 sheets', min: 0, max: 100000, default: 150 }),
    front: f.integer({ label: 'Colors on front', min: 1, max: 12, default: 4 }),
    back: f.integer({ label: 'Colors on back', min: 0, max: 12, default: 4 }),
    plate: f.money({ label: 'Cost per plate', min: 0, max: 10000, default: 20 }),
    makeready: f.number({ label: 'Makeready per form', unit: 'h', min: 0, max: 100, default: 1 }),
    pressRate: f.money({ label: 'Press rate per hour', min: 0, max: 100000, default: 200 }),
    speed: f.number({
      label: 'Press speed',
      unit: 'sheets/h',
      min: 10,
      max: 200000,
      default: 8000,
    }),
    markup: f.percent({ label: 'Markup on cost', min: 0, max: 500, default: 30 }),
    forms: f.integer({
      label: 'Forms',
      min: 1,
      max: 200,
      default: 1,
      advanced: true,
      help: 'Distinct press layouts in one finished piece.',
    }),
    perfecting: f.boolean({
      label: 'Both sides in one pass',
      default: false,
      advanced: true,
      help: 'For a perfecting or duplex press.',
    }),
    spoilage: f.percent({
      label: 'Running spoilage',
      min: 0,
      max: 100,
      default: 3,
      advanced: true,
    }),
    wasteSheets: f.integer({
      label: 'Makeready sheets per form',
      min: 0,
      max: 10000,
      default: 100,
      advanced: true,
    }),
    click: f.money({
      label: 'Click or ink charge per pass',
      min: 0,
      max: 100,
      default: 0,
      decimals: 3,
      advanced: true,
    }),
    setup: f.money({
      label: 'Prepress and other setup',
      min: 0,
      max: 1e6,
      default: 50,
      advanced: true,
    }),
    finishing: f.money({
      label: 'Finishing per 1,000 pieces',
      min: 0,
      max: 100000,
      default: 20,
      advanced: true,
    }),
  },
  outputs: {
    priceEach: f.money({ label: 'Price per piece', decimals: 3 }),
    price: f.money({ label: 'Job price' }),
    cost: f.money({ label: 'Job cost' }),
    costEach: f.money({ label: 'Cost per piece', decimals: 3 }),
    paper: f.money({ label: 'Paper' }),
    plates: f.money({ label: 'Plates' }),
    press: f.money({ label: 'Press time and clicks' }),
    other: f.money({ label: 'Setup and finishing' }),
    sheets: f.integer({ label: 'Sheets pulled' }),
    plateCount: f.integer({ label: 'Number of plates' }),
    hours: f.number({ label: 'Press time', unit: 'h', decimals: 2 }),
    curve: f.table({
      label: 'Cost by quantity',
      columns: {
        run: f.integer({ label: 'Quantity' }),
        each: f.money({ label: 'Price per piece', decimals: 3 }),
        eachCost: f.money({ label: 'Cost per piece', decimals: 3 }),
        job: f.money({ label: 'Job price' }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'curve',
    x: 'run',
    y: ['each'],
    title: 'Price per piece by quantity',
  },
  compute: (i) => {
    const passes = i.back > 0 && !i.perfecting ? 2 : 1;
    const plateCount = i.forms * (i.front + i.back);
    const plates = plateCount * i.plate;
    const job = (q: number) => {
      const sheets = i.forms * (up(up(q / i.perSheet) * (1 + i.spoilage / 100)) + i.wasteSheets);
      const hours = i.forms * i.makeready + (sheets * passes) / i.speed;
      const paper = (sheets / 1000) * i.sheetCost;
      const press = hours * i.pressRate + sheets * passes * i.click;
      const other = i.setup + (q / 1000) * i.finishing;
      const cost = paper + plates + press + other;
      return { sheets, hours, paper, press, other, cost, price: cost * (1 + i.markup / 100) };
    };
    const j = job(i.quantity);
    const runs = [...new Set([...RUNS, i.quantity])].sort((a, b) => a - b);
    return {
      priceEach: j.price / i.quantity,
      price: j.price,
      cost: j.cost,
      costEach: j.cost / i.quantity,
      paper: j.paper,
      plates,
      press: j.press,
      other: j.other,
      sheets: j.sheets,
      plateCount,
      hours: j.hours,
      curve: runs.map((run) => {
        const r = job(run);
        return { run, each: r.price / run, eachCost: r.cost / run, job: r.price };
      }),
    };
  },
  examples: [
    {
      title: '5,000 flyers, four up, full color',
      inputs: { quantity: 5000 },
      outputs: {
        sheets: 1388,
        hours: 1.347,
        plateCount: 8,
        cost: 787.6,
        price: 1023.88,
        priceEach: 0.204776,
      },
    },
    {
      title: 'One-color letterhead, no waste',
      inputs: {
        quantity: 2000,
        perSheet: 2,
        sheetCost: 100,
        front: 1,
        back: 0,
        plate: 25,
        makeready: 0.5,
        pressRate: 100,
        speed: 4000,
        markup: 50,
        spoilage: 0,
        wasteSheets: 0,
        setup: 0,
        finishing: 0,
      },
      outputs: { sheets: 1000, hours: 0.75, cost: 200, price: 300, priceEach: 0.15 },
    },
    {
      title: 'Digital postcards',
      inputs: {
        quantity: 500,
        sheetCost: 200,
        plate: 0,
        makeready: 0.25,
        pressRate: 80,
        speed: 2000,
        perfecting: true,
        spoilage: 0,
        wasteSheets: 5,
        click: 0.2,
        setup: 20,
        finishing: 40,
        markup: 0,
      },
      outputs: { sheets: 130, paper: 26, press: 51.2, other: 40, cost: 117.2 },
    },
    {
      title: 'Booklet in four forms',
      inputs: { quantity: 3000, perSheet: 1, forms: 4, spoilage: 5 },
      outputs: {
        sheets: 13000,
        hours: 7.25,
        plateCount: 32,
        cost: 4150.0,
        price: 5395.0,
        priceEach: 1.798333,
      },
    },
  ],
});
