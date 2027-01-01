import { defineFormula, f } from 'formulast';
import {
  E_SERIES_SOURCE,
  hzLabel,
  impedanceInput,
  logSpaced,
  nearestStandard,
  voltDb,
} from '../_shared/signal';

type Alignment = {
  /** Normalized ladder values from the amplifier side, for 1 Ω and 1 rad/s. */
  g: number[];
  /** Denominator of the low-pass response, lowest power first. */
  d: number[];
  flip: boolean;
  sum: string;
};

const R2 = Math.SQRT2;
const FLAT = 'Flat';
const PEAK = '3 dB peak at the crossover';
const EITHER = 'Flat with either polarity';

const ALIGNMENTS: Record<string, Alignment> = {
  first: { g: [1], d: [1, 1], flip: false, sum: EITHER },
  lr2: { g: [2, 0.5], d: [1, 2, 1], flip: true, sum: FLAT },
  bw2: { g: [R2, 1 / R2], d: [1, R2, 1], flip: true, sum: PEAK },
  bw3: { g: [1.5, 4 / 3, 0.5], d: [1, 2, 2, 1], flip: false, sum: EITHER },
  lr4: {
    g: [1.885618083164, 1.59099025767, 0.942809041582, 0.353553390593],
    d: [1, 2 * R2, 4, 2 * R2, 1],
    flip: false,
    sum: FLAT,
  },
  bw4: {
    g: [1.53073372946, 1.577161014949, 1.082392200292, 0.382683432365],
    d: [1, 2.613125929753, 2 + R2, 2.613125929753, 1],
    flip: false,
    sum: PEAK,
  },
};

/** 1 ÷ D(jw) as [re, im]. */
function inverse(d: number[], w: number): [number, number] {
  let re = 0;
  let im = 0;
  let p = 1;
  for (let k = 0; k < d.length; k++) {
    const t = d[k] * p;
    if (k % 4 === 0) re += t;
    else if (k % 4 === 1) im += t;
    else if (k % 4 === 2) re -= t;
    else im -= t;
    p *= w;
  }
  const m = re * re + im * im;
  return [re / m, -im / m];
}

/** Multiplies by j^n. */
function turn([re, im]: [number, number], n: number, by: number): [number, number] {
  const [a, b] = [
    [re, im],
    [-im, re],
    [-re, -im],
    [im, -re],
  ][n % 4];
  return [a * by, b * by];
}

const db = ([re, im]: [number, number]) => voltDb(Math.max(1e-6, Math.hypot(re, im)));

export default defineFormula({
  title: 'Passive crossover',
  summary: 'Finds inductor and capacitor values for a first- to fourth-order two-way crossover.',
  about:
    'These are textbook values for a parallel two-way network fed by a low-impedance amplifier. Each driver is treated as a pure resistance, so enter its impedance near the crossover frequency or flatten it with compensation. Real drivers add their own roll-off and phase shift, and inductors add resistance, so treat the result as a starting point and measure. Parts are listed from the amplifier toward the driver. A series part goes in the positive lead and a shunt part goes across the line after it. Butterworth filters are 3 dB down at the crossover and Linkwitz–Riley filters 6 dB down. The chart shows the ideal electrical response with the tweeter polarity given. In the parts table, inductors (L) are in mH and capacitors (C) in µF, with the nearest standard E12 capacitor.',
  tags: [
    'crossover',
    'passive crossover',
    'linkwitz-riley',
    'butterworth',
    'speaker',
    'tweeter capacitor',
    'woofer inductor',
    'two-way speaker',
    'what capacitor for a tweeter',
  ],
  equation:
    'low pass: L = g·Z ÷ (2πf), C = g ÷ (2πf·Z)\nhigh pass: C = 1 ÷ (g·2πf·Z), L = Z ÷ (g·2πf)\ng values: 1st 1; LR2 2, 0.5; BW2 1.414, 0.707; BW3 1.5, 1.333, 0.5\nLR4 1.886, 1.591, 0.943, 0.354; BW4 1.531, 1.577, 1.082, 0.383',
  sources: [
    {
      title: 'DIY Audio & Video, 2-way crossover design formulas',
      url: 'https://www.diyaudioandvideo.com/Calculator/SpeakerCrossover/Help/',
    },
    {
      title: 'Rane, Linkwitz-Riley Crossovers: A Primer (RaneNote 160)',
      url: 'https://www.ranecommercial.com/legacy/note160.html',
    },
    {
      title: 'Elliott Sound Products, Design of Passive Crossovers',
      url: 'https://sound-au.com/lr-passive.htm',
    },
    E_SERIES_SOURCE,
  ],
  inputs: {
    frequency: f.number({ label: 'Crossover frequency', unit: 'Hz', min: 20, max: 20000 }),
    type: f.choice({
      label: 'Filter type',
      options: {
        first: '1st order, 6 dB/octave',
        lr2: '2nd order Linkwitz–Riley, 12 dB/octave',
        bw2: '2nd order Butterworth, 12 dB/octave',
        bw3: '3rd order Butterworth, 18 dB/octave',
        lr4: '4th order Linkwitz–Riley, 24 dB/octave',
        bw4: '4th order Butterworth, 24 dB/octave',
      },
      default: 'lr2',
    }),
    woofer: impedanceInput('Woofer impedance', 'Impedance near the crossover frequency.'),
    tweeter: impedanceInput('Tweeter impedance', 'Include any L-pad between filter and driver.'),
  },
  outputs: {
    coil: f.number({ label: 'First woofer inductor', unit: 'mH' }),
    cap: f.number({ label: 'First tweeter capacitor', unit: 'µF' }),
    polarity: f.text({ label: 'Tweeter polarity' }),
    summed: f.text({ label: 'Ideal summed response' }),
    level: f.number({ label: 'Each filter at the crossover', unit: 'dB', decimals: 1 }),
    parts: f.table({
      label: 'Parts in mH (L) and µF (C)',
      columns: {
        part: f.text({ label: 'Part' }),
        value: f.number({ label: 'Value' }),
        std: f.optional(f.number({ label: 'E12' })),
      },
    }),
    response: f.table({
      label: 'Response',
      columns: {
        at: f.text({ label: 'Frequency (Hz)' }),
        low: f.number({ label: 'Woofer', unit: 'dB', decimals: 1 }),
        high: f.number({ label: 'Tweeter', unit: 'dB', decimals: 1 }),
        total: f.number({ label: 'Sum', unit: 'dB', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'response',
    x: 'at',
    y: ['low', 'high', 'total'],
    title: 'Ideal response',
    scale: 'fit',
  },
  compute: ({ frequency, type, woofer, tweeter }) => {
    const { g, d, flip, sum } = ALIGNMENTS[type];
    const w = 2 * Math.PI * frequency;
    const n = g.length;
    const side = (name: string, high: boolean) => {
      let l = 0;
      let c = 0;
      return g.map((v, i) => {
        const series = i % 2 === 0;
        const isCoil = series !== high;
        const mh = isCoil ? ((high ? tweeter / v : v * woofer) / w) * 1000 : null;
        const uf = isCoil ? null : ((high ? 1 / (v * tweeter) : v / woofer) / w) * 1e6;
        return {
          part: `${name} ${isCoil ? `L${++l}` : `C${++c}`} ${series ? 'series' : 'shunt'} (${isCoil ? 'mH' : 'µF'})`,
          value: (mh ?? uf)!,
          std: uf === null ? null : nearestStandard(uf, 'e12'),
        };
      });
    };
    const low = side('Woofer', false);
    const high = side('Tweeter', true);
    // Two octaves each way keeps a fourth-order slope on a readable scale.
    const response = logSpaced(frequency / 4, frequency * 4, 25).map((hz) => {
      const x = hz / frequency;
      const lo = inverse(d, x);
      const hi = turn(lo, n, x ** n * (flip ? -1 : 1));
      return {
        at: hzLabel(hz),
        low: db(lo),
        high: db(hi),
        total: db([lo[0] + hi[0], lo[1] + hi[1]]),
      };
    });
    return {
      coil: low[0].value,
      cap: high[0].value,
      polarity: flip ? 'Reversed' : 'Normal',
      summed: sum,
      level: db(inverse(d, 1)),
      parts: [...low, ...high],
      response,
    };
  },
  examples: [
    {
      title: 'Two-way bookshelf speaker',
      inputs: {
        frequency: 2500,
      },
      outputs: {
        coil: 1.018591636,
        cap: 3.978873577,
        polarity: 'Reversed',
        level: -6.020599913,
        parts: [
          {
            value: 1.018591636,
          },
          {
            value: 3.978873577,
          },
          {
            value: 3.978873577,
          },
          {
            value: 1.018591636,
          },
        ],
        response: [
          {
            low: -0.5265787744,
            high: -24.60897843,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -3.521825181,
            high: -9.542425094,
            total: -9.643274666e-16,
          },
          {},
          {},
          {
            low: -6.020599913,
            high: -6.020599913,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -17.32527904,
            high: -1.270345938,
            total: 1.928654933e-15,
          },
          {},
          {},
          {},
          {},
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'First-order at 3 kHz',
      inputs: {
        frequency: 3000,
        type: 'first',
        woofer: 6,
        tweeter: 6,
      },
      outputs: {
        coil: 0.3183098862,
        cap: 8.841941283,
        polarity: 'Normal',
        level: -3.010299957,
        parts: [
          {
            value: 0.3183098862,
          },
          {
            value: 8.841941283,
          },
        ],
        response: [
          {
            low: -0.2632893872,
            high: -12.30448921,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -1.760912591,
            high: -4.771212547,
            total: -9.643274666e-16,
          },
          {},
          {},
          {
            low: -3.010299957,
            high: -3.010299957,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -8.66263952,
            high: -0.6351729691,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Third-order Butterworth',
      inputs: {
        frequency: 2000,
        type: 'bw3',
        woofer: 8,
        tweeter: 6,
      },
      outputs: {
        coil: 0.9549296586,
        cap: 8.841941283,
        polarity: 'Normal',
        level: -3.010299957,
        parts: [
          {
            value: 0.9549296586,
          },
          {
            value: 13.26291192,
          },
          {
            value: 0.3183098862,
          },
          {
            value: 8.841941283,
          },
          {
            value: 0.358098622,
          },
          {
            value: 26.52582385,
          },
        ],
        response: [
          {
            low: -0.001060159854,
            high: -36.12465964,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -0.5115252245,
            high: -9.542425094,
            total: -9.643274666e-16,
          },
          {},
          {},
          {
            low: -3.010299957,
            high: -3.010299957,
            total: -1.928654933e-15,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -24.09933123,
            high: -0.01693158019,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Fourth-order Linkwitz–Riley',
      inputs: {
        frequency: 1800,
        type: 'lr4',
        woofer: 6,
        tweeter: 5,
      },
      outputs: {
        coil: 1.000351462,
        cap: 9.37829496,
        polarity: 'Normal',
        level: -6.020599913,
        parts: [
          {
            value: 1.000351462,
          },
          {
            value: 23.4457374,
          },
          {
            value: 0.5001757312,
          },
          {
            value: 5.210163867,
          },
          {
            value: 9.37829496,
          },
          {
            value: 0.2778754062,
          },
          {
            value: 18.75658992,
          },
          {
            value: 1.250439328,
          },
        ],
        response: [
          {
            low: -0.03386316039,
            high: -48.19866247,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -1.93820026,
            high: -13.97940009,
            total: 0.0,
          },
          {},
          {},
          {
            low: -6.020599913,
            high: -6.020599913,
            total: 0.0,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -32.32267516,
            high: -0.2128089605,
            total: -9.643274666e-16,
          },
          {},
          {},
          {},
          {},
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Midbass at 400 Hz, fourth-order Butterworth',
      inputs: {
        frequency: 400,
        type: 'bw4',
        woofer: 4,
        tweeter: 4,
      },
      outputs: {
        coil: 2.436238396,
        cap: 64.98311073,
        polarity: 'Normal',
        level: -3.010299957,
        parts: [
          {
            value: 2.436238396,
          },
          {
            value: 156.8831072,
          },
          {
            value: 1.72268069,
          },
          {
            value: 38.06622494,
          },
          {
            value: 64.98311073,
          },
          {
            value: 1.009122985,
          },
          {
            value: 91.89999651,
          },
          {
            value: 4.158919086,
          },
        ],
        response: [
          {
            low: -6.626757332e-5,
            high: -48.16486557,
            total: 0.03379689282,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -0.2632893872,
            high: -12.30448921,
            total: 1.674910873,
          },
          {},
          {},
          {
            low: -3.010299957,
            high: -3.010299957,
            total: 3.010299957,
          },
          {},
          {},
          {},
          {},
          {},
          {},
          {},
          {
            low: -32.11253714,
            high: -0.00267094003,
            total: 0.2101380205,
          },
          {},
          {},
          {},
          {},
        ],
      },
      tolerance: 1e-6,
    },
  ],
});
