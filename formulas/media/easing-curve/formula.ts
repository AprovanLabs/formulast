import { check, defineFormula, f } from 'formulast';
import { num } from '../_shared/w3-design-css';
import { type Curve, cssOf, ease, extent, presetOf, speed, timeTo, Y_MAX, Y_MIN } from './curve';

const x = (label: string) => f.number({ label, min: 0, max: 1, step: 0.01 });
const y = (label: string) => f.number({ label, min: Y_MIN, max: Y_MAX, step: 0.01 });
const tiny = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

export default defineFormula({
  title: 'Easing curve',
  summary: 'Shapes a cubic Bézier easing curve and gives its CSS and sampled values.',
  about:
    'A CSS cubic-bezier() curve maps elapsed time, left to right, to progress, bottom to top. The two control points pull the curve toward them. Time coordinates must stay between 0 and 1, while progress coordinates may go outside that range to overshoot the end or pull back before starting. Samples are evenly spaced in time, both ends included, and each is found by solving for the point on the curve at that time. Speed is relative to steady motion, so 2 means twice as fast, and is left blank where the curve is vertical. Halfway is the first moment progress reaches 50%. The named presets beyond the CSS keywords are common approximations of the Penner easing functions. The linear() export lists the same samples for tools that read stops.',
  tags: [
    'cubic bezier',
    'css easing',
    'transition timing function',
    'animation curve',
    'ease in out',
    'bezier curve',
    'how to make custom easing',
    'css',
    'design',
  ],
  equation:
    'x(t) = 3(1−t)²t·x1 + 3(1−t)t²·x2 + t³\ny(t) = 3(1−t)²t·y1 + 3(1−t)t²·y2 + t³\nprogress at time s = y(t) where x(t) = s',
  sources: [
    {
      title: 'W3C, CSS Easing Functions Level 1',
      url: 'https://www.w3.org/TR/css-easing-1/',
    },
    {
      title: 'W3C, CSS Easing Functions Level 2 (linear())',
      url: 'https://www.w3.org/TR/css-easing-2/',
    },
  ],
  layout: 'canvas',
  inputs: {
    x1: x('First point x'),
    y1: y('First point y'),
    x2: x('Second point x'),
    y2: y('Second point y'),
    duration: f.number({ label: 'Duration', unit: 'ms', min: 1, max: 600000, default: 400 }),
    at: f.percent({
      label: 'Inspect at',
      min: 0,
      max: 100,
      step: 1,
      default: 50,
    }),
    count: f.integer({
      label: 'Samples',
      min: 2,
      max: 201,
      default: 11,
    }),
    from: f.number({ label: 'Start value', min: -1e9, max: 1e9, default: 0, advanced: true }),
    to: f.number({ label: 'End value', min: -1e9, max: 1e9, default: 100, advanced: true }),
    property: f.text({
      label: 'CSS property',
      maxLength: 40,
      default: 'transform',
      advanced: true,
    }),
  },
  outputs: {
    bezier: f.text({ label: 'CSS easing' }),
    progress: f.percent({ label: 'Progress at inspected time', decimals: 1 }),
    value: f.number({ label: 'Value at inspected time', decimals: 2 }),
    rate: f.optional(
      f.number({
        label: 'Speed at inspected time',
        unit: '×',
        decimals: 2,
        help: 'Relative to steady, linear motion.',
      }),
    ),
    halfway: f.number({ label: 'Halfway after', unit: 'ms', decimals: 0 }),
    overshoot: f.percent({
      label: 'Overshoot',
      decimals: 1,
      help: 'How far progress goes past the end.',
    }),
    undershoot: f.percent({
      label: 'Pullback',
      decimals: 1,
      help: 'How far progress goes back before the start.',
    }),
    keyword: f.optional(f.text({ label: 'CSS keyword' })),
    css: f.code({ label: 'CSS', syntax: 'css' }),
    samples: f.table({
      label: 'Samples',
      max: 201,
      columns: {
        time: f.number({ label: 'Time', unit: 'ms', decimals: 1 }),
        elapsed: f.percent({ label: 'Elapsed', decimals: 1 }),
        eased: f.number({ label: 'Progress', decimals: 4 }),
        sampled: f.number({ label: 'Value', decimals: 2 }),
        velocity: f.optional(f.number({ label: 'Speed', unit: '×', decimals: 2 })),
      },
    }),
    linearStops: f.code({ label: 'Samples as CSS linear()', syntax: 'css' }),
    profile: f.hidden(
      f.table({
        label: 'Curve',
        columns: {
          elapsed: f.percent({ label: 'Elapsed', decimals: 0 }),
          eased: f.percent({ label: 'Progress', decimals: 1 }),
        },
      }),
    ),
  },
  chart: {
    type: 'line',
    table: 'profile',
    title: 'Progress over time',
    x: 'elapsed',
    y: ['eased'],
    xRange: [0, 100],
    lines: [{ y: 100, label: 'End' }],
    handles: [{ x: 'at', label: 'Inspected time' }],
  },
  compute: (i) => {
    const prop = i.property.trim().toLowerCase();
    check(
      /^(--)?-?[a-z][a-z0-9-]*$/.test(prop),
      'Enter one CSS property name, such as opacity or transform.',
      'property',
    );
    const c: Curve = [i.x1, i.y1, i.x2, i.y2];
    const bezier = cssOf(c);
    const val = (e: number) => i.from + (i.to - i.from) * e;
    const now = i.at / 100;
    const e = ease(c, now);
    const [lo, hi] = extent(c);
    const samples = Array.from({ length: i.count }, (_, k) => {
      const s = k / (i.count - 1);
      const p = ease(c, s);
      return {
        time: s * i.duration,
        elapsed: s * 100,
        eased: p,
        sampled: val(p),
        velocity: speed(c, s),
      };
    });
    const ms = `${num(i.duration, 3)}ms`;
    return {
      bezier,
      progress: e * 100,
      value: val(e),
      rate: speed(c, now),
      halfway: timeTo(c, 0.5) * i.duration,
      overshoot: tiny(hi - 1) * 100,
      undershoot: tiny(-lo) * 100,
      keyword: presetOf(c)?.css ?? null,
      css: `:root {\n  --ease-custom: ${bezier};\n}\n\n.animated {\n  transition: ${prop} ${ms} var(--ease-custom);\n}\n`,
      samples,
      linearStops: `linear(${samples.map((s) => num(s.eased, 4)).join(', ')})`,
      profile: Array.from({ length: 101 }, (_, k) => ({
        elapsed: k,
        eased: ease(c, k / 100) * 100,
      })),
    };
  },
  checks: {
    'Samples span the whole duration': (o, i) =>
      o.samples.length === i.count &&
      o.samples[0].eased === 0 &&
      o.samples[i.count - 1].eased === 1,
    'Samples stay inside the reported extent': (o) =>
      o.samples.every(
        (s) => s.eased <= 1 + o.overshoot / 100 + 1e-7 && s.eased >= -o.undershoot / 100 - 1e-7,
      ),
  },
  probes: [
    { x1: 1, y1: 0, x2: 0, y2: 1, count: 201 },
    { x1: 1, y1: 2, x2: 0, y2: -1, count: 201 },
    { x1: 0, y1: 2, x2: 1, y2: -1, count: 201, at: 0 },
  ],
  examples: [
    {
      title: 'Smooth in and out',
      inputs: { x1: 0.65, y1: 0, x2: 0.35, y2: 1, at: 30 },
      outputs: {
        bezier: 'cubic-bezier(0.65, 0, 0.35, 1)',
        progress: 11.238635,
        rate: 0.981662,
        halfway: 200,
        overshoot: 0,
      },
      tolerance: 1e-5,
    },
    {
      title: 'CSS ease',
      inputs: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1, duration: 1000, count: 5 },
      outputs: {
        keyword: 'ease',
        progress: 80.240339,
        halfway: 293.30067,
        samples: [
          { eased: 0 },
          { time: 250, eased: 0.408511 },
          { eased: 0.802403 },
          { eased: 0.960459 },
          { eased: 1 },
        ],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Overshoot and settle',
      inputs: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1, from: 200, to: 0 },
      outputs: { progress: 108.740067, value: -17.480134, overshoot: 9.780352, undershoot: 0 },
      tolerance: 1e-5,
    },
    {
      title: 'Pull back, then overshoot',
      inputs: { x1: 0.68, y1: -0.6, x2: 0.32, y2: 1.6, at: 20 },
      outputs: { progress: -10.461206, overshoot: 10.474316, undershoot: 10.474316 },
      tolerance: 1e-5,
    },
    {
      title: 'CSS ease-in',
      inputs: { x1: 0.42, y1: 0, x2: 1, y2: 1, duration: 1000 },
      outputs: { keyword: 'ease-in', progress: 31.535681, halfway: 657.5 },
      tolerance: 1e-5,
    },
    {
      title: 'Linear',
      inputs: { x1: 0, y1: 0, x2: 1, y2: 1, at: 25, count: 3 },
      outputs: {
        keyword: 'linear',
        progress: 25,
        rate: 1,
        linearStops: 'linear(0, 0.5, 1)',
      },
    },
  ],
  refusals: [
    { inputs: { x1: 1.5, y1: 0, x2: 1, y2: 1 }, message: 'at most 1' },
    {
      inputs: { x1: 0, y1: 0, x2: 1, y2: 1, property: 'color; x' },
      message: 'CSS property',
    },
  ],
});
