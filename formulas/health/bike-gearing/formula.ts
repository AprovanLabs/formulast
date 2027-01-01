import { check, defineFormula, f } from 'formulast';
import { KM_PER_MI, per, systemField } from '../_shared/fitness';

export default defineFormula({
  title: 'Bike gearing',
  summary: 'Lists gear ratio, gear inches, development, and speed for every gear on a bike.',
  about:
    'Each gear is the chainring teeth divided by the cog teeth. Development is the distance rolled per pedal turn, and gear inches express the same thing as the wheel diameter of an old high-wheeler. Gain ratio also accounts for crank length. Enter the rolling circumference of the tire: about 2,105 mm for 700×25, 2,136 mm for 700×28, and 2,290 mm for 29×2.25. Gears are sorted from easiest to hardest, and the step shows the jump from the gear before.',
  tags: [
    'bike gearing',
    'gear inches',
    'gear ratio',
    'bicycle gears',
    'cadence to speed',
    'development',
    'gain ratio',
    'cassette',
    'chainring',
    'what speed in this gear',
  ],
  equation:
    'ratio = chainring ÷ cog\ndevelopment = ratio × wheel circumference\ngear inches = ratio × wheel diameter (in)\ngain ratio = ratio × wheel radius ÷ crank length\nspeed = development × cadence',
  sources: [
    { title: 'Sheldon Brown, Gear calculator', url: 'https://www.sheldonbrown.com/gear-calc.html' },
  ],
  chart: { type: 'bar', table: 'gears', x: 'gear', y: ['speed'], title: 'Speed in each gear' },
  inputs: {
    rings: f.list({
      label: 'Chainrings (teeth)',
      of: f.integer({ label: 'Teeth', min: 20, max: 70 }),
      min: 1,
      max: 3,
    }),
    cogs: f.list({
      label: 'Cassette cogs (teeth)',
      of: f.integer({ label: 'Teeth', min: 9, max: 60 }),
      min: 1,
      max: 14,
    }),
    cadence: f.number({ label: 'Cadence', unit: 'rpm', min: 20, max: 200, default: 90 }),
    wheel: f.number({
      label: 'Wheel circumference',
      unit: 'mm',
      min: 900,
      max: 3000,
      default: 2136,
      help: 'About 2,105 for 700×25, 2,136 for 700×28, 2,290 for 29×2.25.',
    }),
    units: systemField(),
    crank: f.number({
      label: 'Crank length',
      unit: 'mm',
      min: 100,
      max: 220,
      default: 172.5,
      advanced: true,
    }),
  },
  outputs: {
    range: f.percent({
      label: 'Gear range',
      decimals: 0,
      help: 'Hardest gear divided by easiest.',
    }),
    lowSpeed: f.number({ label: 'Speed in easiest gear', ...per('km/h', 'mph'), decimals: 1 }),
    highSpeed: f.number({ label: 'Speed in hardest gear', ...per('km/h', 'mph'), decimals: 1 }),
    lowInches: f.number({ label: 'Easiest gear', unit: 'gear in', decimals: 1 }),
    highInches: f.number({ label: 'Hardest gear', unit: 'gear in', decimals: 1 }),
    gears: f.table({
      label: 'Gears',
      columns: {
        gear: f.text({ label: 'Gear' }),
        ratio: f.number({ label: 'Ratio', decimals: 2 }),
        inches: f.number({ label: 'Gear inches', decimals: 1 }),
        development: f.number({ label: 'Development', unit: 'm', decimals: 2 }),
        gain: f.number({ label: 'Gain ratio', decimals: 2 }),
        speed: f.number({ label: 'Speed', ...per('km/h', 'mph'), decimals: 1 }),
        step: f.optional(f.percent({ label: 'Step', decimals: 1 })),
      },
    }),
  },
  compute: ({ rings, cogs, cadence, wheel, units, crank }) => {
    check(new Set(rings).size === rings.length, 'List each chainring once.', 'rings');
    check(new Set(cogs).size === cogs.length, 'List each cog once.', 'cogs');
    const all = rings
      .flatMap((a) => cogs.map((b) => ({ a, b, r: a / b })))
      .sort((x, y) => x.r - y.r || x.a - y.a);
    const gears = all.map(({ a, b, r }, i) => {
      const dev = (r * wheel) / 1000;
      const kmh = (dev * cadence * 60) / 1000;
      return {
        gear: `${a}×${b}`,
        ratio: r,
        inches: (r * wheel) / Math.PI / 25.4,
        development: dev,
        gain: (r * wheel) / (2 * Math.PI) / crank,
        speed: units === 'metric' ? kmh : kmh / KM_PER_MI,
        step: i ? (r / all[i - 1].r - 1) * 100 : null,
      };
    });
    const lo = gears[0];
    const hi = gears[gears.length - 1];
    return {
      range: (hi.ratio / lo.ratio) * 100,
      lowSpeed: lo.speed,
      highSpeed: hi.speed,
      lowInches: lo.inches,
      highInches: hi.inches,
      gears,
    };
  },
  examples: [
    {
      title: 'Compact road double, 11–32',
      inputs: { rings: [50, 34], cogs: [11, 12, 13, 14, 16, 18, 20, 22, 25, 28, 32] },
      outputs: {
        range: 427.8074866,
        lowSpeed: 12.2553,
        highSpeed: 52.42909091,
        highInches: 121.6732135,
      },
    },
    {
      title: 'Single speed',
      inputs: { rings: [48], cogs: [16], cadence: 80, wheel: 2100, crank: 170 },
      outputs: {
        range: 100,
        gears: [{ ratio: 3, development: 6.3, speed: 30.24, gain: 5.89809495 }],
      },
    },
    {
      title: 'Three gears in mph',
      inputs: { rings: [40], cogs: [10, 20, 40], units: 'imperial', wheel: 2200 },
      outputs: {
        range: 400,
        gears: [{ gear: '40×40' }, { step: 100, speed: 14.76377953 }, { gear: '40×10' }],
      },
    },
  ],
});
