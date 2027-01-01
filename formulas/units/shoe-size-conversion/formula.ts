import { check, defineFormula, f, round } from 'formulast';

type Group = 'men' | 'women' | 'kids' | 'youth';
type Sys = 'us' | 'uk' | 'eu' | 'cm' | 'in';

// Offset subtracted from foot length in barleycorns (thirds of an inch).
const OFFSET: Record<Group, { us: number; uk: number; range: [number, number]; name: string }> = {
  men: { us: 22, uk: 23, range: [21, 36], name: 'men’s' },
  women: { us: 21, uk: 23, range: [19.5, 31], name: 'women’s' },
  kids: { us: 9.75, uk: 10, range: [8.5, 20.2], name: 'little kids’' },
  youth: { us: 22.75, uk: 23, range: [19.5, 26], name: 'big kids’' },
};

const toCm = (g: Group, s: Sys, v: number) =>
  s === 'cm'
    ? v
    : s === 'in'
      ? v * 2.54
      : s === 'eu'
        ? ((v - 2) * 2) / 3
        : ((v + OFFSET[g][s]) / 3) * 2.54;
const fromCm = (g: Group, s: Sys, cm: number) =>
  s === 'cm'
    ? cm
    : s === 'in'
      ? cm / 2.54
      : s === 'eu'
        ? cm * 1.5 + 2
        : (cm / 2.54) * 3 - OFFSET[g][s];
const half = (x: number) => Math.round(x * 2 + 1e-9) / 2;

const sizes = (g: Group, cm: number) => {
  // The quarter-size US–UK gap for children lands on ties; break them downward.
  let uk = half(fromCm(g, 'uk', cm) - 2e-9);
  // The UK scale rolls over from child 13.5 to adult 1.
  let ukText = String(uk);
  if (g === 'kids' && uk > 13.5) ukText = String(uk - 13);
  if (g === 'youth' && uk < 1) {
    uk += 13;
    ukText = `${uk} (child)`;
  }
  return {
    us: half(fromCm(g, 'us', cm)),
    uk: ukText,
    eu: half(fromCm(g, 'eu', cm)),
    cm: half(cm),
  };
};

export default defineFormula({
  title: 'Shoe size conversion',
  summary: 'Converts approximate shoe sizes among US, UK, European, and centimeter scales.',
  about:
    'Each system is tied to foot length, which lets one scale translate into another. US and UK sizes step by a third of an inch and European sizes by two thirds of a centimeter, with an allowance of two sizes between foot and shoe. Japanese and Mondopoint sizes state the foot length itself. US women’s sizes here run one above men’s; many athletic brands use 1.5. US children’s sizes here sit a quarter size above UK sizes, while many brands use a half or full size, so children’s charts vary more. Treat every result as a starting point and check the maker’s own chart.',
  tags: [
    'shoe size',
    'us to eu shoe size',
    'eu to us shoe size',
    'uk shoe size',
    'shoe size chart',
    'kids shoe size',
    'foot length',
    'mondopoint',
    'what is my shoe size in eu',
    'cm to shoe size',
  ],
  equation:
    'L = foot length\nUS men ≈ 3 × L (in) − 22; US women ≈ 3 × L (in) − 21\nUS little kids ≈ 3 × L (in) − 9.75; big kids ≈ 3 × L (in) − 22.75\nUK adult ≈ 3 × L (in) − 23; UK child ≈ 3 × L (in) − 10\nEU ≈ 1.5 × L (cm) + 2',
  sources: [
    {
      title: 'Shoe size: customary US, UK, and Paris point formulas (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Shoe_size',
    },
  ],
  inputs: {
    group: f.choice({
      label: 'Sizing',
      default: 'men',
      options: {
        men: 'Men’s',
        women: 'Women’s',
        kids: 'Little kids’ (US up to 13.5)',
        youth: 'Big kids’ (US 1 to 7)',
      },
    }),
    system: f.choice({
      label: 'I know my',
      default: 'us',
      options: {
        us: 'US size',
        uk: 'UK size',
        eu: 'EU size',
        cm: 'Foot length in cm (Japan)',
        in: 'Foot length in inches',
      },
    }),
    size: f.number({
      label: 'US size',
      min: 0,
      max: 60,
      step: 0.5,
      follows: {
        system: {
          uk: { label: 'UK size' },
          eu: { label: 'EU size' },
          cm: { label: 'Foot length', unit: 'cm', step: 0.1 },
          in: { label: 'Foot length', unit: 'in', step: 0.1 },
        },
      },
    }),
    ukScale: f.choice({
      label: 'UK scale',
      default: 'adult',
      when: { group: 'youth', system: 'uk' },
      options: { adult: 'Adult scale (1 and up)', child: 'Child scale (up to 13.5)' },
    }),
  },
  outputs: {
    summary: f.text({ label: 'Approximate size' }),
    us: f.number({ label: 'US' }),
    uk: f.text({ label: 'UK' }),
    eu: f.number({ label: 'EU' }),
    japan: f.number({ label: 'Japan (cm size)', unit: 'cm' }),
    mondopoint: f.number({ label: 'Mondopoint', unit: 'mm' }),
    footCm: f.number({ label: 'Foot length', unit: 'cm', decimals: 1 }),
    footIn: f.number({ label: 'Foot length in inches', unit: 'in', decimals: 2 }),
    nearby: f.table({
      label: 'Nearby sizes',
      columns: {
        us: f.number({ label: 'US' }),
        uk: f.text({ label: 'UK' }),
        eu: f.number({ label: 'EU' }),
        cm: f.number({ label: 'cm' }),
      },
    }),
  },
  compute: ({ group, system, size, ukScale }) => {
    const src: Group = group === 'youth' && system === 'uk' && ukScale === 'child' ? 'kids' : group;
    const cm = toCm(src, system, size);
    const [lo, hi] = OFFSET[group].range;
    const show = (c: number) => round(fromCm(src, system, c), 1);
    check(
      cm >= lo - 0.05 && cm <= hi + 0.05,
      `For ${OFFSET[group].name} sizing, enter a value from about ${show(lo)} to ${show(hi)}.`,
      'size',
    );
    const s = sizes(group, cm);
    const nearby = [];
    for (let i = -3; i <= 3; i++) {
      const c = toCm(group, 'us', s.us + i / 2);
      if (c >= lo - 0.05 && c <= hi + 0.05) nearby.push(sizes(group, c));
    }
    return {
      summary: `US ${s.us} · UK ${s.uk} · EU ${s.eu}`,
      us: s.us,
      uk: s.uk,
      eu: s.eu,
      japan: s.cm,
      mondopoint: Math.round(cm * 2) * 5,
      footCm: cm,
      footIn: cm / 2.54,
      nearby,
    };
  },
  examples: [
    {
      title: 'US men’s 10',
      inputs: { group: 'men', system: 'us', size: 10 },
      outputs: { uk: '9', eu: 42.5, japan: 27, footCm: 27.0933, mondopoint: 270 },
      tolerance: 0.001,
    },
    {
      title: 'US women’s 8',
      inputs: { group: 'women', system: 'us', size: 8 },
      outputs: { uk: '6', eu: 39, footCm: 24.5533 },
      tolerance: 0.001,
    },
    {
      title: 'EU 42 for men',
      inputs: { group: 'men', system: 'eu', size: 42 },
      outputs: { us: 9.5, uk: '8.5', footCm: 26.6667 },
      tolerance: 0.001,
    },
    {
      title: 'A 25.4 cm foot',
      inputs: { group: 'women', system: 'cm', size: 25.4 },
      outputs: { us: 9, uk: '7', eu: 40 },
    },
    {
      title: 'UK men’s 8',
      inputs: { group: 'men', system: 'uk', size: 8 },
      outputs: { us: 9, footIn: 10.3333 },
      tolerance: 0.001,
    },
    {
      title: 'Little kids’ US 10',
      inputs: { group: 'kids', system: 'us', size: 10 },
      outputs: { uk: '9.5', eu: 27, footCm: 16.7217 },
      tolerance: 0.001,
    },
    {
      title: 'Big kids’ US 4',
      inputs: { group: 'youth', system: 'us', size: 4 },
      outputs: { uk: '3.5', eu: 36, footCm: 22.6483 },
      tolerance: 0.001,
    },
    {
      title: 'UK child 13.5 as a big kids’ size',
      inputs: { group: 'youth', system: 'uk', ukScale: 'child', size: 13.5 },
      outputs: { us: 1, uk: '13.5 (child)' },
    },
    {
      title: 'A 6-inch child’s foot',
      inputs: { group: 'kids', system: 'in', size: 6 },
      outputs: { us: 8.5, uk: '8', eu: 25 },
    },
  ],
  refusals: [{ inputs: { group: 'men', system: 'us', size: 42 }, message: 'men’s sizing' }],
});
