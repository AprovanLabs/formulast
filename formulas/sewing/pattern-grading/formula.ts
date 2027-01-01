import { check, defineFormula, f } from 'formulast';
import { system, unitsInput } from '../_shared/units';

const u = system();

export default defineFormula({
  title: 'Pattern grading',
  summary: 'Scales garment measurements up and down a size range using your grade rules.',
  about:
    'List the sizes from smallest to largest and give each measurement in your base size with the amount it changes per size. Many ranges use a larger step above some size, called a break. Set that size and a second step for the measurements it affects. A pattern piece usually carries only part of a measurement: a half front cut on the fold takes a quarter of the bust, so split that step four ways. The result is a graded size chart and the movement per piece. It does not place individual grade points, so check that seams still match and sew a sample at each end of the range.',
  tags: [
    'pattern grading',
    'grading',
    'grade rules',
    'size chart',
    'pattern making',
    'sewing',
    'how to grade a pattern',
  ],
  equation:
    'measurement in the next size up = measurement + step\nabove the break, step = larger-size step\nmovement per piece = change from base ÷ split',
  sources: [
    {
      title: 'Apparel Pattern Service, Pattern Grading Rules',
      url: 'https://apparelpatternservice.com/blog/grading-rules-and-size-charts',
    },
    {
      title: 'TexIA, How to Calculate Grade Increments',
      url: 'https://tex-ia.com/en/learn/pattern-grading/how-to-calculate-grade-increments',
    },
  ],
  inputs: {
    units: unitsInput('imperial', 'in', 'cm'),
    sizes: f.list({
      label: 'Sizes, smallest first',
      of: f.text({ label: 'Size', maxLength: 12 }),
      min: 2,
      max: 20,
    }),
    base: f.text({
      label: 'Base size',
      maxLength: 12,
      help: 'The size your measurements are for.',
    }),
    rules: f.table({
      label: 'Measurements and grade rules',
      min: 1,
      max: 20,
      help: 'Split across is how many pattern sections share a step, such as 4 for a girth on a quarter piece. A blank step above the break keeps the same step.',
      columns: {
        name: f.text({ label: 'Measurement', maxLength: 40 }),
        value: u.len('In base size', [0.1, 200], [0.2, 500]),
        step: u.len('Step per size', [-20, 20], [-50, 50]),
        upper: f.optional(
          u.len('Step above break', [-20, 20], [-50, 50], {
            help: 'Blank keeps the same step.',
          }),
        ),
        split: f.integer({
          label: 'Split across',
          min: 1,
          max: 16,
          default: 1,
          help: 'How many pattern sections share the step. Use 4 for a girth on a quarter piece.',
        }),
      },
    }),
    breakAt: f.optional(
      f.text({
        label: 'Break size',
        maxLength: 12,
        help: 'Optional. Steps going up from this size use the step above the break.',
      }),
    ),
  },
  outputs: {
    graded: f.table({
      label: 'Graded measurements',
      max: 400,
      columns: {
        measurement: f.text({ label: 'Measurement' }),
        size: f.text({ label: 'Size' }),
        value: u.lenOut('Value'),
        change: u.lenOut('Change'),
        perPiece: u.lenOut('Per piece'),
      },
    }),
  },
  compute: ({ sizes, base, rules, breakAt }) => {
    const names = sizes.map((s) => s.trim());
    check(names.every(Boolean), 'Give every size a name.', 'sizes');
    const keys = names.map((s) => s.toLowerCase());
    check(new Set(keys).size === keys.length, 'Each size needs a different name.', 'sizes');
    const find = (s: string, field: string) => {
      const at = keys.indexOf(s.trim().toLowerCase());
      check(at >= 0, `"${s.trim()}" is not in the list of sizes.`, field);
      return at;
    };
    const b = find(base, 'base');
    const brk = breakAt?.trim() ? find(breakAt, 'breakAt') : null;
    if (brk !== null) {
      check(brk < names.length - 1, 'The break must come before the largest size.', 'breakAt');
      check(
        rules.some((r) => r.upper !== null),
        'Enter a step above the break for at least one measurement.',
        'rules',
      );
    } else
      check(
        rules.every((r) => r.upper === null),
        'Enter the break size, or clear the steps above the break.',
        'breakAt',
      );

    const graded: {
      measurement: string;
      size: string;
      value: number;
      change: number;
      perPiece: number;
    }[] = [];
    rules.forEach((r, n) => {
      const name = r.name.trim() || `Measurement ${n + 1}`;
      const stepAt = (i: number) =>
        brk !== null && i >= brk && r.upper !== null ? r.upper : r.step;
      const change = names.map(() => 0);
      for (let i = b + 1; i < names.length; i++) change[i] = change[i - 1] + stepAt(i - 1);
      for (let i = b - 1; i >= 0; i--) change[i] = change[i + 1] - stepAt(i);
      names.forEach((size, i) => {
        const value = r.value + change[i];
        check(value > 1e-9, `${name} drops to zero or below in size ${size}.`, 'rules');
        graded.push({
          measurement: name,
          size,
          value,
          change: change[i],
          perPiece: change[i] / r.split,
        });
      });
    });
    return { graded };
  },
  examples: [
    {
      title: 'Bodice from XS to XL',
      inputs: {
        sizes: ['XS', 'S', 'M', 'L', 'XL'],
        base: 'M',
        rules: [
          { name: 'Bust', value: 38, step: 2, split: 4 },
          { name: 'Waist', value: 30, step: 2, split: 4 },
          { name: 'Back length', value: 16.5, step: 0.25 },
        ],
      },
      outputs: {
        graded: [
          { measurement: 'Bust', size: 'XS', value: 34.0, change: -4.0, perPiece: -1.0 },
          { measurement: 'Bust', size: 'S', value: 36.0, change: -2.0, perPiece: -0.5 },
          { measurement: 'Bust', size: 'M', value: 38.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Bust', size: 'L', value: 40.0, change: 2.0, perPiece: 0.5 },
          { measurement: 'Bust', size: 'XL', value: 42.0, change: 4.0, perPiece: 1.0 },
          { measurement: 'Waist', size: 'XS', value: 26.0, change: -4.0, perPiece: -1.0 },
          { measurement: 'Waist', size: 'S', value: 28.0, change: -2.0, perPiece: -0.5 },
          { measurement: 'Waist', size: 'M', value: 30.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Waist', size: 'L', value: 32.0, change: 2.0, perPiece: 0.5 },
          { measurement: 'Waist', size: 'XL', value: 34.0, change: 4.0, perPiece: 1.0 },
          { measurement: 'Back length', size: 'XS', value: 16.0, change: -0.5, perPiece: -0.5 },
          { measurement: 'Back length', size: 'S', value: 16.25, change: -0.25, perPiece: -0.25 },
          { measurement: 'Back length', size: 'M', value: 16.5, change: 0.0, perPiece: 0.0 },
          { measurement: 'Back length', size: 'L', value: 16.75, change: 0.25, perPiece: 0.25 },
          { measurement: 'Back length', size: 'XL', value: 17.0, change: 0.5, perPiece: 0.5 },
        ],
      },
    },
    {
      title: 'Larger steps above size 16',
      inputs: {
        sizes: ['12', '14', '16', '18', '20'],
        base: '14',
        rules: [
          { name: 'Hip', value: 41, step: 2, upper: 3, split: 4 },
          { name: 'Inseam', value: 30, step: 0 },
        ],
        breakAt: '16',
      },
      outputs: {
        graded: [
          { measurement: 'Hip', size: '12', value: 39.0, change: -2.0, perPiece: -0.5 },
          { measurement: 'Hip', size: '14', value: 41.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Hip', size: '16', value: 43.0, change: 2.0, perPiece: 0.5 },
          { measurement: 'Hip', size: '18', value: 46.0, change: 5.0, perPiece: 1.25 },
          { measurement: 'Hip', size: '20', value: 49.0, change: 8.0, perPiece: 2.0 },
          { measurement: 'Inseam', size: '12', value: 30.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Inseam', size: '14', value: 30.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Inseam', size: '16', value: 30.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Inseam', size: '18', value: 30.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Inseam', size: '20', value: 30.0, change: 0.0, perPiece: 0.0 },
        ],
      },
    },
    {
      title: 'Metric chart with a break',
      inputs: {
        units: 'metric',
        sizes: ['S', 'M', 'L', 'XL', 'XXL'],
        base: 'M',
        rules: [
          { name: 'Bust', value: 92, step: 4, upper: 6, split: 4 },
          { name: 'Shoulder', value: 38, step: 1, split: 2 },
        ],
        breakAt: 'XL',
      },
      outputs: {
        graded: [
          { measurement: 'Bust', size: 'S', value: 88.0, change: -4.0, perPiece: -1.0 },
          { measurement: 'Bust', size: 'M', value: 92.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Bust', size: 'L', value: 96.0, change: 4.0, perPiece: 1.0 },
          { measurement: 'Bust', size: 'XL', value: 100.0, change: 8.0, perPiece: 2.0 },
          { measurement: 'Bust', size: 'XXL', value: 106.0, change: 14.0, perPiece: 3.5 },
          { measurement: 'Shoulder', size: 'S', value: 37.0, change: -1.0, perPiece: -0.5 },
          { measurement: 'Shoulder', size: 'M', value: 38.0, change: 0.0, perPiece: 0.0 },
          { measurement: 'Shoulder', size: 'L', value: 39.0, change: 1.0, perPiece: 0.5 },
          { measurement: 'Shoulder', size: 'XL', value: 40.0, change: 2.0, perPiece: 1.0 },
          { measurement: 'Shoulder', size: 'XXL', value: 41.0, change: 3.0, perPiece: 1.5 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { sizes: ['S', 'M'], base: 'L', rules: [{ name: 'Bust', value: 36, step: 2 }] },
      message: 'not in the list',
    },
    {
      inputs: {
        sizes: ['S', 'M'],
        base: 'S',
        rules: [{ name: 'Bust', value: 36, step: 2, upper: 3 }],
      },
      message: 'break size',
    },
  ],
});
