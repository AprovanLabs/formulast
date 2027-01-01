import { check, defineFormula, f } from 'formulast';
import { cosSin, maybe, ratio } from '../_shared/analytic';

const FNS = {
  sin: 'Sine (sin)',
  cos: 'Cosine (cos)',
  tan: 'Tangent (tan)',
  csc: 'Cosecant (csc)',
  sec: 'Secant (sec)',
  cot: 'Cotangent (cot)',
};

const S3 = '√3';
const S2 = '√2';
// Exact sin, cos, tan for reference angles 0, 30, 45, 60, 90.
const EXACT: Record<number, [string, string, string]> = {
  0: ['0', '1', '0'],
  30: ['1/2', `${S3}/2`, `${S3}/3`],
  45: [`${S2}/2`, `${S2}/2`, '1'],
  60: [`${S3}/2`, '1/2', S3],
  90: ['1', '0', 'undefined'],
};
const RECIP: Record<string, string> = {
  '0': 'undefined',
  '1': '1',
  '1/2': '2',
  [`${S3}/2`]: `2${S3}/3`,
  [`${S2}/2`]: S2,
  [`${S3}/3`]: S3,
  [S3]: `${S3}/3`,
  undefined: '0',
};
const signed = (s: string, v: number) => (v < 0 && s !== '0' && s !== 'undefined' ? `-${s}` : s);

const wrap360 = (d: number) => {
  const r = ((d % 360) + 360) % 360;
  return r >= 360 || 360 - r < 1e-12 ? 0 : r;
};
const piForm = (deg: number) => {
  const r = ratio(deg / 180);
  if (r.includes('.') || r.includes('e')) return null;
  const [n, d] = r.split('/');
  const top = n === '0' ? '0' : n === '1' ? 'π' : n === '-1' ? '-π' : `${n}π`;
  return d ? `${top}/${d}` : top;
};

export default defineFormula({
  title: 'Trigonometric functions',
  summary:
    'Gives all six trig functions for an angle, or finds the angles that produce a given ratio.',
  about:
    'Enter an angle in degrees, radians, or multiples of π to get sine, cosine, tangent, and their reciprocals, along with the coterminal angle, quadrant, and reference angle. Common angles also show exact values. To go the other way, pick a function and enter its value: the principal value is what a calculator’s inverse key returns, and the solutions list every angle in one full turn. Undefined results, such as the tangent of 90°, are left out.',
  tags: [
    'trigonometry',
    'sine cosine tangent',
    'unit circle',
    'reference angle',
    'arcsin arccos arctan',
    'inverse trig',
    'sec csc cot',
    'coterminal angle',
    'exact trig values',
    'what is the sine of an angle',
  ],
  equation:
    'tan θ = sin θ ÷ cos θ\ncsc θ = 1 ÷ sin θ; sec θ = 1 ÷ cos θ; cot θ = cos θ ÷ sin θ\n180° = π rad',
  sources: [
    {
      title: 'OpenStax Precalculus 2e, 5.2 Unit Circle: Sine and Cosine Functions',
      url: 'https://openstax.org/books/precalculus-2e/pages/5-2-unit-circle-sine-and-cosine-functions',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Find',
      default: 'forward',
      options: { forward: 'Functions of an angle', inverse: 'Angles for a ratio' },
    }),
    theta: f.optional(f.number({ label: 'Angle', min: -1e6, max: 1e6, when: { mode: 'forward' } })),
    units: f.choice({
      label: 'Angle unit',
      default: 'deg',
      options: { deg: 'Degrees', rad: 'Radians', pi: 'Multiples of π' },
    }),
    fn: f.choice({ label: 'Function', default: 'sin', options: FNS, when: { mode: 'inverse' } }),
    value: f.optional(
      f.number({
        label: 'Value of the function',
        min: -1e12,
        max: 1e12,
        when: { mode: 'inverse' },
      }),
    ),
  },
  headline: { mode: { forward: 'sin', inverse: 'principal' } },
  outputs: {
    principal: f.optional(
      f.number({
        label: 'Principal angle',
        unit: '°',
        follows: { units: { rad: { unit: 'rad' }, pi: { unit: '× π' } } },
      }),
    ),
    solutions: f.optional(f.text({ label: 'Solutions in one turn' })),
    first: f.optional(
      f.number({
        label: 'First solution',
        unit: '°',
        follows: { units: { rad: { unit: 'rad' }, pi: { unit: '× π' } } },
      }),
    ),
    second: f.optional(
      f.number({
        label: 'Second solution',
        unit: '°',
        follows: { units: { rad: { unit: 'rad' }, pi: { unit: '× π' } } },
      }),
    ),
    sin: maybe('sin'),
    cos: maybe('cos'),
    tan: maybe('tan'),
    csc: maybe('csc'),
    sec: maybe('sec'),
    cot: maybe('cot'),
    exact: f.optional(f.text({ label: 'Exact values' })),
    coterminal: f.optional(
      f.number({
        label: 'Coterminal angle',
        unit: '°',
        follows: { units: { rad: { unit: 'rad' }, pi: { unit: '× π' } } },
      }),
    ),
    reference: f.optional(
      f.number({
        label: 'Reference angle',
        unit: '°',
        follows: { units: { rad: { unit: 'rad' }, pi: { unit: '× π' } } },
      }),
    ),
    quadrant: f.optional(f.text({ label: 'Position' })),
    converted: f.optional(f.text({ label: 'In other units' })),
  },
  compute: ({ mode, theta, units, fn, value }) => {
    const conv = (d: number) =>
      (units === 'deg' ? d : units === 'rad' ? (d * Math.PI) / 180 : d / 180) || 0;
    const fmt = (d: number) =>
      units === 'deg'
        ? `${Number(d.toFixed(4))}°`
        : units === 'pi'
          ? (piForm(d) ?? `${Number((d / 180).toFixed(5))}π`)
          : `${Number(conv(d).toFixed(5))} rad`;
    const none = {
      principal: null,
      solutions: null,
      first: null,
      second: null,
      sin: null,
      cos: null,
      tan: null,
      csc: null,
      sec: null,
      cot: null,
      exact: null,
      coterminal: null,
      reference: null,
      quadrant: null,
      converted: null,
    };
    if (mode === 'inverse') {
      check(value !== null, 'Enter the value of the function.', 'value');
      const base = fn === 'csc' ? 'sin' : fn === 'sec' ? 'cos' : fn === 'cot' ? 'tan' : fn;
      const recip = base !== fn;
      if (base !== 'tan') {
        if (recip) check(Math.abs(value) >= 1, `${fn} is never between −1 and 1.`, 'value');
        else check(Math.abs(value) <= 1, `${fn} must be between −1 and 1.`, 'value');
      }
      const v = recip ? 1 / value : value;
      const deg = (r: number) => (r * 180) / Math.PI;
      let p: number;
      let other: number;
      if (base === 'sin') {
        p = deg(Math.asin(v));
        other = 180 - p;
      } else if (base === 'cos') {
        p = deg(Math.acos(v));
        other = 360 - p;
      } else {
        p = fn === 'cot' ? deg(Math.atan2(1, value)) : deg(Math.atan(v));
        other = p + 180;
      }
      const sols = [wrap360(p), wrap360(other)].sort((a, b) => a - b);
      const two = Math.abs(sols[1] - sols[0]) > 1e-9;
      return {
        ...none,
        principal: conv(p),
        solutions: two ? `${fmt(sols[0])} and ${fmt(sols[1])}` : fmt(sols[0]),
        first: conv(sols[0]),
        second: two ? conv(sols[1]) : null,
      };
    }
    check(theta !== null, 'Enter an angle.', 'theta');
    let d = units === 'deg' ? theta : units === 'pi' ? theta * 180 : (theta * 180) / Math.PI;
    let t = wrap360(d);
    let [c, s] = cosSin(t);
    if (units === 'rad') {
      // Treat values typed to double precision near an axis as on it.
      const k = Math.round(t / 90) * 90;
      if (Math.abs(t - k) < 1e-10) {
        t = wrap360(k);
        [c, s] = cosSin(t);
        if (Math.abs(d - Math.round(d / 90) * 90) < 1e-10) d = Math.round(d / 90) * 90;
      }
    }
    const ref = t <= 90 ? t : t <= 180 ? 180 - t : t <= 270 ? t - 180 : 360 - t;
    const axis = [
      'On the positive x-axis',
      'On the positive y-axis',
      'On the negative x-axis',
      'On the negative y-axis',
    ];
    const quadrant =
      t % 90 === 0 ? axis[t / 90] : `Quadrant ${['I', 'II', 'III', 'IV'][Math.floor(t / 90)]}`;
    const key = Object.keys(EXACT)
      .map(Number)
      .find((k) => Math.abs(k - ref) < 1e-9);
    let exact: string | null = null;
    if (key !== undefined) {
      const [es, ec, et] = EXACT[key];
      exact = `sin ${signed(es, s)}, cos ${signed(ec, c)}, tan ${signed(et, s * c)}, csc ${signed(RECIP[es], s)}, sec ${signed(RECIP[ec], c)}, cot ${signed(RECIP[et], s * c)}`;
    }
    const pf = piForm(d);
    const radText = `${Number(((d * Math.PI) / 180).toPrecision(8))} rad${pf && d !== 0 ? ` (${pf})` : ''}`;
    const degText = `${Number(d.toPrecision(10))}°`;
    return {
      ...none,
      sin: s,
      cos: c,
      tan: c === 0 ? null : s / c || 0,
      csc: s === 0 ? null : 1 / s,
      sec: c === 0 ? null : 1 / c,
      cot: s === 0 ? null : c / s || 0,
      exact,
      coterminal: conv(t),
      reference: conv(ref),
      quadrant,
      converted:
        units === 'deg'
          ? radText
          : units === 'rad'
            ? degText
            : `${degText} = ${Number(((d * Math.PI) / 180).toPrecision(8))} rad`,
    };
  },
  examples: [
    {
      title: '150 degrees',
      inputs: { theta: 150 },
      outputs: {
        sin: 0.5,
        cos: -0.8660254038,
        tan: -0.5773502692,
        reference: 30,
        quadrant: 'Quadrant II',
        csc: 2,
      },
    },
    {
      title: 'Tangent undefined at 90°',
      inputs: { theta: 90 },
      outputs: { sin: 1, cos: 0, tan: null, sec: null, cot: 0 },
    },
    {
      title: 'Negative angle beyond one turn',
      inputs: { theta: -405 },
      outputs: { coterminal: 315, reference: 45, sin: -Math.SQRT1_2, quadrant: 'Quadrant IV' },
    },
    {
      title: 'In radians',
      inputs: { theta: 1, units: 'rad' },
      outputs: { sin: 0.8414709848, cos: 0.5403023059, tan: 1.557407725, cot: 0.6420926159 },
    },
    {
      title: 'Five quarters of π',
      inputs: { theta: 1.25, units: 'pi' },
      outputs: { tan: 1, reference: 0.25, quadrant: 'Quadrant III' },
    },
    {
      title: 'Angles with sine 0.5',
      inputs: { mode: 'inverse', fn: 'sin', value: 0.5 },
      outputs: { principal: 30, first: 30, second: 150 },
    },
    {
      title: 'Angles with cosine −0.5',
      inputs: { mode: 'inverse', fn: 'cos', value: -0.5 },
      outputs: { principal: 120, first: 120, second: 240 },
    },
    {
      title: 'Angles with tangent −1',
      inputs: { mode: 'inverse', fn: 'tan', value: -1 },
      outputs: { principal: -45, first: 135, second: 315 },
    },
    {
      title: 'Angles with secant 2',
      inputs: { mode: 'inverse', fn: 'sec', value: 2, units: 'rad' },
      outputs: { principal: 1.047197551, second: 5.235987756 },
    },
  ],
  refusals: [{ inputs: { mode: 'inverse', fn: 'sin', value: 2 }, message: 'between −1 and 1' }],
});
