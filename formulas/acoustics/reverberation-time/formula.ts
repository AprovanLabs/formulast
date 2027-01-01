import { check, defineFormula, f } from 'formulast';
import { scale, sized, sizedOut, unitsInput } from '../_shared/units';

/** 24·ln(10) ÷ c, in s/m. */
const K = 0.161;

const alpha = (label: string, start: number, help?: string) =>
  f.number({ label, min: 0, max: 0.99, default: start, help });

export default defineFormula({
  title: 'Reverberation time',
  summary: 'Estimates a room’s RT60 by Sabine and Eyring and the absorption a target needs.',
  about:
    'RT60 is the time sound takes to fade by 60 dB. Sabine’s formula suits live rooms. Eyring’s gives shorter times and suits absorbent rooms such as studios. Both assume a diffuse sound field with absorption spread evenly, so they are rough for small rooms at low frequencies, long or flat rooms, and rooms treated on one surface only. Coefficients apply to one frequency band; the defaults are rough mid-frequency values for a hard floor and plain walls and ceiling. The constant is 0.161 s/m, about 0.049 s/ft. Air absorption is left out, which overstates RT60 above about 2 kHz in large rooms. Furnishings count toward total absorption. Treatment area assumes panels cover the walls.',
  tags: [
    'rt60',
    'reverberation',
    'sabine',
    'eyring',
    'room acoustics',
    'absorption',
    'acoustic treatment',
    'reverb time',
    'how much treatment do i need',
  ],
  equation:
    'A = Σ Sᵢ·αᵢ + furnishings\nSabine: T = 0.161·V ÷ A\nEyring: T = 0.161·V ÷ (−S·ln(1 − A ÷ S))\nneeded A, Sabine = 0.161·V ÷ T\nneeded A, Eyring = S·(1 − e^(−0.161·V ÷ (S·T)))\ntreatment area = added A ÷ (α panel − α walls)',
  sources: [
    {
      title: 'Reverberation: Sabine and Eyring equations (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Reverberation',
    },
    {
      title: 'ProSound Training, Calculating Reverberation Time (RT)',
      url: 'https://www.prosoundtraining.com/2024/03/15/reverberation-time-rt/',
    },
    { title: 'C. F. Eyring, Reverberation Time in “Dead” Rooms, JASA 1 (1930)' },
  ],
  inputs: {
    units: unitsInput(),
    length: sized('Room length', 'long', [1, 300], [3, 1000]),
    width: sized('Room width', 'long', [1, 300], [3, 1000]),
    height: sized('Room height', 'long', [1, 100], [3, 300]),
    floor: alpha('Floor absorption', 0.05, 'Coefficient from 0 to 1. Carpet is often 0.2 to 0.5.'),
    ceiling: alpha('Ceiling absorption', 0.05, 'Acoustic tile is often 0.5 to 0.9.'),
    walls: alpha('Wall absorption', 0.05, 'Average over all walls, windows, and doors.'),
    extra: sized(
      'Absorption from people and furnishings',
      'area',
      [0, 100000, 0],
      [0, 1000000, 0],
      {
        help: 'Equivalent absorption area (sabins). One seated person is roughly 0.5 m² or 5 ft².',
      },
    ),
    target: f.optional(
      f.number({ label: 'Target RT60', unit: 's', min: 0.05, max: 20, help: 'Optional.' }),
    ),
    method: f.choice({
      label: 'Method for the headline and target',
      options: { sabine: 'Sabine', eyring: 'Eyring' },
      default: 'sabine',
    }),
    panel: f.number({
      label: 'Treatment absorption',
      min: 0.1,
      max: 1,
      default: 0.8,
      help: 'Coefficient of the panels you would add to the walls.',
    }),
  },
  headline: { method: { eyring: 'eyring' } },
  outputs: {
    sabine: f.number({ label: 'RT60 (Sabine)', unit: 's', decimals: 2 }),
    eyring: f.optional(f.number({ label: 'RT60 (Eyring)', unit: 's', decimals: 2 })),
    added: f.optional(sizedOut('Absorption to add for the target', 'area', 1)),
    treatment: f.optional(sizedOut('Wall area to cover with treatment', 'area', 1)),
    status: f.optional(f.text({ label: 'Target' })),
    absorption: sizedOut('Total absorption', 'area', 1),
    mean: f.number({ label: 'Mean absorption coefficient', decimals: 3 }),
    volume: sizedOut('Room volume', 'volume', 1),
    surface: sizedOut('Total surface area', 'area', 1),
  },
  compute: (i) => {
    const s = scale(i.units);
    const [l, w, h] = [i.length, i.width, i.height].map((v) => s.si('long', v));
    const v = l * w * h;
    const face = l * w;
    const side = 2 * (l + w) * h;
    const area = 2 * face + side;
    const a = face * (i.floor + i.ceiling) + side * i.walls + s.si('area', i.extra);
    check(a > 0, 'Give at least one surface some absorption.', 'walls');
    const mean = a / area;
    const eyringOk = mean < 1;
    check(
      eyringOk || i.method === 'sabine',
      'Eyring needs total absorption below the room’s surface area. Lower it or use Sabine.',
      'extra',
    );
    const sabine = (K * v) / a;
    const eyring = eyringOk ? (K * v) / (-area * Math.log1p(-mean)) : null;
    const out = (m2: number) => s.out('area', m2);

    let added: number | null = null;
    let treatment: number | null = null;
    let status: string | null = null;
    if (i.target !== null) {
      const e = (K * v) / i.target;
      const need = i.method === 'sabine' ? e : -area * Math.expm1(-e / area);
      const more = Math.max(0, need - a);
      added = out(more);
      if (more <= 1e-9 * area) {
        added = 0;
        status = 'Already at or below the target';
      } else if (i.panel <= i.walls) {
        status = 'Treatment must absorb more than the walls it covers';
      } else {
        const cover = more / (i.panel - i.walls);
        if (cover <= side) {
          treatment = out(cover);
          status = 'Reachable with treatment on the walls';
        } else status = 'Needs more treatment than the walls can hold';
      }
    }
    return {
      sabine,
      eyring,
      added,
      treatment,
      status,
      absorption: out(a),
      mean,
      volume: s.out('volume', v),
      surface: out(area),
    };
  },
  examples: [
    {
      title: 'Classroom to treat',
      inputs: {
        length: 9,
        width: 7,
        height: 3,
        floor: 0.05,
        ceiling: 0.1,
        walls: 0.06,
        extra: 10,
        target: 0.6,
      },
      outputs: {
        sabine: 1.207021023,
        eyring: 1.137110727,
        absorption: 25.21,
        mean: 0.1135585586,
        volume: 189.0,
        surface: 222.0,
        added: 25.505,
        treatment: 34.46621622,
      },
    },
    {
      title: 'Office with acoustic ceiling',
      inputs: {
        length: 8,
        width: 6,
        height: 3,
        floor: 0.3,
        ceiling: 0.6,
        walls: 0.05,
      },
      outputs: {
        sabine: 0.489,
        eyring: 0.421,
      },
      tolerance: 0.001,
    },
    {
      title: 'Home studio by Eyring',
      inputs: {
        length: 5,
        width: 4,
        height: 2.7,
        floor: 0.3,
        ceiling: 0.2,
        walls: 0.1,
        extra: 3,
        target: 0.3,
        method: 'eyring',
        panel: 0.9,
      },
      outputs: {
        sabine: 0.4867861142,
        eyring: 0.4358836048,
        absorption: 17.86,
        mean: 0.2015801354,
        volume: 54.0,
        surface: 88.6,
        added: 6.857604573,
        treatment: 8.572005717,
      },
    },
    {
      title: 'Living room in feet',
      inputs: {
        units: 'us',
        length: 20,
        width: 14,
        height: 9,
        floor: 0.3,
        ceiling: 0.05,
        walls: 0.08,
        extra: 40,
        target: 0.5,
      },
      outputs: {
        sabine: 0.661443389,
        eyring: 0.6071586374,
        absorption: 186.96,
        mean: 0.1595221843,
        volume: 2520.0,
        surface: 1172.0,
        added: 60.366912,
        treatment: 83.84293333,
      },
    },
    {
      title: 'Already below the target',
      inputs: {
        length: 6,
        width: 5,
        height: 3,
        floor: 0.4,
        ceiling: 0.8,
        walls: 0.3,
        target: 0.8,
      },
      outputs: {
        sabine: 0.2596774194,
        eyring: 0.1966035133,
        absorption: 55.8,
        mean: 0.4428571429,
        volume: 90.0,
        surface: 126.0,
        added: 0,
        treatment: null,
        status: 'Already at or below the target',
      },
    },
  ],
  refusals: [
    {
      inputs: { length: 5, width: 4, height: 3, floor: 0, ceiling: 0, walls: 0 },
      message: 'absorption',
    },
    { inputs: { length: 5, width: 4, height: 3, extra: 200, method: 'eyring' }, message: 'Eyring' },
  ],
});
