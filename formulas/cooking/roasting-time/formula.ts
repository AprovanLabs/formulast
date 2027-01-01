import { check, defineFormula, f, refuse, round } from 'formulast';
import { G_PER_LB, span, unitBy } from '../_shared/units';

// [from lb, to lb, low, high, per pound?] in minutes
type Band = [number, number, number, number, boolean?];
type Cut = { name: string; oven: [number, number]; done: number; bands: Band[] };

const MEAT = 145;
const BIRD = 165;
const per = (a: number, b: number, lo: number, hi: number): Band => [a, b, lo, hi, true];
const fixed = (a: number, b: number, lo: number, hi: number): Band => [a, b, lo, hi];

const CUTS = {
  turkey: {
    name: 'Turkey, whole, unstuffed',
    oven: [325, 163],
    done: BIRD,
    bands: [
      fixed(8, 12, 165, 180),
      fixed(12, 14, 180, 225),
      fixed(14, 18, 225, 255),
      fixed(18, 20, 255, 270),
      fixed(20, 24, 270, 300),
    ],
  },
  turkeyStuffed: {
    name: 'Turkey, whole, stuffed',
    oven: [325, 163],
    done: BIRD,
    bands: [
      fixed(8, 12, 180, 210),
      fixed(12, 14, 210, 240),
      fixed(14, 18, 240, 255),
      fixed(18, 20, 255, 285),
      fixed(20, 24, 285, 315),
    ],
  },
  turkeyBreast: {
    name: 'Turkey breast',
    oven: [325, 163],
    done: BIRD,
    bands: [fixed(4, 6, 90, 135), fixed(6, 8, 135, 195)],
  },
  chicken: {
    name: 'Chicken, whole',
    oven: [350, 177],
    done: BIRD,
    bands: [fixed(3, 4, 75, 90), fixed(5, 7, 120, 135)],
  },
  duck: { name: 'Duck, whole', oven: [350, 177], done: BIRD, bands: [per(4, 6, 30, 35)] },
  goose: { name: 'Goose, whole', oven: [325, 163], done: BIRD, bands: [fixed(8, 12, 150, 180)] },
  ribBone: {
    name: 'Beef rib roast, bone-in',
    oven: [325, 163],
    done: MEAT,
    bands: [per(4, 6, 23, 25)],
  },
  ribBoneless: {
    name: 'Beef rib roast, boneless',
    oven: [325, 163],
    done: MEAT,
    bands: [per(4, 6, 28, 33)],
  },
  rump: {
    name: 'Beef round or rump roast',
    oven: [325, 163],
    done: MEAT,
    bands: [per(2.5, 4, 30, 35)],
  },
  beefTenderloin: {
    name: 'Beef tenderloin, whole',
    oven: [425, 218],
    done: MEAT,
    bands: [fixed(4, 6, 45, 60)],
  },
  lambLeg: {
    name: 'Leg of lamb, bone-in',
    oven: [325, 163],
    done: MEAT,
    bands: [per(5, 7, 20, 25)],
  },
  lambRolled: {
    name: 'Leg of lamb, boneless, rolled',
    oven: [325, 163],
    done: MEAT,
    bands: [per(4, 7, 25, 30)],
  },
  porkLoin: { name: 'Pork loin roast', oven: [350, 177], done: MEAT, bands: [per(2, 5, 20, 20)] },
  porkButt: {
    name: 'Pork shoulder (Boston butt)',
    oven: [350, 177],
    done: MEAT,
    bands: [per(3, 6, 45, 45)],
  },
  ham: {
    name: 'Ham, fully cooked, bone-in half',
    oven: [325, 163],
    done: 140,
    bands: [per(5, 7, 18, 24)],
  },
  spiralHam: {
    name: 'Ham, fully cooked, spiral cut',
    oven: [325, 163],
    done: 140,
    bands: [per(7, 9, 10, 18)],
  },
} satisfies Record<string, Cut>;
type Key = keyof typeof CUTS;

const DONE: Record<number, string> = {
  165: '165 °F (74 °C)',
  145: '145 °F (63 °C), then rest 3 min',
  140: '140 °F (60 °C) if plant-packed, otherwise 165 °F (74 °C)',
};

function readClock(text: string) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/i.exec(text.trim());
  if (!m) refuse('Write a time such as 18:30 or 6:30 pm.', 'serveAt');
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (min > 59 || h > 23 || (m[3] && (h < 1 || h > 12)))
    refuse('Write a time such as 18:30 or 6:30 pm.', 'serveAt');
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return { at: h * 60 + min, twelve: !!m[3] };
}

function show(t: number, twelve: boolean) {
  const x = ((Math.round(t) % 1440) + 1440) % 1440;
  const h = Math.floor(x / 60);
  const m = String(x % 60).padStart(2, '0');
  return twelve
    ? `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`
    : `${String(h).padStart(2, '0')}:${m}`;
}

export default defineFormula({
  title: 'Roasting time',
  summary: 'Estimates oven roasting time and temperature for common cuts of meat and poultry.',
  about:
    'Times come from the US government’s roasting charts for thawed meat in an uncovered pan. They are planning figures: ovens, pans, and the shape of the cut all change how fast it cooks, so start checking early. Each cut covers only the weights in the chart. On a boundary between two weight bands, the heavier band applies. Give a serving time to see when to put the roast in.',
  tags: [
    'roasting',
    'turkey',
    'roast chicken',
    'cooking time',
    'thanksgiving',
    'prime rib',
    'ham',
    'oven',
    'how long to roast',
  ],
  equation: 'time = weight × minutes per pound, or the chart’s fixed range for that size',
  sources: [
    {
      title: 'FoodSafety.gov, Meat and Poultry Roasting Charts',
      url: 'https://www.foodsafety.gov/food-safety-charts/meat-poultry-charts',
    },
  ],
  caution:
    'Times are approximate. Always confirm doneness with a food thermometer in the thickest part.',
  inputs: {
    cut: f.choice({
      label: 'Cut',
      options: Object.fromEntries(Object.entries(CUTS).map(([k, c]) => [k, c.name])) as Record<
        Key,
        string
      >,
    }),
    weight: f.number({
      label: 'Weight',
      ...unitBy('units', { lb: 'lb', kg: 'kg' }),
      min: 0.5,
      max: 30,
    }),
    units: f.choice({ label: 'Units', default: 'lb', options: { lb: 'Pounds', kg: 'Kilograms' } }),
    serveAt: f.optional(
      f.text({ label: 'Serving time', maxLength: 12, help: 'For example 18:00 or 6 pm.' }),
    ),
    rest: f.integer({
      label: 'Resting time',
      unit: 'min',
      min: 0,
      max: 120,
      default: 20,
      advanced: true,
    }),
  },
  outputs: {
    time: f.text({ label: 'Roasting time' }),
    oven: f.text({ label: 'Oven temperature' }),
    internal: f.text({ label: 'Safe internal temperature' }),
    startAt: f.optional(f.text({ label: 'Into the oven by' })),
    minMinutes: f.number({ label: 'Shortest time', unit: 'min', decimals: 0 }),
    maxMinutes: f.number({ label: 'Longest time', unit: 'min', decimals: 0 }),
  },
  compute: ({ cut, weight, units, serveAt, rest }) => {
    const c: Cut = CUTS[cut];
    const kg = units === 'kg';
    const lb = kg ? (weight * 1000) / G_PER_LB : weight;
    const eps = kg ? 0.05 : 1e-9;
    const hits = c.bands.filter(([a, b]) => lb >= a - eps && lb <= b + eps);
    const limit = (x: number) => (kg ? round((x * G_PER_LB) / 1000, 1) : x);
    const spans: [number, number][] = [];
    for (const [a, b] of c.bands) {
      const prev = spans[spans.length - 1];
      if (prev && prev[1] === a) prev[1] = b;
      else spans.push([a, b]);
    }
    // Accept every weight inside the rounded range the refusal states.
    if (kg && !hits.length)
      for (const [a, b] of spans)
        if (weight >= limit(a) && weight <= limit(b))
          hits.push(c.bands.find((band) => (lb < a ? band[0] === a : band[1] === b))!);
    const ranges = spans.map(([a, b]) => `${limit(a)}–${limit(b)}`).join(' or ');
    check(hits.length, `The chart covers ${c.name.toLowerCase()} of ${ranges} ${units}.`, 'weight');
    const [, , lo, hi, perLb] = hits[hits.length - 1];
    const minMinutes = perLb ? lo * lb : lo;
    const maxMinutes = perLb ? hi * lb : hi;
    let startAt: string | null = null;
    if (serveAt?.trim()) {
      const { at, twelve } = readClock(serveAt);
      startAt = show(at - rest - maxMinutes, twelve);
    }
    return {
      time:
        minMinutes === maxMinutes ? span(minMinutes) : `${span(minMinutes)} – ${span(maxMinutes)}`,
      oven: `${c.oven[0]} °F (${c.oven[1]} °C)`,
      internal: DONE[c.done],
      startAt,
      minMinutes,
      maxMinutes,
    };
  },
  examples: [
    {
      title: 'Thanksgiving turkey',
      inputs: { cut: 'turkey', weight: 15, serveAt: '5:00 pm' },
      outputs: { time: '3 h 45 min – 4 h 15 min', oven: '325 °F (163 °C)', startAt: '12:25 pm' },
    },
    {
      title: 'Sunday chicken',
      inputs: { cut: 'chicken', weight: 3.5 },
      outputs: { minMinutes: 75, maxMinutes: 90, startAt: null },
    },
    {
      title: 'Prime rib',
      inputs: { cut: 'ribBone', weight: 5 },
      outputs: { minMinutes: 115, maxMinutes: 125 },
    },
    {
      title: 'Pork loin in kilograms',
      inputs: { cut: 'porkLoin', weight: 1.5, units: 'kg' },
      outputs: { time: '1 h 6 min', minMinutes: 66.14 },
      tolerance: 0.01,
    },
    {
      title: 'Stuffed turkey on a boundary',
      inputs: { cut: 'turkeyStuffed', weight: 12 },
      outputs: { minMinutes: 210, maxMinutes: 240 },
    },
    {
      title: 'Turkey at the lower kilogram limit',
      inputs: { cut: 'turkey', weight: 3.6, units: 'kg' },
      outputs: { minMinutes: 165, maxMinutes: 180 },
    },
    {
      title: 'Chicken at the upper kilogram limit',
      inputs: { cut: 'chicken', weight: 3.2, units: 'kg' },
      outputs: { minMinutes: 120, maxMinutes: 135 },
    },
  ],
  refusals: [
    { inputs: { cut: 'turkey', weight: 28 }, message: 'chart covers' },
    { inputs: { cut: 'turkey', weight: 3.5, units: 'kg' }, message: '3.6–10.9 kg' },
  ],
});
