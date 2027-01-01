import { defineFormula, f } from 'formulast';
import { byUnits, CM_PER_IN, down, KG_PER_LB, unitsInput } from '../_shared/units';

const u = byUnits('us');
const KN_M_PER_LB_IN = (4.4482216152605 / 25.4);

export default defineFormula({
  title: 'Box compression strength',
  summary:
    'Estimates the stacking strength of a corrugated box with the McKee formula and how high it can be stacked.',
  about:
    'The simplified McKee formula predicts the top-to-bottom load a new regular slotted container bears in a lab test, using the board’s edge crush test (ECT) value, its thickness, and the box perimeter. In storage, humidity, time under load, misaligned stacking, and pallet overhang all sap that strength, so packagers divide by a safety factor, commonly between 3 and 5 and higher for long or damp storage. The estimate suits ordinary slotted boxes of typical proportions and is less reliable for very shallow ones. Hand holes, printing, and contents that carry load change the outcome.',
  tags: [
    'box compression',
    'mckee formula',
    'bct',
    'ect',
    'edge crush test',
    'stacking strength',
    'corrugated box',
    'how high can i stack boxes',
  ],
  equation:
    'BCT (lbf) = 5.87 × ECT (lb/in) × √(caliper × perimeter), in inches\nsafe load = BCT ÷ safety factor\nboxes high = floor(safe load ÷ box weight) + 1',
  sources: [
    {
      title:
        'McKee, Gander, and Wachuta, “Compression strength formula for corrugated boxes,” Paperboard Packaging 48(8), 1963',
    },
    {
      title: 'Georgia Tech Renewable Bioproducts Institute: Predicting box compression strength',
      url: 'https://research.gatech.edu/sites/default/files/rbi/pdfs/Predicting%20Box%20Compression%20Strength_3.pdf',
    },
  ],
  caution:
    'An estimate for planning. Confirm with a compression test on real boxes before relying on it for tall or heavy stacks.',
  inputs: {
    units: unitsInput('us', 'mm, kg', 'in, lb'),
    ect: u.size('Edge crush test (ECT)', 'kN/m', 'lb/in', 1, 300),
    caliper: u.preset('Board thickness', ['mm', 4], ['in', 0.16], {
      min: 0.02,
      max: 30,
      help: 'About 0.16 in (4 mm) for C flute and 0.25 in (6.4 mm) for double wall.',
    }),
    length: u.size('Box length', 'mm', 'in', 2, 5000),
    width: u.size('Box width', 'mm', 'in', 2, 5000),
    weight: u.size('Weight of one filled box', 'kg', 'lb', 0.1, 2000),
    safety: f.number({
      label: 'Safety factor',
      min: 1,
      max: 15,
      step: 0.5,
      default: 4,
      help: 'Raise it for humid or long storage and for interlocked stacking.',
    }),
    high: f.optional(
      f.integer({
        label: 'Boxes high in your stack',
        min: 1,
        max: 200,
        help: 'Optional. Checks a planned stack.',
      }),
    ),
    above: u.preset('Extra load on the top box', ['kg', 0], ['lb', 0], {
      max: 10000,
      advanced: true,
      help: 'For example, this column’s share of a second pallet stacked on top.',
    }),
  },
  outputs: {
    maxHigh: f.integer({ label: 'Most boxes high' }),
    strength: u.out('Estimated compression strength', 'kgf', 'lbf', 0),
    safe: u.out('Safe load on the bottom box', 'kgf', 'lbf', 0),
    perimeter: u.out('Perimeter', 'mm', 'in', 1),
    applied: f.optional(u.out('Load on the bottom box', 'kgf', 'lbf', 1)),
    actual: f.optional(f.number({ label: 'Safety factor of your stack', decimals: 2 })),
    verdict: f.optional(f.text({ label: 'Check' })),
    needed: f.optional(u.out('ECT needed for your stack', 'kN/m', 'lb/in', 1)),
  },
  compute: (i) => {
    const us = i.units === 'us';
    const inch = us ? 1 : 1 / (CM_PER_IN * 10);
    const ectK = us ? 1 : 1 / KN_M_PER_LB_IN;
    const out = us ? 1 : KG_PER_LB;
    const perimeter = 2 * (i.length + i.width);
    const shape = 5.87 * Math.sqrt(i.caliper * inch * perimeter * inch) * ectK * out;
    const strength = shape * i.ect;
    const safe = strength / i.safety;
    const maxHigh = i.above > safe ? 0 : down((safe - i.above) / i.weight) + 1;
    const applied = i.high === null ? null : (i.high - 1) * i.weight + i.above;
    return {
      maxHigh,
      strength,
      safe,
      perimeter,
      applied,
      actual: applied ? strength / applied : null,
      verdict:
        applied === null
          ? null
          : applied <= safe + 1e-9
            ? 'Within the safe load'
            : 'Over the safe load',
      needed: applied ? (applied * i.safety) / shape : null,
    };
  },
  examples: [
    {
      title: '32 ECT shipping box',
      inputs: { ect: 32, length: 12, width: 10, weight: 20, safety: 5, high: 5 },
      outputs: {
        strength: 498.3958405,
        safe: 99.6791681,
        maxHigh: 5,
        applied: 80,
        verdict: 'Within the safe load',
      },
    },
    {
      title: 'Double-stacked pallets',
      inputs: { ect: 44, caliper: 0.25, length: 20, width: 14, weight: 30, high: 6, above: 190 },
      outputs: {
        strength: 1064.915721,
        safe: 266.2289302,
        applied: 340,
        actual: 3.132105062,
        needed: 56.19224021,
        maxHigh: 3,
      },
    },
    {
      title: 'Metric board',
      inputs: { units: 'metric', ect: 5.6, length: 400, width: 300, weight: 12 },
      outputs: { strength: 250.8415449, maxHigh: 6 },
    },
  ],
});
