import { check, defineFormula, f } from 'formulast';
import { cssName, rootBlock } from '../_shared/w3-design-css';
import { clampCss, lineOf, shirt, sizeAt, spread } from './fluid';

const scale = { mode: 'scale' } as const;
const ratioHelp = '1.2 is common, 1.5 is bold.';
const px = (label: string) => f.number({ label, unit: 'px', decimals: 1 });

export default defineFormula({
  title: 'Fluid type scale',
  summary: 'Writes CSS clamp() font sizes that grow smoothly between a narrow and a wide screen.',
  about:
    'Builds one modular type scale for a narrow screen and another for a wide one, or takes your own pairs of sizes. Each size moves in a straight line between the two widths and holds steady outside them, written as a CSS clamp() with a fixed part plus a share of the viewport width. Sizes that shrink on wider screens work too. Values are rounded to four decimals. For accessibility, text should be able to reach 200% of its size. When the larger size is at most 2.5 times the smaller, 500% browser zoom can always get there; bigger jumps are flagged for testing. Sizes in px ignore the reader’s font setting, so prefer rem. With cqi units, set container-type on a parent element.',
  tags: [
    'fluid typography',
    'css clamp',
    'responsive font size',
    'clamp generator',
    'type scale',
    'typography',
    'how to make font size fluid',
    'css',
    'rem',
    'design',
  ],
  equation:
    'size at step n = base × ratioⁿ\nslope = (wide size − narrow size) ÷ (wide width − narrow width)\nintercept = narrow size − slope × narrow width\nclamp(min, intercept + slope × 100vw, max)',
  sources: [
    { title: 'Utopia, Fluid type scale calculator', url: 'https://utopia.fyi/type/calculator/' },
    {
      title: 'Maxwell Barvian, Addressing Accessibility Concerns With Using Fluid Type (2023)',
      url: 'https://www.smashingmagazine.com/2023/11/addressing-accessibility-concerns-fluid-type/',
    },
    {
      title: 'W3C, Understanding Success Criterion 1.4.4: Resize Text',
      url: 'https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Sizes from',
      options: { scale: 'Modular scale', custom: 'My own sizes' },
      default: 'scale',
    }),
    minWidth: f.number({ label: 'Narrow width', unit: 'px', min: 100, max: 5000, default: 360 }),
    maxWidth: f.number({ label: 'Wide width', unit: 'px', min: 100, max: 8000, default: 1240 }),
    minBase: f.number({ label: 'Base size, narrow', unit: 'px', min: 6, max: 100, when: scale }),
    minRatio: f.number({
      label: 'Ratio, narrow',
      min: 1,
      max: 2,
      step: 0.005,
      default: 1.2,
      when: scale,
      help: ratioHelp,
    }),
    maxBase: f.number({ label: 'Base size, wide', unit: 'px', min: 6, max: 100, when: scale }),
    maxRatio: f.number({
      label: 'Ratio, wide',
      min: 1,
      max: 2,
      step: 0.005,
      default: 1.25,
      when: scale,
    }),
    above: f.integer({ label: 'Steps above base', min: 0, max: 10, default: 5, when: scale }),
    below: f.integer({ label: 'Steps below base', min: 0, max: 5, default: 2, when: scale }),
    sizes: f.table({
      label: 'Sizes',
      min: 1,
      max: 16,
      when: { mode: 'custom' },
      columns: {
        name: f.text({ label: 'Name', maxLength: 30 }),
        narrow: f.number({ label: 'Narrow', unit: 'px', min: 1, max: 1000 }),
        wide: f.number({ label: 'Wide', unit: 'px', min: 1, max: 1000 }),
      },
    }),
    preview: f.number({
      label: 'Preview width',
      unit: 'px',
      min: 100,
      max: 8000,
      step: 10,
      default: 800,
    }),
    naming: f.choice({
      label: 'Names',
      options: { numbered: 'Numbered (step-1)', shirts: 'T-shirt (step-md)' },
      default: 'numbered',
      when: scale,
      advanced: true,
    }),
    prefix: f.text({
      label: 'Variable prefix',
      maxLength: 30,
      default: 'step',
      advanced: true,
      follows: { mode: { custom: { default: 'text' } } },
    }),
    unit: f.choice({
      label: 'Unit',
      options: { rem: 'rem', px: 'px' },
      default: 'rem',
      advanced: true,
    }),
    fluidUnit: f.choice({
      label: 'Fluid unit',
      options: { vw: 'vw (viewport width)', vi: 'vi (inline size)', cqi: 'cqi (container)' },
      default: 'vw',
      advanced: true,
    }),
    root: f.number({
      label: 'Root font size',
      unit: 'px',
      min: 4,
      max: 64,
      default: 16,
      when: { unit: 'rem' },
      advanced: true,
    }),
  },
  outputs: {
    lead: f.number({
      label: 'Base size at preview width',
      unit: 'px',
      decimals: 1,
      follows: { mode: { custom: { label: 'First size at preview width' } } },
    }),
    largest: px('Largest size'),
    smallest: px('Smallest size'),
    growth: f.number({
      label: 'Biggest jump',
      unit: '×',
      decimals: 2,
      help: 'The largest ratio of a step’s bigger size to its smaller one.',
    }),
    zoom: f.text({ label: 'Zoom to 200%' }),
    css: f.code({ label: 'CSS variables', syntax: 'css' }),
    scale: f.table({
      label: 'Scale',
      columns: {
        name: f.text({ label: 'Variable' }),
        narrow: px('Narrow'),
        now: px('Preview'),
        wide: px('Wide'),
        ratio: f.number({ label: 'Jump', unit: '×', decimals: 2 }),
        safe: f.boolean({ label: 'Zoom safe' }),
        slope: f.number({
          label: 'Slope',
          unit: 'vw',
          decimals: 3,
          follows: { fluidUnit: { cqi: { unit: 'cqi' }, vi: { unit: 'vi' } } },
        }),
        intercept: f.number({ label: 'Intercept', unit: 'px', decimals: 2 }),
        value: f.text({ label: 'CSS value' }),
      },
    }),
    curve: f.hidden(
      f.table({
        label: 'Sizes by width',
        columns: {
          width: f.number({ label: 'Width', unit: 'px', decimals: 0, grouping: false }),
          step: f.text({ label: 'Step' }),
          size: px('Size'),
        },
      }),
    ),
  },
  chart: {
    type: 'line',
    table: 'curve',
    title: 'Font size by width',
    x: 'width',
    y: ['size'],
    group: 'step',
    scale: 'fit',
    handles: [{ x: 'preview', at: 'lead', label: 'Preview width' }],
  },
  compute: (i) => {
    check(
      i.maxWidth >= i.minWidth + 10,
      'Make the wide width at least 10 px more than the narrow width.',
      'maxWidth',
    );
    const span = { w0: i.minWidth, w1: i.maxWidth };
    const prefix = cssName(i.prefix, 'prefix');
    const per = i.unit === 'rem' ? i.root : 1;

    let rows: { name: string; a: number; b: number }[];
    let main = 0;
    if (i.mode === 'custom') {
      const seen = new Set<string>();
      rows = i.sizes.map((s) => {
        const name = cssName(s.name, 'sizes');
        check(!seen.has(name), `Two sizes are named ${name}. Give each its own name.`, 'sizes');
        seen.add(name);
        return { name, a: s.narrow, b: s.wide };
      });
    } else {
      rows = [];
      for (let n = i.above; n >= -i.below; n--)
        rows.push({
          name: i.naming === 'shirts' ? shirt(n) : String(n),
          a: i.minBase * i.minRatio ** n,
          b: i.maxBase * i.maxRatio ** n,
        });
      main = i.above;
      const top = rows[0];
      check(
        Math.max(top.a, top.b) <= 2000,
        'The largest step passes 2000 px. Use fewer steps or a smaller ratio.',
        'above',
      );
      const low = rows[rows.length - 1];
      check(
        Math.min(low.a, low.b) >= 1,
        'The smallest step falls under 1 px. Use fewer steps below the base.',
        'below',
      );
    }

    const out = rows.map(({ name, a, b }) => {
      const ratio = Math.max(a, b) / Math.min(a, b);
      const { slope, intercept } = lineOf(a, b, span);
      return {
        name: `--${prefix}-${name}`,
        narrow: a,
        now: sizeAt(a, b, span, i.preview),
        wide: b,
        ratio,
        safe: ratio <= 2.5 + 1e-9,
        slope: slope * 100,
        intercept,
        value: clampCss(a, b, span, per, i.unit, i.fluidUnit),
      };
    });

    // Flat shoulders on both sides show where the sizes stop changing.
    const pad = (span.w1 - span.w0) * 0.15;
    const widths = [Math.max(100, span.w0 - pad), span.w0, span.w1, Math.min(8000, span.w1 + pad)];
    const curve = spread(rows.length, 8, main).flatMap((k) =>
      widths
        .filter((w, j) => j === 0 || w > widths[j - 1])
        .map((w) => ({
          width: w,
          step: rows[k].name,
          size: sizeAt(rows[k].a, rows[k].b, span, w),
        })),
    );

    const all = rows.flatMap((r) => [r.a, r.b]);
    const risky = out.filter((r) => !r.safe);
    return {
      lead: out[main].now,
      largest: Math.max(...all),
      smallest: Math.min(...all),
      growth: Math.max(...out.map((r) => r.ratio)),
      zoom: risky.length
        ? `Test ${risky.length === 1 ? risky[0].name : `${risky.length} sizes`}: over 2.5×`
        : 'All sizes within 2.5×',
      css: rootBlock(out.map((r) => `${r.name}: ${r.value};`)),
      scale: out,
      curve,
    };
  },
  checks: {
    'Preview sizes lie between the ends': (o) =>
      o.scale.every(
        (r) =>
          r.now >= Math.min(r.narrow, r.wide) - 1e-9 && r.now <= Math.max(r.narrow, r.wide) + 1e-9,
      ),
    'Each line meets both ends': (o, i) =>
      o.scale.every(
        (r) =>
          Math.abs(r.intercept + (r.slope / 100) * i.minWidth - r.narrow) <
            1e-6 * r.narrow + 1e-6 &&
          Math.abs(r.intercept + (r.slope / 100) * i.maxWidth - r.wide) < 1e-6 * r.wide + 1e-6,
      ),
  },
  examples: [
    {
      title: 'Phone to desktop',
      inputs: { minBase: 16, maxBase: 20 },
      outputs: {
        lead: 18,
        largest: 61.035156,
        smallest: 11.111111,
        growth: 1.533,
        scale: [
          { name: '--step-5', value: 'clamp(2.4883rem, 1.9457rem + 2.4116vw, 3.8147rem)' },
          {},
          {},
          {},
          {},
          { name: '--step-0', value: 'clamp(1rem, 0.8977rem + 0.4545vw, 1.25rem)' },
          { name: '--step--1' },
          { now: 11.955556 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Same body size everywhere',
      inputs: {
        minWidth: 400,
        maxWidth: 1200,
        minBase: 16,
        minRatio: 1.25,
        maxBase: 16,
        maxRatio: 1.5,
        above: 2,
        below: 0,
        naming: 'shirts',
      },
      outputs: {
        lead: 16,
        largest: 36,
        css: ':root {\n  --step-lg: clamp(1.5625rem, 1.2188rem + 1.375vw, 2.25rem);\n  --step-md: clamp(1.25rem, 1.125rem + 0.5vw, 1.5rem);\n  --step-base: 1rem;\n}\n',
      },
    },
    {
      title: 'Hand-picked sizes',
      inputs: {
        mode: 'custom',
        minWidth: 320,
        maxWidth: 1280,
        sizes: [
          { name: 'display', narrow: 36, wide: 108 },
          { name: 'heading', narrow: 32, wide: 64 },
          { name: 'body', narrow: 16, wide: 16 },
          { name: 'label', narrow: 15, wide: 12 },
        ],
      },
      outputs: {
        lead: 72,
        growth: 3,
        scale: [
          { name: '--text-display', safe: false },
          { now: 48, safe: true, value: 'clamp(2rem, 1.3333rem + 3.3333vw, 4rem)' },
          { value: '1rem' },
          { now: 13.5, value: 'clamp(0.75rem, 1rem - 0.3125vw, 0.9375rem)' },
        ],
      },
    },
    {
      title: 'Inline units on a 10 px root',
      inputs: {
        minWidth: 320,
        maxWidth: 1280,
        minBase: 16,
        maxBase: 40,
        above: 0,
        below: 0,
        root: 10,
        fluidUnit: 'vi',
      },
      // slope 24/960 = 0.025; intercept 16 − 8 = 8 px
      outputs: { lead: 28, scale: [{ value: 'clamp(1.6rem, 0.8rem + 2.5vi, 4rem)', safe: true }] },
    },
    {
      title: 'Shrinking sizes in a container',
      inputs: {
        minWidth: 320,
        maxWidth: 1280,
        minBase: 18,
        minRatio: 1.333,
        maxBase: 16,
        maxRatio: 1.2,
        above: 1,
        below: 0,
        preview: 560,
        unit: 'px',
        fluidUnit: 'cqi',
      },
      outputs: {
        lead: 17.5,
        scale: [
          { value: 'clamp(19.2px, 25.592px - 0.4994cqi, 23.994px)' },
          { value: 'clamp(16px, 18.6667px - 0.2083cqi, 18px)' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { minBase: 16, maxBase: 20, minWidth: 800, maxWidth: 600 }, message: 'wide width' },
    {
      inputs: {
        mode: 'custom',
        sizes: [
          { name: 'body', narrow: 16, wide: 18 },
          { name: 'Body', narrow: 14, wide: 15 },
        ],
      },
      message: 'Two sizes',
    },
  ],
});
