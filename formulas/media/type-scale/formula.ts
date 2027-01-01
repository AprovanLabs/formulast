import { check, defineFormula, f, round } from 'formulast';

const RATIOS: Record<string, [string, number]> = {
  minorSecond: ['Minor second (1.067)', 1.067],
  majorSecond: ['Major second (1.125)', 1.125],
  minorThird: ['Minor third (1.2)', 1.2],
  majorThird: ['Major third (1.25)', 1.25],
  perfectFourth: ['Perfect fourth (1.333)', 4 / 3],
  augmentedFourth: ['Augmented fourth (1.414)', Math.SQRT2],
  perfectFifth: ['Perfect fifth (1.5)', 1.5],
  golden: ['Golden ratio (1.618)', 1.618],
};

export default defineFormula({
  title: 'What font sizes should my type scale use?',
  summary: 'Builds a modular scale of font sizes from a base size and a fixed ratio.',
  about:
    'A modular type scale multiplies the base text size by the same ratio at every step, which gives headings a consistent rhythm. Small ratios such as 1.125 or 1.2 suit dense interfaces and phones, while 1.333 and above give bolder contrast for editorial and marketing pages. The ratios borrow names from musical intervals. Sizes are given in pixels and rem for use in CSS.',
  tags: [
    'type scale',
    'modular scale',
    'typography',
    'font size',
    'golden ratio',
    'css',
    'rem',
    'design',
    'headings',
  ],
  equation: 'size at step n = base × ratioⁿ\nrem = px ÷ root font size',
  inputs: {
    base: f.number({ label: 'Base size', unit: 'px', min: 4, max: 200, default: 16 }),
    scale: f.choice({
      label: 'Ratio',
      default: 'majorThird',
      options: {
        ...Object.fromEntries(Object.entries(RATIOS).map(([k, r]) => [k, r[0]])),
        custom: 'Custom',
      } as Record<string, string>,
    }),
    customRatio: f.optional(
      f.number({
        label: 'Custom ratio',
        min: 1.01,
        max: 3,
        help: 'Used when the ratio is set to Custom.',
      }),
    ),
    above: f.integer({ label: 'Steps above base', min: 1, max: 10, default: 5 }),
    below: f.integer({ label: 'Steps below base', min: 0, max: 5, default: 2 }),
    root: f.number({
      label: 'Root font size',
      unit: 'px',
      min: 1,
      max: 100,
      default: 16,
      advanced: true,
    }),
  },
  outputs: {
    largest: f.number({ label: 'Largest size', unit: 'px', decimals: 1 }),
    smallest: f.number({ label: 'Smallest size', unit: 'px', decimals: 1 }),
    ratio: f.number({ label: 'Ratio used', decimals: 3 }),
    steps: f.table({
      label: 'Scale',
      columns: {
        step: f.integer({ label: 'Step' }),
        px: f.number({ label: 'Pixels', unit: 'px', decimals: 2 }),
        rem: f.number({ label: 'rem', decimals: 3 }),
      },
    }),
    css: f.text({ label: 'CSS variables', multiline: true }),
  },
  compute: ({ base, scale, customRatio, above, below, root }) => {
    check(scale !== 'custom' || customRatio !== null, 'Enter a custom ratio.', 'customRatio');
    const ratio = scale === 'custom' ? customRatio! : RATIOS[scale][1];
    const at = (n: number) => base * ratio ** n;
    const steps = [];
    for (let n = above; n >= -below; n--) steps.push({ step: n, px: at(n), rem: at(n) / root });
    return {
      largest: at(above),
      smallest: at(-below),
      ratio,
      steps,
      css: steps
        .map((s) => `--step-${s.step < 0 ? `n${-s.step}` : s.step}: ${round(s.rem, 3)}rem;`)
        .join('\n'),
    };
  },
  examples: [
    {
      title: 'Major third from 16 px',
      inputs: {},
      outputs: {
        largest: 48.828,
        smallest: 10.24,
        steps: [{ step: 5 }, {}, {}, {}, { px: 20, rem: 1.25 }, { px: 16 }, { px: 12.8 }, {}],
      },
      tolerance: 0.001,
    },
    {
      title: 'Perfect fifth',
      inputs: { base: 16, scale: 'perfectFifth', above: 2, below: 0 },
      outputs: { largest: 36, css: '--step-2: 2.25rem;\n--step-1: 1.5rem;\n--step-0: 1rem;' },
    },
    {
      title: 'Custom ratio',
      inputs: { base: 20, scale: 'custom', customRatio: 2, above: 3, below: 1, root: 10 },
      outputs: { largest: 160, smallest: 10 },
    },
  ],
  refusals: [{ inputs: { scale: 'custom' }, message: 'custom ratio' }],
});
