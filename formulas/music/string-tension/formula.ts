import { check, defineFormula, f, sum } from 'formulast';
import { readPitch } from '../_shared/theory';
import weights from './weights.json';

const LBF = 4.4482216152605;
/** kg/m per lb/in. */
const LBIN = 0.45359237 / 0.0254;
// Effective lb/in per square inch of diameter, fitted to D'Addario's plain strings.
const SOLID = { plain: 0.2215, nylon: 0.02826 };

type Kind = 'plain' | 'nickel' | 'bronze' | 'bass' | 'nylon';
const KINDS: Record<Kind, string> = {
  plain: 'Plain steel',
  nickel: 'Nickel wound',
  bronze: 'Phosphor bronze wound',
  bass: 'Nickel wound bass',
  nylon: 'Plain nylon',
};

/** Unit weight in lb/in for a gauge in thousandths of an inch. */
function unitWeight(kind: Kind, g: number) {
  if (kind === 'plain' || kind === 'nylon') return SOLID[kind] * (g / 1000) ** 2;
  const t = weights[kind];
  const lo = t[0][0];
  const hi = t[t.length - 1][0];
  check(
    g >= lo - 1e-6 && g <= hi + 1e-6,
    `${KINDS[kind]} gauges run from ${lo} to ${hi} thousandths. For others, enter the unit weight.`,
    'strings',
  );
  let i = 0;
  while (i < t.length - 2 && t[i + 1][0] < g) i++;
  const [g0, w0] = t[i];
  const [g1, w1] = t[i + 1];
  // Mass grows roughly with area, so interpolate on the square of the gauge.
  return w0 + ((w1 - w0) * (g * g - g0 * g0)) / (g1 * g1 - g0 * g0);
}

export default defineFormula({
  title: 'String tension',
  summary: 'Works out the tension of each string in a set from its gauge, scale length, and pitch.',
  about:
    'Tension rises with the mass of the string and with the square of both scale length and frequency. Use this to compare string sets, plan a drop tuning, or balance a custom set. Plain strings are computed from their diameter. Wound strings use the unit weights D’Addario published for its nickel, phosphor bronze, and bass strings, interpolated between listed gauges; other brands and constructions can differ by several percent. For an exact figure, enter the maker’s unit weight. Electric guitar strings typically sit around 10 to 25 lb each and bass strings around 30 to 50 lb. The formula doesn’t predict when a string will break.',
  tags: [
    'guitar string tension',
    'string gauge',
    'what gauge strings for drop d',
    'bass strings',
    'unit weight',
    'scale length',
    'custom string set',
    'luthier',
    'mersenne',
  ],
  equation: 'T = μ × (2 × L × f)²\nT in newtons, μ in kg/m, L in meters, f in hertz',
  sources: [
    {
      title: 'D’Addario, What Is Guitar String Tension?',
      url: 'https://www.daddario.com/blogs/guitar/all-about-string-tension',
    },
    { title: 'D’Addario, Catalog Supplement: String Tension Specifications (unit weight charts)' },
  ],
  inputs: {
    units: f.choice({
      label: 'Units',
      options: { us: 'Inches and pounds', metric: 'Millimeters and kilograms' },
      default: 'us',
    }),
    scale: f.number({
      label: 'Scale length',
      unit: 'in',
      min: 5,
      max: 80,
      default: 25.5,
      follows: { units: { metric: { unit: 'mm', min: 120, max: 2000, default: 648 } } },
    }),
    strings: f.table({
      label: 'Strings',
      min: 1,
      max: 24,
      columns: {
        pitch: f.text({ label: 'Pitch', maxLength: 10, help: 'Such as E2 or 82.4.' }),
        gauge: f.number({
          label: 'Gauge (0.001 in)',
          min: 5,
          max: 200,
          help: 'Thousandths of an inch: 10 for a .010 string.',
        }),
        kind: f.choice({ label: 'Type', options: KINDS, default: 'plain' }),
        weight: f.optional(
          f.number({
            label: 'Unit weight (lb/in)',
            min: 0.000001,
            max: 0.02,
            help: 'Optional. Overrides the gauge and type.',
          }),
        ),
      },
    }),
    reference: f.number({
      label: 'Reference pitch for A4',
      unit: 'Hz',
      min: 380,
      max: 500,
      default: 440,
      advanced: true,
    }),
  },
  outputs: {
    total: f.number({
      label: 'Total tension',
      unit: 'lb',
      decimals: 1,
      follows: { units: { metric: { unit: 'kgf' } } },
    }),
    newtons: f.number({ label: 'Total in newtons', unit: 'N', decimals: 0 }),
    average: f.number({
      label: 'Average per string',
      unit: 'lb',
      decimals: 1,
      follows: { units: { metric: { unit: 'kgf' } } },
    }),
    table: f.table({
      label: 'Each string',
      columns: {
        note: f.text({ label: 'Pitch' }),
        size: f.number({ label: 'Gauge (0.001 in)' }),
        tension: f.number({
          label: 'Tension',
          unit: 'lb',
          decimals: 1,
          follows: { units: { metric: { unit: 'kgf', decimals: 2 } } },
        }),
        hz: f.number({ label: 'Frequency', unit: 'Hz', decimals: 1 }),
      },
    }),
  },
  compute: ({ units, scale, strings, reference }) => {
    const L = units === 'us' ? scale * 0.0254 : scale / 1000;
    const k = units === 'us' ? LBF : 9.80665;
    const rows = strings.map((s) => {
      const p = readPitch(s.pitch, reference, 'strings');
      const mu = (s.weight ?? unitWeight(s.kind, s.gauge)) * LBIN;
      return { note: p.label, size: s.gauge, n: mu * (2 * L * p.hz) ** 2, hz: p.hz };
    });
    const N = sum(rows.map((r) => r.n));
    return {
      total: N / k,
      newtons: N,
      average: N / k / rows.length,
      table: rows.map((r) => ({ note: r.note, size: r.size, tension: r.n / k, hz: r.hz })),
    };
  },
  examples: [
    {
      title: 'Electric 10–46 set',
      inputs: {
        scale: 25.5,
        strings: [
          { pitch: 'E4', gauge: 10 },
          { pitch: 'B3', gauge: 13 },
          { pitch: 'G3', gauge: 17 },
          { pitch: 'D3', gauge: 26, kind: 'nickel' },
          { pitch: 'A2', gauge: 36, kind: 'nickel' },
          { pitch: 'E2', gauge: 46, kind: 'nickel' },
        ],
      },
      outputs: {
        total: 103.6,
        table: [
          { tension: 16.2 },
          { tension: 15.4 },
          { tension: 16.6 },
          { tension: 18.4 },
          { tension: 19.5 },
          { tension: 17.5 },
        ],
      },
      tolerance: 0.2,
    },
    {
      title: 'Bass low E',
      inputs: { scale: 34, strings: [{ pitch: 'E1', gauge: 105, kind: 'bass' }] },
      outputs: { total: 40.3 },
      tolerance: 0.1,
    },
    {
      title: 'Acoustic bronze D string',
      inputs: { scale: 25.5, strings: [{ pitch: 'D3', gauge: 32, kind: 'bronze' }] },
      outputs: { total: 30.5 },
      tolerance: 0.1,
    },
    {
      title: 'Known unit weight in metric',
      inputs: {
        units: 'metric',
        scale: 650,
        strings: [{ pitch: '110', gauge: 40, weight: 0.0003 }],
      },
      outputs: { newtons: 109.56, total: 11.172 },
      tolerance: 0.01,
    },
  ],
  refusals: [
    { inputs: { strings: [{ pitch: 'E2', gauge: 100, kind: 'nickel' }] }, message: 'gauges run' },
  ],
});
