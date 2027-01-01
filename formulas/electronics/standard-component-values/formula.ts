import { defineFormula, f } from 'formulast';
import { bracket, E_SERIES, type ESeries, MANTISSAS, seriesValue } from '../_shared/circuits';

const PARTS = {
  ohm: { label: 'Resistor (Ω)', unit: 'Ω' },
  kohm: { label: 'Resistor (kΩ)', unit: 'kΩ' },
  mohm: { label: 'Resistor (MΩ)', unit: 'MΩ' },
  pf: { label: 'Capacitor (pF)', unit: 'pF' },
  nf: { label: 'Capacitor (nF)', unit: 'nF' },
  uf: { label: 'Capacitor (µF)', unit: 'µF' },
  uh: { label: 'Inductor (µH)', unit: 'µH' },
  mh: { label: 'Inductor (mH)', unit: 'mH' },
};
type Part = keyof typeof PARTS;
const KEYS = Object.keys(PARTS) as Part[];
const units = { part: Object.fromEntries(KEYS.map((k) => [k, { unit: PARTS[k].unit }])) };
const isCap = (p: Part) => p === 'pf' || p === 'nf' || p === 'uf';

interface Pair {
  a: number;
  b: number;
  total: number;
  parallel: boolean;
  err: number;
}

export default defineFormula({
  title: 'Standard component values',
  summary:
    'Finds the nearest standard E-series value for a resistor, capacitor, or inductor, and the closest pair.',
  about:
    'Resistors, capacitors, and inductors are sold in the preferred values of IEC 60063, spaced evenly on a logarithmic scale. The number in a series name is how many values it has per decade, and the tolerance beside it is the one traditionally paired with that series. When no single part is close enough, two in series or parallel can get nearer. The search limits how unequal the pair may be and prefers the more balanced pair when errors tie. A pair is only as accurate as its parts, so an error far below their tolerance means little. Capacitors and inductors are mostly stocked in E6, E12, and E24.',
  tags: [
    'e series',
    'e24',
    'e96',
    'e12',
    'preferred values',
    'standard resistor values',
    'iec 60063',
    'resistor combination',
    'what is the nearest resistor',
  ],
  equation:
    'error = (value − target) ÷ target\nresistors and inductors: series a + b; parallel ab ÷ (a + b)\ncapacitors: parallel a + b; series ab ÷ (a + b)',
  sources: [{ title: 'IEC 60063:2015, Preferred number series for resistors and capacitors' }],
  inputs: {
    part: f.choice({
      label: 'Component and unit',
      default: 'kohm',
      options: Object.fromEntries(KEYS.map((k) => [k, PARTS[k].label])) as Record<Part, string>,
    }),
    target: f.number({ label: 'Target value', unit: 'kΩ', min: 0.001, max: 1e9, follows: units }),
    series: f.choice({ label: 'Series', default: 'e24', options: E_SERIES }),
    pick: f.choice({
      label: 'Single part',
      default: 'nearest',
      options: { nearest: 'Nearest', up: 'Round up', down: 'Round down' },
    }),
    wiring: f.choice({
      label: 'Pairs to consider',
      default: 'both',
      options: { both: 'Series or parallel', series: 'Series only', parallel: 'Parallel only' },
    }),
    ratio: f.number({
      label: 'Largest ratio within a pair',
      unit: '×',
      min: 1,
      max: 100,
      default: 10,
      advanced: true,
      help: 'Keeps the two parts within this factor of each other.',
    }),
  },
  outputs: {
    single: f.number({ label: 'Standard value', unit: 'kΩ', follows: units }),
    error: f.percent({ label: 'Error of the single part', decimals: 2 }),
    below: f.number({ label: 'Next value down', unit: 'kΩ', follows: units }),
    above: f.number({ label: 'Next value up', unit: 'kΩ', follows: units }),
    first: f.number({ label: 'Best pair, first part', unit: 'kΩ', follows: units }),
    second: f.number({ label: 'Best pair, second part', unit: 'kΩ', follows: units }),
    how: f.text({ label: 'Connect the pair' }),
    combined: f.number({ label: 'Combined value', unit: 'kΩ', follows: units }),
    pairError: f.percent({ label: 'Error of the pair', decimals: 3 }),
    pairs: f.table({
      label: 'Closest pairs',
      columns: {
        one: f.number({ label: 'First', unit: 'kΩ', follows: units }),
        two: f.number({ label: 'Second', unit: 'kΩ', follows: units }),
        joined: f.text({ label: 'Wiring' }),
        total: f.number({ label: 'Combined', unit: 'kΩ', follows: units }),
        off: f.percent({ label: 'Error', decimals: 3 }),
      },
    }),
    others: f.table({
      label: 'Every series',
      columns: {
        name: f.text({ label: 'Series' }),
        value: f.number({ label: 'Value', unit: 'kΩ', follows: units }),
        off: f.percent({ label: 'Error', decimals: 2 }),
      },
    }),
  },
  compute: ({ part, target, series, pick, wiring, ratio }) => {
    const off = (v: number) => (100 * (v - target)) / target;
    const choose = (s: ESeries) => {
      const [i, j] = bracket(s, target);
      const lo = seriesValue(s, i);
      const hi = seriesValue(s, j);
      if (pick === 'up') return hi;
      if (pick === 'down') return lo;
      return target - lo <= hi - target ? lo : hi;
    };
    const [i, j] = bracket(series, target);

    const n = MANTISSAS[series].length;
    // Coarse series get a wider look so the list of alternatives fills up.
    const pad = n <= 24 ? 3 : 1;
    const reach = Math.ceil(n * Math.log10(ratio + 1)) + 1;
    const base = i - reach - pad - 1;
    const vals: number[] = [];
    for (let k = base; k <= i + reach + pad + 2; k++) vals.push(seriesValue(series, k));
    const limit = ratio * (1 + 1e-9);

    const found: Pair[] = [];
    for (const parallel of [false, true]) {
      if (wiring === (parallel ? 'series' : 'parallel')) continue;
      const adds = parallel === isCap(part);
      // Walk the larger part over every value that could bracket the target.
      const from = bracket(series, adds ? target / 2 : target * 2)[0] - base - pad + 1;
      const to =
        bracket(series, adds ? (target * ratio) / (ratio + 1) : target * (ratio + 1))[1] -
        base +
        pad -
        1;
      let low = 0;
      for (let k = from; k <= to; k++) {
        const b = vals[k];
        while (b / vals[low] > limit) low++;
        // The ideal smaller partner, which may lie outside the allowed range.
        const want = adds ? target - b : b > target ? (b * target) / (b - target) : b;
        let lo = low;
        let hi = k;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (vals[mid] <= want) lo = mid;
          else hi = mid - 1;
        }
        // The total only grows with the partner, so its two neighbors hold the best.
        const start = Math.max(low, Math.min(lo, k - 1) - pad + 1);
        const end = Math.min(k, Math.max(lo, low + 1) + pad);
        for (let q = start; q <= end; q++) {
          const a = vals[q];
          const total = adds ? a + b : (a * b) / (a + b);
          found.push({
            a,
            b,
            total: Number(total.toPrecision(12)),
            parallel,
            err: Math.round((Math.abs(total - target) / target) * 1e10),
          });
        }
      }
    }
    found.sort((p, q) => p.err - q.err || p.b / p.a - q.b / q.a);
    const best = found[0];
    const single = choose(series);
    return {
      single,
      error: off(single),
      below: seriesValue(series, i === j ? i - 1 : i),
      above: seriesValue(series, i === j ? j + 1 : j),
      first: best.a,
      second: best.b,
      how: best.parallel ? 'In parallel' : 'In series',
      combined: best.total,
      pairError: off(best.total),
      pairs: found.slice(0, 8).map((p) => ({
        one: p.a,
        two: p.b,
        joined: p.parallel ? 'Parallel' : 'Series',
        total: p.total,
        off: off(p.total),
      })),
      others: (Object.keys(E_SERIES) as ESeries[]).map((s) => {
        const value = choose(s);
        return { name: E_SERIES[s], value, off: off(value) };
      }),
    };
  },
  examples: [
    {
      title: '5 kΩ from E24 resistors',
      inputs: { target: 5 },
      outputs: {
        single: 5.1,
        error: 2,
        below: 4.7,
        above: 5.1,
        first: 10,
        second: 10,
        how: 'In parallel',
        combined: 5,
      },
    },
    {
      title: '250 Ω with an E12 pair in parallel',
      inputs: { part: 'ohm', target: 250, series: 'e12', wiring: 'parallel' },
      outputs: { single: 270, first: 330, second: 1000, combined: 248.120301 },
    },
    {
      title: '12 nF from E12 capacitors',
      inputs: { part: 'nf', target: 12, series: 'e12', wiring: 'parallel' },
      outputs: { single: 12, below: 10, above: 15, first: 3.9, second: 8.2, combined: 12.1 },
    },
    {
      title: 'Round 713 mH up in E96',
      inputs: { part: 'mh', target: 713, series: 'e96', pick: 'up' },
      outputs: { single: 715 },
    },
    {
      title: 'E192 oddity at 920 µH',
      inputs: { part: 'uh', target: 925, series: 'e192', pick: 'down' },
      outputs: { single: 920, above: 931 },
    },
    {
      title: '96 kΩ from two equal E6 parts',
      inputs: { target: 96, series: 'e6' },
      outputs: { single: 100, first: 47, second: 47, how: 'In series', combined: 94 },
    },
    {
      title: '50 pF in E12',
      inputs: { part: 'pf', target: 50, series: 'e12' },
      outputs: { single: 47 },
    },
    {
      title: '20.5 µF from two E3 capacitors',
      inputs: { part: 'uf', target: 20.5, series: 'e3', wiring: 'parallel' },
      outputs: { single: 22, first: 10, second: 10, combined: 20 },
    },
    {
      title: '1.6 MΩ in E48',
      inputs: { part: 'mohm', target: 1.6, series: 'e48' },
      outputs: { single: 1.62 },
    },
  ],
});
