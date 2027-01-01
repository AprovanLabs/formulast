import { check, defineFormula, f } from 'formulast';
import {
  KN_PER_TONNE,
  KN_PER_US_TON,
  length,
  lengthOut,
  MM_PER_IN,
  MPA_PER_KSI,
  measure,
  result,
  unitsField,
} from '../_shared/shop';

/** 575 US tons per foot for 60 ksi steel, as a dimensionless factor on tensile strength. */
const K = (575 * 2000) / 12 / 60000;

export default defineFormula({
  title: 'Press brake tonnage',
  summary: 'Estimates the force needed to air bend sheet metal and a suitable V-die opening.',
  about:
    'Applies to air bending with ordinary V tooling. Both unit systems use the same shop formula, based on 575 US tons per foot × t² ÷ V for 60 ksi steel and scaled by tensile strength. The 1.42 factor common on metric charts gives about 11% less. The default strength is for mild steel; 304 stainless is near 580 MPa (84 ksi) and 5052-H32 aluminum near 230 MPa (33 ksi). Leaving the die empty uses 8 × thickness. The inside radius is estimated from the die opening, about 16% for mild steel, 21% for 304 stainless, and 10% for 5052-H32. The shortest flange is about 70% of the opening for a 90° bend. Bottoming can take five times this force and coining ten times or more.',
  tags: [
    'bending force',
    'press brake',
    'air bending',
    'v-die',
    'die opening',
    'tonnage chart',
    'sheet metal',
    'how much tonnage to bend steel',
  ],
  equation:
    'US tons = 575 × t² ÷ V ÷ 12 × L × (UTS ÷ 60 ksi)  (inches)\nF = 1.597 × UTS × t² × L ÷ V  (same formula in any consistent units)\nV ≈ 8t, radius ≈ 0.16V, shortest flange ≈ 0.7V',
  sources: [
    {
      title: 'Bystronic: How to Calculate Press Brake Tonnage',
      url: 'https://www.bystronic.com/zaf/en/news/how-calculate-press-brake-tonnage',
    },
    {
      title: 'Steve Benson, Six steps for selecting the right die for press brakes, The Fabricator',
      url: 'https://www.thefabricator.com/thefabricator/article/bending/six-steps-for-selecting-the-right-die-for-press-brakes',
    },
    {
      title: 'Tranyond: How to Choose the Press Brake V-Die Opening',
      url: 'https://www.tranyond.shop/blogs/bending-folding/how-to-choose-press-brake-v-die-opening',
    },
  ],
  caution:
    'An estimate for air bending only. Stay within the ratings of the press brake and of the punch and die, including load per length and limits on short, concentrated bends.',
  inputs: {
    units: unitsField('Metric (mm, tonnes)', 'US (in, US tons)'),
    thickness: length('Material thickness', 0.3, 50),
    bendLength: length('Bend length', 5, 20000),
    die: f.optional(length('V-die opening', 2, 800, { help: 'Leave empty to use 8 × thickness.' })),
    strength: measure('Tensile strength', ['MPa', 'ksi', MPA_PER_KSI], 50, 2500, {
      default: 414,
      us: 60,
    }),
    radiusShare: f.percent({
      label: 'Inside radius as share of die opening',
      min: 5,
      max: 30,
      default: 16,
      advanced: true,
      help: 'About 16% for mild steel, 21% for 304 stainless, 10% for 5052-H32 aluminum.',
    }),
  },
  outputs: {
    tonnage: result('Bending force', 'tonnes', 'US tons', 1),
    force: result('Same force', 'kN', 'lbf', 0),
    perLength: result('Force per length', 'tonnes/m', 'US tons/ft', 1),
    opening: lengthOut('Die opening used'),
    ratio: f.number({ label: 'Die opening ÷ thickness', decimals: 1 }),
    radius: lengthOut('Estimated inside radius'),
    flange: lengthOut('Shortest flange (approx.)', 1),
    note: f.optional(f.text({ label: 'Die choice' })),
  },
  compute: ({ units, thickness: t, bendLength: l, die, strength, radiusShare }) => {
    const v = die ?? 8 * t;
    const ratio = v / t;
    check(
      ratio >= 4 && ratio <= 30,
      'Use a die opening between 4 and 30 times the thickness.',
      'die',
    );
    const us = units === 'us';
    const mm = us ? MM_PER_IN : 1;
    const uts = us ? strength * MPA_PER_KSI : strength;
    const knPerMm = (K * uts * (t * mm) ** 2) / (v * mm) / 1000;
    const kn = knPerMm * l * mm;
    const tonnage = kn / (us ? KN_PER_US_TON : KN_PER_TONNE);
    return {
      tonnage,
      force: us ? tonnage * 2000 : kn,
      perLength: us ? (knPerMm * 304.8) / KN_PER_US_TON : (knPerMm * 1000) / KN_PER_TONNE,
      opening: v,
      ratio,
      radius: (v * radiusShare) / 100,
      flange: 0.7 * v,
      note:
        ratio < 6
          ? 'Narrower than 6 × thickness: high force and risk of marking or cracking.'
          : ratio > 12
            ? 'Wider than 12 × thickness: larger radius and more springback.'
            : null,
    };
  },
  examples: [
    {
      title: '3 mm mild steel, 2 m long',
      inputs: { thickness: 3, bendLength: 2000 },
      outputs: {
        tonnage: 50.57155094,
        force: 495.9375,
        perLength: 25.28577547,
        opening: 24,
        radius: 3.84,
        flange: 16.8,
      },
    },
    {
      title: '1/4 in plate over a 2 in die',
      inputs: { units: 'us', thickness: 0.25, bendLength: 96, die: 2 },
      outputs: {
        tonnage: 143.75,
        force: 287500,
        perLength: 17.96875,
        opening: 2,
        radius: 0.32,
        flange: 1.4,
      },
    },
    {
      title: '304 stainless',
      inputs: {
        units: 'us',
        thickness: 0.06,
        bendLength: 48,
        die: 0.5,
        strength: 84,
        radiusShare: 21,
      },
      outputs: {
        tonnage: 23.184,
        force: 46368,
        perLength: 5.796,
        opening: 0.5,
        radius: 0.105,
        flange: 0.35,
      },
    },
    {
      title: 'Narrow die on 5 mm plate',
      inputs: { thickness: 5, bendLength: 500, die: 25, strength: 450 },
      outputs: {
        tonnage: 36.6460514,
        force: 359.375,
        perLength: 73.29210281,
        opening: 25,
        radius: 4,
        flange: 17.5,
        note: 'Narrower than 6 × thickness: high force and risk of marking or cracking.',
      },
    },
  ],
  refusals: [{ inputs: { thickness: 5, bendLength: 500, die: 10 }, message: 'between 4 and 30' }],
});
