import { check, defineFormula, f } from 'formulast';
import { contrast, cssName, hexOf, luminance, type Rgb, rootBlock } from '../_shared/w3-design-css';
import {
  away,
  fitChroma,
  GRAY,
  grade,
  labOf,
  ladder,
  oklch,
  parseColor,
  ratioText,
  stepNames,
  taper,
  toRgb,
  type V3,
  wrap,
} from './color';

const TARGETS = { large: 3, aa: 4.5, aaa: 7 };
const colorHelp = 'Hex, rgb(), or oklch(), such as #3b6fd8.';
const ratio = (label: string) => f.number({ label, decimals: 2 });

export default defineFormula({
  title: 'Color scale',
  summary: 'Builds an even scale of tints and shades from one color and checks their contrast.',
  about:
    'Spaces shades evenly in OKLCH lightness, which follows how light colors look. With even spacing every hue shares the same lightness steps, so a given step has similar contrast in each palette. Keeping your color puts it exactly on the nearest step and spaces each side evenly. Chroma peaks at your color’s lightness and fades toward white and black. Colors sRGB can’t show lose chroma at the same lightness and hue. Contrast follows WCAG 2 and is measured on the 8-bit hex values; pass or fail uses the unrounded ratio. The suggested shade is the one with the least contrast that still meets the target, the lighter one on a tie. Eleven shades are named 50 to 950, ten 50 to 900, and other counts in hundreds.',
  tags: [
    'color palette',
    'tints and shades',
    'oklch',
    'color ramp',
    'wcag contrast',
    'design tokens',
    'css variables',
    'how to make a color palette',
    'accessible colors',
    'colour scale',
  ],
  equation:
    'L(i) = lightest + (darkest − lightest) × i ÷ (n − 1)\nd = distance from your color’s lightness toward white (1) or black (−1)\nC = C₀ × (1 − d³) for tints, C₀ × (1 − d²)² for shades, then reduced to fit sRGB\ncontrast = (Y₁ + 0.05) ÷ (Y₂ + 0.05)',
  sources: [
    {
      title: 'Björn Ottosson, A perceptual color space for image processing (2020)',
      url: 'https://bottosson.github.io/posts/oklab/',
    },
    { title: 'W3C, CSS Color Module Level 4', url: 'https://www.w3.org/TR/css-color-4/' },
    {
      title: 'W3C, Understanding Success Criterion 1.4.3: Contrast (Minimum)',
      url: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
    },
  ],
  inputs: {
    color: f.text({ label: 'Color', maxLength: 80, help: colorHelp }),
    count: f.integer({ label: 'Shades', min: 3, max: 15, default: 11 }),
    spacing: f.choice({
      label: 'Spacing',
      options: { even: 'Even steps', keep: 'Keep my color' },
      default: 'even',
    }),
    target: f.choice({
      label: 'Contrast target',
      options: {
        large: '3:1, large text and icons',
        aa: '4.5:1, AA text',
        aaa: '7:1, AAA text',
      },
      default: 'aa',
    }),
    background: f.text({
      label: 'Background',
      maxLength: 80,
      default: '#ffffff',
      help: 'The color each shade is checked against.',
    }),
    name: f.text({ label: 'Palette name', maxLength: 30, default: 'brand' }),
    format: f.choice({
      label: 'CSS format',
      options: { hex: 'Hex', oklch: 'oklch()' },
      default: 'hex',
      advanced: true,
    }),
    naming: f.choice({
      label: 'Step names',
      options: { hundreds: 'Hundreds (100, 200)', plain: 'Plain (1, 2)' },
      default: 'hundreds',
      advanced: true,
    }),
    lightest: f.percent({
      label: 'Lightest step',
      min: 50,
      max: 100,
      default: 97,
      advanced: true,
      help: 'OKLCH lightness of the first shade.',
    }),
    darkest: f.percent({
      label: 'Darkest step',
      min: 0,
      max: 60,
      default: 25,
      advanced: true,
      help: 'OKLCH lightness of the last shade.',
    }),
    vividness: f.percent({
      label: 'Vividness',
      min: 0,
      max: 300,
      default: 100,
      advanced: true,
      help: 'Scales the chroma of generated shades. 0% gives grays.',
    }),
    shift: f.number({
      label: 'Hue shift',
      unit: '°',
      min: -120,
      max: 120,
      default: 0,
      advanced: true,
      help: 'Turns the hue toward the light end and the opposite way toward the dark end.',
    }),
  },
  outputs: {
    pick: f.text({
      label: 'Suggested shade',
      follows: {
        target: {
          large: { label: 'Suggested shade for 3:1' },
          aa: { label: 'Suggested shade for 4.5:1' },
          aaa: { label: 'Suggested shade for 7:1' },
        },
      },
    }),
    pickContrast: f.optional(ratio('Its contrast ratio')),
    passing: f.integer({ label: 'Shades that pass' }),
    nearest: f.text({
      label: 'Closest to your color',
      follows: { spacing: { keep: { label: 'Your color’s step' } } },
    }),
    gap: f.percent({
      label: 'Largest lightness step',
      decimals: 1,
      help: 'The biggest difference in OKLCH lightness between neighboring shades.',
    }),
    css: f.code({ label: 'CSS variables', syntax: 'css' }),
    scale: f.table({
      label: 'Shades',
      columns: {
        step: f.text({ label: 'Step' }),
        hex: f.text({ label: 'Hex' }),
        oklch: f.text({ label: 'OKLCH' }),
        onBackground: ratio('Contrast'),
        grade: f.text({ label: 'WCAG' }),
        passes: f.boolean({ label: 'Passes' }),
        onWhite: ratio('With white'),
        onBlack: ratio('With black'),
        ink: f.text({ label: 'Text on it' }),
        lightness: f.percent({ label: 'Lightness', decimals: 1 }),
        chroma: f.number({ label: 'Chroma', decimals: 3 }),
        hue: f.optional(f.number({ label: 'Hue', unit: '°', decimals: 0 })),
      },
    }),
    pairs: f.grid({
      label: 'Contrast between shades',
      labels: true,
      square: true,
      of: ratio('Contrast'),
    }),
    svg: f.code({ label: 'Swatch sheet', syntax: 'svg', maxLength: 50000 }),
    pickHex: f.hidden(f.optional(f.text({ label: 'Suggested hex' }))),
    pickStep: f.hidden(f.optional(f.text({ label: 'Suggested step' }))),
    goal: f.hidden(ratio('Target')),
    ground: f.hidden(f.text({ label: 'Background hex' })),
    limited: f.hidden(f.integer({ label: 'Shades limited by sRGB' })),
  },
  chart: [
    {
      type: 'bar',
      table: 'scale',
      title: 'Contrast against the background',
      x: 'step',
      y: ['onBackground'],
      lines: [{ y: 'goal', label: 'Target' }],
      open: true,
    },
    {
      type: 'heatmap',
      table: 'pairs',
      title: 'Contrast between shades',
      range: [1, 15],
    },
  ],
  compute: (i) => {
    check(
      i.lightest - i.darkest >= 10,
      'Keep the lightest step at least 10 points above the darkest.',
      'darkest',
    );
    const name = cssName(i.name, 'name');
    const base = parseColor(i.color, 'color');
    const ground = parseColor(i.background, 'background').rgb;
    const [L0, C0, h0] = base.lch;
    const goal = TARGETS[i.target];
    const keep = i.spacing === 'keep';
    const { levels, at } = ladder(
      i.count,
      i.lightest / 100,
      i.darkest / 100,
      keep ? L0 : undefined,
    );
    const names = stepNames(i.count, i.naming);
    const yb = luminance(ground);
    let limited = 0;

    const shades = levels.map((L, k) => {
      let rgb: Rgb;
      let lch: V3;
      if (k === at) ({ rgb, lch } = base);
      else {
        const d = away(L, L0);
        const h = wrap(h0 + i.shift * d);
        const want = Math.min(0.4, C0 * (i.vividness / 100) * taper(d));
        const c = fitChroma(L, want, h);
        if (c < want - 1e-3) limited++;
        lch = c < GRAY ? [L, 0, 0] : [L, c, h];
        rgb = toRgb(lch);
      }
      return { rgb, lch, y: luminance(rgb) };
    });

    const scale = shades.map(({ rgb, lch, y }, k) => {
      const r = contrast(y, yb);
      const [w, b] = [contrast(y, 1), contrast(y, 0)];
      return {
        step: names[k],
        hex: hexOf(rgb),
        oklch: oklch(lch),
        onBackground: r,
        grade: grade(r),
        passes: r >= goal,
        onWhite: w,
        onBlack: b,
        ink: w > b ? '#ffffff' : '#000000',
        lightness: lch[0] * 100,
        chroma: lch[1],
        hue: lch[1] ? lch[2] : null,
      };
    });

    const ok = scale.filter((s) => s.passes);
    const pick = ok.reduce<(typeof scale)[number] | null>(
      (best, s) => (!best || s.onBackground < best.onBackground ? s : best),
      null,
    );

    let near = at;
    if (near < 0) {
      const ref = labOf(base.rgb);
      const dist = shades.map(({ rgb }) => {
        const p = labOf(rgb);
        return Math.hypot(p[0] - ref[0], p[1] - ref[1], p[2] - ref[2]);
      });
      near = dist.indexOf(Math.min(...dist));
    }

    const per = Math.min(i.count, i.count > 12 ? 8 : 6);
    const [W, H, P] = [120, 132, 16];
    const width = per * W + 2 * P;
    const height = Math.ceil(i.count / per) * H + 2 * P;
    const cells = scale.map((s, k) => {
      const [x, y] = [P + (k % per) * W, P + Math.floor(k / per) * H];
      return `<rect x="${x}" y="${y}" width="${W - 8}" height="72" fill="${s.hex}"/><text x="${x + 10}" y="${y + 24}" fill="${s.ink}" font-weight="bold">${s.step}</text><text x="${x}" y="${y + 92}">${s.hex}</text><text x="${x}" y="${y + 110}" fill="#555555">${ratioText(s.onBackground)}</text>`;
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><title>${name} color scale</title><rect width="${width}" height="${height}" fill="#ffffff"/><g font-family="sans-serif" font-size="14" fill="#111111">${cells.join('')}</g></svg>`;

    return {
      pick: pick ? `${pick.step} · ${pick.hex}` : 'No shade passes',
      pickContrast: pick ? pick.onBackground : null,
      passing: ok.length,
      nearest: names[near],
      gap: Math.max(...levels.slice(1).map((L, k) => (levels[k] - L) * 100)),
      css: rootBlock(scale.map((s) => `--${name}-${s.step}: ${s[i.format]};`)),
      scale,
      pairs: {
        columns: names,
        labels: names,
        rows: shades.map((a) => shades.map((b) => contrast(a.y, b.y))),
      },
      svg,
      pickHex: pick ? pick.hex : null,
      pickStep: pick ? pick.step : null,
      goal,
      ground: hexOf(ground),
      limited,
    };
  },
  checks: {
    'Shades run from light to dark': (o) =>
      o.scale.every((s, k) => k === 0 || s.lightness < o.scale[k - 1].lightness),
    'The suggested shade passes': (o) =>
      o.pickContrast === null ? o.passing === 0 : o.pickContrast >= o.goal,
    'Black or white text always reaches 4.5:1': (o) =>
      o.scale.every((s) => Math.max(s.onWhite, s.onBlack) >= 4.5),
  },
  probes: [
    { color: '#ff00ff', count: 15, vividness: 300, shift: 120, lightest: 100, darkest: 0 },
    { color: '#000000', spacing: 'keep' },
    { color: '#ffffff', spacing: 'keep' },
    { color: 'oklch(0.7 0.4 200)' },
  ],
  examples: [
    {
      title: 'Brand blue',
      inputs: { color: '#3b6fd8' },
      outputs: {
        pick: '600 · #3467cf',
        pickContrast: 5.267,
        passing: 5,
        nearest: '600',
        gap: 7.2,
        scale: [
          { step: '50', hex: '#f0f5ff', onBlack: 19.21, grade: 'Fail', ink: '#000000' },
          { hex: '#ccdeff' },
          { hex: '#a8c7ff' },
          { hex: '#84aeff' },
          { hex: '#5f95ff' },
          { step: '500', hex: '#497ee8', onBackground: 3.8654, grade: 'AA large' },
          { lightness: 53.8, chroma: 0.1702, grade: 'AA', ink: '#ffffff' },
          { hex: '#2452b2', grade: 'AAA' },
          { hex: '#183f90' },
          { hex: '#102e6c' },
          { step: '950', hex: '#0b1f48', onWhite: 16.1068 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Keep an exact orange',
      inputs: {
        color: 'rgb(232, 89, 12)',
        count: 10,
        spacing: 'keep',
        target: 'large',
        shift: 30,
        name: 'ember',
      },
      outputs: {
        pick: '400 · #e8590c',
        pickContrast: 3.5803,
        passing: 6,
        nearest: '400',
        gap: 8.1465,
        scale: [
          { hex: '#fff3e6' },
          { lightness: 88.854 },
          {},
          {},
          { hex: '#e8590c', lightness: 64.414 },
          {},
          { hex: '#aa2a06' },
          {},
          {},
          { step: '900', hex: '#3e0e0f' },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'AAA text on a dark page',
      inputs: {
        color: '#2f9e44',
        count: 5,
        target: 'aaa',
        background: '#12161c',
        naming: 'plain',
        name: 'leaf',
      },
      outputs: {
        pick: '2 · #76d480',
        pickContrast: 9.9368,
        passing: 2,
        nearest: '3',
        css: ':root {\n  --leaf-1: #e7fce7;\n  --leaf-2: #76d480;\n  --leaf-3: #2c9c42;\n  --leaf-4: #00611d;\n  --leaf-5: #052a0c;\n}\n',
      },
      tolerance: 0.001,
    },
    {
      title: 'Grays too light for AAA',
      inputs: {
        color: 'oklch(60% 0 0)',
        count: 4,
        target: 'aaa',
        lightest: 90,
        darkest: 60,
        format: 'oklch',
        name: 'gray',
      },
      outputs: {
        pick: 'No shade passes',
        pickContrast: null,
        passing: 0,
        nearest: '400',
        css: ':root {\n  --gray-100: oklch(90% 0 0);\n  --gray-200: oklch(80% 0 0);\n  --gray-300: oklch(70% 0 0);\n  --gray-400: oklch(60% 0 0);\n}\n',
        scale: [{ hex: '#dedede', hue: null }, {}, { hex: '#9e9e9e' }, { hex: '#808080' }],
      },
    },
  ],
  refusals: [
    { inputs: { color: 'cornflower' }, message: 'Enter a color' },
    { inputs: { color: '#3b6fd8', lightest: 55, darkest: 50 }, message: '10 points' },
  ],
});
