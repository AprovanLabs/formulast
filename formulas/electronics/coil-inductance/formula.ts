import { check, defineFormula, f } from 'formulast';
import { MM_PER_IN } from '../_shared/circuits';

const MU0 = 4e-7 * Math.PI;
const inch = { units: { in: { unit: 'in' } } };

/** Complete elliptic integrals K and E for modulus k, by the arithmetic-geometric mean. */
function elliptic(kp: number): [number, number] {
  let a = 1;
  let g = kp;
  let sum = (1 - kp * kp) / 2;
  let power = 1;
  for (let i = 0; i < 20 && Math.abs(a - g) > 1e-15; i++) {
    const c = (a - g) / 2;
    g = Math.sqrt(a * g);
    a -= c;
    sum += power * c * c;
    power *= 2;
  }
  const K = Math.PI / (2 * a);
  return [K, K * (1 - sum)];
}

/** Nagaoka's end-effect coefficient for a current sheet. */
function nagaoka(d: number, l: number) {
  const hyp = Math.hypot(d, l);
  const k = d / hyp;
  const kp = l / hyp;
  const [K, E] = elliptic(kp);
  const m = k * k;
  return (4 / (3 * Math.PI * kp)) * ((kp * kp * (K - E)) / m + E - k);
}

export default defineFormula({
  title: 'Coil inductance',
  summary:
    'Finds the inductance of an air-core coil from its size and turns, or the turns needed for a target inductance.',
  about:
    'Covers coils wound on air or a nonmagnetic former. Single-layer coils use the exact current-sheet solution behind Nagaoka’s coefficient, which holds for any proportions. Multilayer and flat spiral coils use Wheeler’s 1928 approximations. The multilayer one is within about 1% when the winding’s length, depth, and mean radius are comparable, and much rougher for long, thin windings. The spiral one is within about 1% when the winding is wider than a fifth of its mean radius. When solving for turns, the coil’s dimensions stay fixed. Leads, nearby metal, and self-capacitance near resonance shift real values, and ferrite or iron cores aren’t covered.',
  tags: [
    'air core inductor',
    'coil winding',
    'wheeler formula',
    'solenoid inductance',
    'nagaoka coefficient',
    'spiral coil',
    'pancake coil',
    'inductor turns',
    'how many turns for an inductor',
  ],
  equation:
    'single layer: L = K μ₀ N² A ÷ l, with K the Nagaoka coefficient\nmultilayer: L = 0.8 a² N² ÷ (6a + 9b + 10c)\nspiral: L = a² N² ÷ (8a + 11c)\nWheeler’s forms: L in µH; a mean radius, b length, c radial depth, in inches\nN = √(L ÷ L of one turn)',
  sources: [
    {
      title:
        'Rosa and Grover, Formulas and Tables for the Calculation of Mutual and Self-Inductance, Bulletin of the Bureau of Standards 8(1), 1912',
      url: 'https://nvlpubs.nist.gov/nistpubs/bulletin/08/nbsbulletinv8n1p1_A2b.pdf',
    },
    {
      title:
        'Wheeler, Simple Inductance Formulas for Radio Coils, Proceedings of the IRE 16(10), 1928',
    },
  ],
  inputs: {
    shape: f.choice({
      label: 'Coil shape',
      default: 'single',
      options: {
        single: 'Single-layer solenoid',
        multi: 'Multilayer solenoid',
        spiral: 'Flat spiral',
      },
    }),
    find: f.choice({
      label: 'Find',
      default: 'inductance',
      options: { inductance: 'Inductance', turns: 'Number of turns' },
    }),
    units: f.choice({
      label: 'Units',
      default: 'mm',
      options: { mm: 'Millimeters', in: 'Inches' },
    }),
    turns: f.optional(
      f.number({ label: 'Turns', min: 0.5, max: 100000, when: { find: 'inductance' } }),
    ),
    target: f.optional(
      f.number({
        label: 'Target inductance',
        unit: 'µH',
        min: 0.001,
        max: 1e8,
        when: { find: 'turns' },
      }),
    ),
    diameter: f.optional(
      f.number({
        label: 'Coil diameter',
        unit: 'mm',
        min: 0.01,
        max: 10000,
        when: { shape: 'single' },
        follows: inch,
        help: 'Measured to the center of the wire: the former’s diameter plus one wire thickness.',
      }),
    ),
    inner: f.optional(
      f.number({
        label: 'Inner diameter',
        unit: 'mm',
        min: 0.01,
        max: 10000,
        when: { shape: ['multi', 'spiral'] },
        follows: inch,
      }),
    ),
    outer: f.optional(
      f.number({
        label: 'Outer diameter',
        unit: 'mm',
        min: 0.01,
        max: 10000,
        when: { shape: ['multi', 'spiral'] },
        follows: inch,
      }),
    ),
    length: f.optional(
      f.number({
        label: 'Winding length',
        unit: 'mm',
        min: 0.01,
        max: 10000,
        when: { shape: ['single', 'multi'] },
        follows: inch,
        help: 'Along the axis. For a single layer, the number of turns times the spacing between turn centers.',
      }),
    ),
    frequency: f.optional(
      f.number({
        label: 'Frequency',
        unit: 'MHz',
        min: 0.00001,
        max: 10000,
        help: 'Optional. Shows the reactance.',
      }),
    ),
  },
  outputs: {
    inductance: f.number({ label: 'Inductance', unit: 'µH' }),
    count: f.number({ label: 'Turns', decimals: 1 }),
    wire: f.number({
      label: 'Wire length',
      unit: 'm',
      decimals: 2,
      follows: { units: { in: { unit: 'ft' } } },
    }),
    pitch: f.optional(
      f.number({ label: 'Spacing between turn centers', unit: 'mm', decimals: 2, follows: inch }),
    ),
    factor: f.optional(f.number({ label: 'Nagaoka coefficient', decimals: 4 })),
    reactance: f.optional(f.number({ label: 'Reactance', unit: 'Ω' })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  headline: { find: { turns: 'count' } },
  compute: (x) => {
    const toIn = x.units === 'in' ? 1 : 1 / MM_PER_IN;
    let one: number; // µH for a single turn
    let mean: number;
    let factor: number | null = null;
    let note: string | null = null;
    let span = 0;
    if (x.shape !== 'spiral') {
      check(x.length !== null, 'Enter the winding length.', 'length');
      span = x.length;
    }
    if (x.shape === 'single') {
      check(x.diameter !== null, 'Enter the coil diameter.', 'diameter');
      mean = x.diameter;
      const ratio = x.diameter / span;
      check(
        ratio >= 0.001 && ratio <= 1000,
        'The diameter and length differ by more than a factor of 1000.',
        'length',
      );
      factor = nagaoka(x.diameter, span);
      const m = toIn * 0.0254;
      one = (factor * MU0 * Math.PI * ((x.diameter * m) / 2) ** 2 * 1e6) / (span * m);
    } else {
      check(x.inner !== null, 'Enter the inner diameter.', 'inner');
      check(x.outer !== null, 'Enter the outer diameter.', 'outer');
      check(x.outer > x.inner, 'The outer diameter must exceed the inner one.', 'outer');
      mean = (x.outer + x.inner) / 2;
      const a = (mean / 2) * toIn;
      const c = ((x.outer - x.inner) / 2) * toIn;
      if (x.shape === 'multi') {
        const b = span * toIn;
        const terms = [6 * a, 9 * b, 10 * c];
        one = (0.8 * a * a) / (terms[0] + terms[1] + terms[2]);
        if (Math.max(...terms) > 3 * Math.min(...terms))
          note =
            'These proportions are far from the compact shape Wheeler’s formula fits best, so treat this as rough.';
      } else {
        span = (x.outer - x.inner) / 2;
        one = (a * a) / (8 * a + 11 * c);
        if (c <= 0.2 * a)
          note = 'The winding is narrow for its radius, so Wheeler’s formula is less accurate.';
      }
    }
    let count: number;
    if (x.find === 'turns') {
      check(x.target !== null, 'Enter the target inductance.', 'target');
      count = Math.sqrt(x.target / one);
      if (count < 1) note = 'Less than one turn is needed. Try a smaller coil.';
    } else {
      check(x.turns !== null, 'Enter the number of turns.', 'turns');
      count = x.turns;
    }
    const inductance = one * count * count;
    const wire = Math.PI * mean * count;
    return {
      inductance,
      count,
      wire: x.units === 'in' ? wire / 12 : wire / 1000,
      pitch: x.shape === 'multi' ? null : span / count,
      factor,
      reactance: x.frequency === null ? null : 2 * Math.PI * x.frequency * inductance,
      note,
    };
  },
  examples: [
    {
      title: '10 turns on a 20 mm former',
      inputs: { turns: 10, diameter: 20, length: 30, frequency: 7.1 },
      outputs: { inductance: 1.01313174, reactance: 45.1964305, pitch: 3 },
    },
    {
      title: 'Nagaoka’s value for equal diameter and length',
      inputs: { turns: 20, diameter: 25, length: 25 },
      outputs: { factor: 0.6884 },
      tolerance: 0.00005,
    },
    {
      title: 'Turns for 5 µH in a 1 × 2 inch coil',
      inputs: { find: 'turns', units: 'in', target: 5, diameter: 1, length: 2 },
      outputs: { count: 22.0810938 },
    },
    {
      title: 'Multilayer coil, 100 turns',
      inputs: { shape: 'multi', units: 'in', turns: 100, inner: 0.55, outer: 1.45, length: 0.5 },
      outputs: { inductance: 166.666667 },
    },
    {
      title: 'Flat spiral, 20 turns',
      inputs: { shape: 'spiral', units: 'in', turns: 20, inner: 2, outer: 4 },
      outputs: { inductance: 39.1304348 },
    },
  ],
  refusals: [
    {
      inputs: { shape: 'spiral', turns: 10, inner: 20, outer: 10 },
      message: 'must exceed',
    },
  ],
});
