import { check, defineFormula, f, round, sum } from 'formulast';

const el = (label: string, max: number, help?: string) =>
  f.percent({ label, min: 0, max, step: 0.01, default: 0, help });

function grade(ce: number) {
  const v = round(ce, 2);
  if (v <= 0.35) return 'Excellent';
  if (v <= 0.4) return 'Very good';
  if (v <= 0.45) return 'Good';
  if (v <= 0.5) return 'Fair';
  return 'Poor';
}

export default defineFormula({
  title: 'Carbon equivalent',
  summary: 'Gauges the weldability of a steel from its chemical composition.',
  about:
    'Carbon equivalent rolls several alloying elements into one number that tracks hardenability and the risk of hydrogen cracking. Enter weight percentages from the mill certificate; elements left at zero count as absent. The IIW value suits plain carbon and carbon-manganese steels. Pcm suits modern low-carbon steels, typically up to about 0.11% carbon. CET is the basis of the EN 1011-2 method B preheat calculation, and the AWS form adds silicon. Compare values only within one formula. The weldability grade is a widely quoted scale for the IIW value. These formulas don’t apply to stainless or other high-alloy steels, and preheat also depends on thickness, hydrogen level, restraint, and heat input.',
  tags: [
    'cev',
    'iiw',
    'weldability',
    'pcm',
    'cet',
    'hydrogen cracking',
    'preheat',
    'steel composition',
    'is this steel weldable',
  ],
  equation:
    'CE (IIW) = C + Mn/6 + (Cr + Mo + V)/5 + (Ni + Cu)/15\nCE (AWS) = CE (IIW) + Si/6\nPcm = C + Si/30 + (Mn + Cu + Cr)/20 + Ni/60 + Mo/15 + V/10 + 5B\nCET = C + (Mn + Mo)/10 + (Cr + Cu)/20 + Ni/40',
  sources: [
    {
      title: 'TWI: Carbon equivalent formulae in relation to hydrogen cracking',
      url: 'https://www.twi-global.com/technical-knowledge/faqs/faq-what-is-the-difference-between-the-various-carbon-equivalent-formulae-used-in-relation-to-hydrogen-cracking',
    },
    {
      title: 'Equivalent carbon content, Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Equivalent_carbon_content',
    },
    {
      title: 'Collie Welding: Carbon equivalent calculators (CET and AWS forms)',
      url: 'https://www.colliewelding.com/cecalculators.php',
    },
  ],
  caution:
    'A screening figure only. Set preheat and welding controls from the governing code and a qualified welding procedure.',
  inputs: {
    carbon: f.percent({ label: 'Carbon (C)', min: 0, max: 1.5, step: 0.01 }),
    manganese: f.percent({ label: 'Manganese (Mn)', min: 0, max: 5, step: 0.01 }),
    silicon: el('Silicon (Si)', 3),
    chromium: el('Chromium (Cr)', 5),
    molybdenum: el('Molybdenum (Mo)', 3),
    nickel: el('Nickel (Ni)', 10),
    copper: el('Copper (Cu)', 3),
    vanadium: el('Vanadium (V)', 1),
    boron: f.percent({
      label: 'Boron (B)',
      min: 0,
      max: 0.05,
      step: 0.0001,
      default: 0,
      help: 'In weight percent: 20 ppm is 0.002.',
    }),
  },
  outputs: {
    ce: f.number({ label: 'Carbon equivalent (IIW)', decimals: 3 }),
    weldability: f.text({ label: 'Typical weldability (IIW scale)' }),
    aws: f.number({ label: 'Carbon equivalent (AWS)', decimals: 3 }),
    pcm: f.number({ label: 'Pcm (Ito–Bessyo)', decimals: 3 }),
    cet: f.number({ label: 'CET (EN 1011-2)', decimals: 3 }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const { carbon: c, manganese: mn, silicon: si, chromium: cr, molybdenum: mo } = i;
    const { nickel: ni, copper: cu, vanadium: v, boron: b } = i;
    const alloy = sum([mn, si, cr, mo, ni, cu, v]);
    check(alloy <= 10, 'Over 10% alloying is outside the range of these formulas.');
    const ce = c + mn / 6 + (cr + mo + v) / 5 + (ni + cu) / 15;
    return {
      ce,
      weldability: grade(ce),
      aws: ce + si / 6,
      pcm: c + si / 30 + (mn + cu + cr) / 20 + ni / 60 + mo / 15 + v / 10 + 5 * b,
      cet: c + (mn + mo) / 10 + (cr + cu) / 20 + ni / 40,
      note:
        c <= 0.11
          ? 'At this low carbon content, Pcm is usually the better guide.'
          : c > 0.3
            ? 'Above 0.3% carbon, these formulas are outside their usual range.'
            : null,
    };
  },
  examples: [
    {
      title: 'Structural steel like S355',
      inputs: {
        carbon: 0.16,
        manganese: 1.4,
        silicon: 0.3,
        chromium: 0.05,
        nickel: 0.05,
        copper: 0.1,
      },
      outputs: {
        ce: 0.4133333333,
        weldability: 'Good',
        aws: 0.4633333333,
        pcm: 0.2483333333,
        cet: 0.30875,
      },
    },
    {
      title: 'Low-carbon pipeline steel',
      inputs: {
        carbon: 0.07,
        manganese: 1.5,
        silicon: 0.25,
        chromium: 0.1,
        molybdenum: 0.1,
        nickel: 0.15,
        copper: 0.1,
        vanadium: 0.04,
      },
      outputs: {
        ce: 0.3846666667,
        weldability: 'Very good',
        aws: 0.4263333333,
        pcm: 0.1765,
        cet: 0.24375,
      },
    },
    {
      title: 'Mild steel',
      inputs: { carbon: 0.15, manganese: 0.6 },
      outputs: { ce: 0.25, weldability: 'Excellent', aws: 0.25, pcm: 0.18, cet: 0.21 },
    },
    {
      title: 'Boron-treated steel',
      inputs: { carbon: 0.2, manganese: 1.2, silicon: 0.25, chromium: 0.2, boron: 0.002 },
      outputs: { ce: 0.44, weldability: 'Good', aws: 0.4816666667, pcm: 0.2883333333, cet: 0.33 },
    },
    {
      title: '4140 alloy steel',
      inputs: { carbon: 0.4, manganese: 0.85, silicon: 0.25, chromium: 1, molybdenum: 0.2 },
      outputs: {
        ce: 0.7816666667,
        weldability: 'Poor',
        aws: 0.8233333333,
        pcm: 0.5141666667,
        cet: 0.555,
      },
    },
  ],
  refusals: [{ inputs: { carbon: 0.1, manganese: 2, nickel: 9 }, message: 'outside the range' }],
});
