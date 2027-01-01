import { defineFormula, f, formatNumber, mean } from 'formulast';
import { hzLabel } from '../_shared/signal';
import { C20, scale, sized, sizedOut, unitsInput } from '../_shared/units';

type Z = [number, number];
const mul = ([a, b]: Z, [c, d]: Z): Z => [a * c - b * d, a * d + b * c];
const add = ([a, b]: Z, [c, d]: Z): Z => [a + c, b + d];
function div([a, b]: Z, [c, d]: Z): Z {
  const m = c * c + d * d;
  return [(a * c + b * d) / m, (b * c - a * d) / m];
}
function tanh([x, y]: Z): Z {
  if (x > 20) return [1, 0];
  const m = Math.cosh(2 * x) + Math.cos(2 * y);
  return [Math.sinh(2 * x) / m, Math.sin(2 * y) / m];
}

/** Normal-incidence absorption of a Miki layer over an air gap on a rigid wall. */
function absorption(hz: number, sigma: number, depth: number, gap: number): number {
  const x = (1000 * hz) / sigma;
  const a = x ** -0.632;
  const b = x ** -0.618;
  const k0 = (2 * Math.PI * hz) / C20;
  const zc: Z = [1 + 5.5 * a, -8.43 * a];
  // γ·d = j·k·d, where k = k0 (1 + 7.81b − j 11.41b).
  const t = tanh([k0 * 11.41 * b * depth, k0 * (1 + 7.81 * b) * depth]);
  // Pressure and velocity at the back of the layer, in units of the impedance of air.
  const p: Z = [Math.cos(k0 * gap), 0];
  const v: Z = [0, Math.sin(k0 * gap)];
  const front = add(p, mul(mul(v, zc), t));
  const flow = add(div(mul(p, t), zc), v);
  const r = div([front[0] - flow[0], front[1] - flow[1]], add(front, flow));
  return Math.min(1, Math.max(0, 1 - (r[0] ** 2 + r[1] ** 2)));
}

/** Twelve points per octave from 50 Hz to about 5 kHz. */
const POINTS = Array.from({ length: 81 }, (_, i) => 50 * 2 ** (i / 12));

/** Lowest frequency from 20 Hz to 10 kHz where absorption reaches `goal`. */
function reach(goal: number, at: (hz: number) => number): number | null {
  const step = 2 ** (1 / 24);
  let prev = 20;
  if (at(prev) >= goal) return prev;
  for (let hz = prev * step; hz <= 10000; hz *= step) {
    if (at(hz) >= goal) {
      let [lo, hi] = [prev, hz];
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (at(mid) >= goal) hi = mid;
        else lo = mid;
      }
      return hi;
    }
    prev = hz;
  }
  return null;
}

const coef = (label: string) => f.number({ label, decimals: 2 });

export default defineFormula({
  title: 'Porous absorber',
  summary:
    'Predicts how much sound a fibrous panel absorbs at each frequency, with or without a gap.',
  about:
    'This models a wide layer of glass wool, rock wool, or similar fiber in front of a rigid wall, using Miki’s fit of the Delany–Bazley measurements. Results are for sound arriving straight on, as in an impedance tube. Data sheets usually report random incidence, which reads differently and can exceed 1, so the average shown is not an NRC rating. The fit covers f ÷ σ from 0.01 to 1 and is extrapolated beyond that. It ignores frames, facings, and the edges of small panels. The default 10,000 Pa·s/m² is typical of medium-density wool. Measured wools range from about 6,000 for light glass wool to 70,000 for dense board, so use a measured value when you can. The two lowest frequencies are searched from 20 Hz to 10 kHz, and absorption can dip again above them. The chart has 12 points per octave. The speed of sound is 343 m/s.',
  tags: [
    'porous absorber',
    'acoustic panel',
    'absorption coefficient',
    'bass trap',
    'flow resistivity',
    'mineral wool',
    'air gap',
    'acoustic treatment',
    'how thick should panels be',
  ],
  equation:
    'X = 1000·f ÷ σ\nZc = ρc·(1 + 5.50·X^−0.632 − j·8.43·X^−0.632)\nk = (ω ÷ c)·(1 + 7.81·X^−0.618 − j·11.41·X^−0.618)\nZ gap = −j·ρc·cot(k₀·g)\nZs = Zc·(Z gap + j·Zc·tan(k·d)) ÷ (Zc + j·Z gap·tan(k·d))\nα = 1 − |(Zs − ρc) ÷ (Zs + ρc)|²',
  sources: [
    {
      title:
        'Y. Miki, Acoustical properties of porous materials: Modifications of Delany-Bazley models (1990)',
      url: 'https://www.jstage.jst.go.jp/article/ast1980/11/1/11_1_19/_article',
    },
    {
      title: 'APMR (Matelys), Delany-Bazley-Miki model',
      url: 'https://apmr.matelys.com/PropagationModels/MotionlessSkeleton/DelanyBazleyMikiModel.html',
    },
    {
      title: 'T. Komatsu, Improvement of the Delany-Bazley and Miki models, Table 3 (2008)',
      url: 'https://www.jstage.jst.go.jp/article/ast/29/2/29_2_121/_pdf',
    },
  ],
  inputs: {
    units: unitsInput('mm', 'in'),
    thickness: sized('Panel thickness', 'small', [5, 1000], [0.25, 40]),
    gap: sized('Air gap behind the panel', 'small', [0, 1000, 0], [0, 40, 0]),
    resistivity: f.number({
      label: 'Airflow resistivity',
      unit: 'Pa·s/m²',
      min: 1000,
      max: 100000,
      default: 10000,
      help: 'Also written rayl/m. Light wool is about 6,000, medium 10,000 to 20,000, dense board 40,000 or more.',
    }),
  },
  outputs: {
    half: f.optional(f.number({ label: 'Absorbs half from', unit: 'Hz', decimals: 0 })),
    most: f.optional(f.number({ label: 'Absorbs 80% from', unit: 'Hz', decimals: 0 })),
    average: coef('Average of 250 Hz to 2 kHz octaves'),
    limit: f.optional(f.text({ label: 'Up to 10 kHz' })),
    a125: coef('At 125 Hz'),
    a250: coef('At 250 Hz'),
    a500: coef('At 500 Hz'),
    a1000: coef('At 1 kHz'),
    depth: sizedOut('Total depth', 'small', 1),
    quarter: f.number({
      label: 'Quarter-wave frequency of total depth',
      unit: 'Hz',
      decimals: 0,
    }),
    range: f.text({ label: 'Range the model was fitted to' }),
    curve: f.table({
      label: 'Absorption by frequency',
      columns: {
        band: f.text({ label: 'Frequency (Hz)' }),
        alpha: coef('Absorption'),
        flat: f.optional(coef('Without the gap')),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'band',
    y: ['alpha', 'flat'],
    title: 'Absorption coefficient at normal incidence',
  },
  compute: ({ units, thickness, gap, resistivity }) => {
    const s = scale(units);
    const d = s.si('small', thickness);
    const g = s.si('small', gap);
    const at = (hz: number) => absorption(hz, resistivity, d, g);
    const half = reach(0.5, at);
    const most = reach(0.8, at);
    return {
      half,
      most,
      limit:
        half === null
          ? 'Absorption stays below 0.5'
          : most === null
            ? 'Absorption stays below 0.8'
            : null,
      average: mean([250, 500, 1000, 2000].map(at)),
      a125: at(125),
      a250: at(250),
      a500: at(500),
      a1000: at(1000),
      depth: thickness + gap,
      quarter: C20 / (4 * (d + g)),
      range: `${formatNumber(resistivity * 0.01, { decimals: 0 })} to ${formatNumber(resistivity, { decimals: 0 })} Hz`,
      curve: POINTS.map((hz) => ({
        band: hzLabel(hz),
        alpha: at(hz),
        flat: g > 0 ? absorption(hz, resistivity, d, 0) : null,
      })),
    };
  },
  examples: [
    {
      title: '100 mm broadband panel off the wall',
      inputs: {
        thickness: 100,
        gap: 50,
      },
      outputs: {
        half: 136.7485822,
        most: 238.5136337,
        average: 0.9067087503,
        a125: 0.449933877,
        a250: 0.8199314841,
        a500: 0.936870177,
        a1000: 0.91151432,
        depth: 150,
        quarter: 571.6666667,
        curve: [
          {
            alpha: 0.1120035934,
            flat: 0.05635195408,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.585557756,
            flat: 0.3662391267,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.9365054043,
            flat: 0.9386557577,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.9806909753,
            flat: 0.9486363016,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.9907664832,
            flat: 0.9919760097,
          },
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: '50 mm panel on the wall',
      inputs: {
        thickness: 50,
        resistivity: 20000,
      },
      outputs: {
        half: 407.33204,
        most: 691.483956,
        average: 0.6912467478,
        a125: 0.08376154662,
        a250: 0.2607006485,
        a500: 0.6202175637,
        a1000: 0.9368240136,
        depth: 50,
        quarter: 1715.0,
        curve: [
          {
            alpha: 0.01531941496,
            flat: null,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.1262537097,
            flat: null,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.6248846185,
            flat: null,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.9687213134,
            flat: null,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            alpha: 0.9814243783,
            flat: null,
          },
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: '50 mm panel far off the wall',
      inputs: {
        thickness: 50,
        gap: 100,
        resistivity: 20000,
      },
      outputs: {
        half: 139.8962997,
        most: 267.7284758,
        average: 0.8384458224,
        a125: 0.4428016048,
        a250: 0.7755722735,
        a500: 0.8944068367,
        a1000: 0.768238418,
        depth: 150,
        quarter: 571.6666667,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Deep bass trap in light wool',
      inputs: {
        thickness: 300,
        resistivity: 5000,
      },
      outputs: {
        half: 61.08121165,
        most: 113.2833074,
        average: 0.9534413197,
        a125: 0.8335424566,
        a250: 0.9166964943,
        a500: 0.9365331737,
        a1000: 0.9724199666,
        depth: 300,
        quarter: 285.8333333,
      },
      tolerance: 0.0001,
    },
    {
      title: '2 inch board in US units',
      inputs: {
        units: 'us',
        thickness: 2,
        gap: 2,
        resistivity: 16000,
      },
      outputs: {
        half: 213.8234142,
        most: 363.4136393,
        average: 0.8411021236,
        a125: 0.2378926573,
        a250: 0.5926042601,
        a500: 0.9163594055,
        a1000: 0.9143782984,
        depth: 4,
        quarter: 843.996063,
      },
      tolerance: 0.0001,
    },
  ],
});
