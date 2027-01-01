import { check, defineFormula, f, formatNumber } from 'formulast';
import {
  airTemperature,
  SPEED_SOURCE,
  scale,
  sized,
  speedOfSound,
  unitsInput,
} from '../_shared/units';

const MOST = 400;
const STEPS = [5, 10, 20, 25, 50];

type Mode = { hz: number; n: [number, number, number]; kind: number };
const NAMES = ['Axial', 'Tangential', 'Oblique'];

export default defineFormula({
  title: 'Room modes',
  summary: 'Finds the axial, tangential, and oblique resonances of a rectangular room.',
  about:
    'Low notes build up between the surfaces of a room. Axial modes bounce between two opposite surfaces and are usually the strongest. Tangential modes involve four surfaces and oblique modes all six, and each step is weaker. The chart counts modes in equal bands of frequency, so tall bars show clusters and empty bands show gaps. The math assumes an empty box with rigid, parallel walls and dry air at 20 °C unless you change the temperature. Flexible walls, openings, and furniture shift the real frequencies. The Schroeder frequency, 2000·√(RT60 ÷ V) with V in m³, marks roughly where separate modes merge into a diffuse field. Mode indices are in the order length, width, height, and the gap column is the distance above the previous mode.',
  tags: [
    'room modes',
    'standing waves',
    'room resonance',
    'axial modes',
    'tangential modes',
    'schroeder frequency',
    'room acoustics',
    'bass',
    'what are my room modes',
  ],
  equation:
    'f = (c ÷ 2) × √((p ÷ L)² + (q ÷ W)² + (r ÷ H)²)\nc = 331.3 × √(1 + T ÷ 273.15) m/s\nSchroeder f = 2000 × √(RT60 ÷ V)',
  sources: [
    { title: 'Room modes (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Room_modes' },
    { title: 'M. R. Schroeder, The “Schroeder Frequency” Revisited, JASA 99 (1996)' },
    SPEED_SOURCE,
  ],
  inputs: {
    units: unitsInput(),
    length: sized('Room length', 'long', [1, 30], [3.5, 100]),
    width: sized('Room width', 'long', [1, 30], [3.5, 100]),
    height: sized('Room height', 'long', [1, 15], [3.5, 50]),
    upTo: f.number({ label: 'Highest frequency', unit: 'Hz', min: 40, max: 500, default: 200 }),
    kinds: f.choice({
      label: 'Modes to include',
      options: {
        tangential: 'Axial and tangential',
        axial: 'Axial only',
        all: 'Axial, tangential, and oblique',
      },
      default: 'tangential',
    }),
    rt60: f.optional(
      f.number({
        label: 'Reverberation time',
        unit: 's',
        min: 0.05,
        max: 10,
        help: 'Optional. Adds the Schroeder frequency.',
      }),
    ),
    temperature: airTemperature(true),
  },
  outputs: {
    lowest: f.number({ label: 'Lowest mode', unit: 'Hz', decimals: 1 }),
    alongLength: f.number({ label: 'First axial mode, length', unit: 'Hz', decimals: 1 }),
    alongWidth: f.number({ label: 'First axial mode, width', unit: 'Hz', decimals: 1 }),
    alongHeight: f.number({ label: 'First axial mode, height', unit: 'Hz', decimals: 1 }),
    schroeder: f.optional(f.number({ label: 'Schroeder frequency', unit: 'Hz', decimals: 0 })),
    count: f.integer({ label: 'Modes found' }),
    gap: f.optional(f.number({ label: 'Widest gap between modes', unit: 'Hz', decimals: 1 })),
    gapAt: f.optional(f.text({ label: 'Where the gap lies' })),
    bands: f.table({
      label: 'Modes per band',
      columns: {
        band: f.text({ label: 'Band start (Hz)' }),
        axial: f.integer({ label: 'Axial' }),
        tangential: f.optional(f.integer({ label: 'Tangential' })),
        oblique: f.optional(f.integer({ label: 'Oblique' })),
      },
    }),
    modes: f.table({
      label: 'Modes',
      max: MOST,
      columns: {
        hz: f.number({ label: 'Frequency', unit: 'Hz', decimals: 1 }),
        type: f.text({ label: 'Type' }),
        indices: f.text({ label: 'L, W, H' }),
        spacing: f.optional(f.number({ label: 'Gap', unit: 'Hz', decimals: 1 })),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'bands',
    x: 'band',
    y: ['axial', 'tangential', 'oblique'],
    title: 'Number of modes by frequency',
  },
  compute: ({ units, length, width, height, upTo, kinds, rt60, temperature }) => {
    const s = scale(units);
    const c = speedOfSound(s.celsius(temperature));
    const dims = [length, width, height].map((v) => s.si('long', v));
    const [a, b, d] = dims.map((x) => c / (2 * x));
    const lowest = Math.min(a, b, d);
    check(
      lowest <= upTo,
      `The lowest mode is at ${Math.ceil(lowest)} Hz. Raise the highest frequency.`,
      'upTo',
    );
    const most = kinds === 'axial' ? 0 : kinds === 'tangential' ? 1 : 2;
    const top = upTo * upTo * (1 + 1e-12);
    const found: Mode[] = [];
    for (let p = 0; (p * a) ** 2 <= top; p++)
      for (let q = 0; (p * a) ** 2 + (q * b) ** 2 <= top; q++) {
        if (most === 0 && p && q) break;
        for (let r = 0; ; r++) {
          const sq = (p * a) ** 2 + (q * b) ** 2 + (r * d) ** 2;
          if (sq > top) break;
          const kind = Number(p > 0) + Number(q > 0) + Number(r > 0) - 1;
          if (kind < 0) continue;
          if (kind > most) break;
          found.push({ hz: Math.sqrt(sq), n: [p, q, r], kind });
          check(
            found.length <= MOST,
            `More than ${MOST} modes. Lower the highest frequency or include fewer kinds.`,
            'upTo',
          );
        }
      }
    found.sort((x, y) => x.hz - y.hz);

    let gap: number | null = null;
    let gapAt: string | null = null;
    for (let i = 1; i < found.length; i++) {
      const g = found[i].hz - found[i - 1].hz;
      if (gap === null || g > gap) {
        gap = g;
        const t = (x: number) => formatNumber(x, { decimals: 1 });
        gapAt = `${t(found[i - 1].hz)} to ${t(found[i].hz)} Hz`;
      }
    }

    const step = STEPS.find((x) => upTo / x <= 12) ?? 50;
    const first = Math.floor(lowest / step);
    const last = Math.max(first, Math.ceil(upTo / step) - 1);
    const counts = Array.from({ length: last - first + 1 }, () => [0, 0, 0]);
    for (const m of found) counts[Math.min(last, Math.floor(m.hz / step)) - first][m.kind]++;

    return {
      lowest,
      alongLength: a,
      alongWidth: b,
      alongHeight: d,
      schroeder: rt60 === null ? null : 2000 * Math.sqrt(rt60 / (dims[0] * dims[1] * dims[2])),
      count: found.length,
      gap,
      gapAt,
      bands: counts.map((n, i) => ({
        band: String((first + i) * step),
        axial: n[0],
        tangential: most >= 1 ? n[1] : null,
        oblique: most >= 2 ? n[2] : null,
      })),
      modes: found.map((m, i) => ({
        hz: m.hz,
        type: NAMES[m.kind],
        indices: m.n.join(', '),
        spacing: i ? m.hz - found[i - 1].hz : null,
      })),
    };
  },
  examples: [
    {
      title: 'Bedroom studio',
      inputs: {
        length: 5,
        width: 3.8,
        height: 2.6,
        upTo: 120,
        kinds: 'all',
        rt60: 0.4,
      },
      outputs: {
        lowest: 34.32146227,
        alongLength: 34.32146227,
        alongWidth: 45.15981877,
        alongHeight: 66.00281205,
        count: 18,
        gap: 11.56206416,
        schroeder: 179.9685083,
      },
    },
    {
      title: 'Living room in feet, axial only',
      inputs: {
        units: 'us',
        length: 18,
        width: 13,
        height: 8,
        upTo: 150,
        kinds: 'axial',
      },
      outputs: {
        lowest: 31.27867296,
        alongLength: 31.27867296,
        alongWidth: 43.30893179,
        alongHeight: 70.37701417,
        count: 9,
        gap: 31.27867296,
        modes: [
          {
            hz: 31.27867296,
          },
          {
            hz: 43.30893179,
          },
          {
            hz: 62.55734592,
          },
          {
            hz: 70.37701417,
          },
          {
            hz: 86.61786359,
          },
          {
            hz: 93.83601889,
          },
          {
            hz: 125.1146918,
          },
          {
            hz: 129.9267954,
          },
          {
            hz: 140.7540283,
          },
        ],
      },
    },
    {
      title: 'Axial and tangential modes up to 100 Hz',
      inputs: {
        length: 6,
        width: 4.5,
        height: 3,
        upTo: 100,
      },
      outputs: {
        lowest: 28.60121856,
        alongLength: 28.60121856,
        alongWidth: 38.13495808,
        alongHeight: 57.20243711,
        count: 15,
        gap: 9.533739519,
        modes: [
          {
            hz: 28.60121856,
          },
          {
            hz: 38.13495808,
          },
          {
            hz: 47.66869759,
          },
          {
            hz: 57.20243711,
          },
          {
            hz: 57.20243711,
          },
          {
            hz: 63.95426893,
          },
          {
            hz: 68.74877337,
          },
          {
            hz: 68.74877337,
          },
          {
            hz: 76.26991615,
          },
          {
            hz: 80.89646237,
          },
          {
            hz: 81.45630616,
          },
          {
            hz: 85.80365567,
          },
          {
            hz: 93.89644484,
          },
          {
            hz: 95.33739519,
          },
          {
            hz: 95.33739519,
          },
        ],
      },
    },
    {
      title: 'Cube-shaped room in warm air',
      inputs: {
        length: 3,
        width: 3,
        height: 3,
        upTo: 200,
        kinds: 'axial',
        temperature: 30,
      },
      outputs: {
        lowest: 58.16990699,
        alongLength: 58.16990699,
        alongWidth: 58.16990699,
        alongHeight: 58.16990699,
        count: 9,
        gap: 58.16990699,
      },
    },
  ],
  refusals: [
    { inputs: { length: 2, width: 2, height: 2, upTo: 50 }, message: 'lowest mode' },
    {
      inputs: { length: 30, width: 30, height: 15, upTo: 500, kinds: 'all' },
      message: 'More than',
    },
  ],
});
