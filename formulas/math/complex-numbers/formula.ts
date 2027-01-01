import { check, defineFormula, degrees, f, radians } from 'formulast';
import { clean, complex, finite, out, show } from '../_shared/num';

type C = [number, number];
const LIM = 1e50;
const forms = { rect: 'Rectangular (a + bi)', polar: 'Polar (r ∠ θ)' };

const abs = ([a, b]: C) => Math.hypot(a, b);
const arg = ([a, b]: C) => Math.atan2(b, a);
function polar(r: number, t: number): C {
  // Snap results that land on an axis.
  return [clean(r * Math.cos(t), r), clean(r * Math.sin(t), r)];
}
const mul = ([a, b]: C, [c, d]: C): C => [a * c - b * d, a * d + b * c];
function div([a, b]: C, [c, d]: C): C {
  check(c !== 0 || d !== 0, 'Can’t divide by zero.', 'c');
  if (Math.abs(c) >= Math.abs(d)) {
    const r = d / c;
    const den = c + d * r;
    return [(a + b * r) / den, (b - a * r) / den];
  }
  const r = c / d;
  const den = c * r + d;
  return [(a * r + b) / den, (b * r - a) / den];
}
function pow(z: C, w: C): C {
  if (abs(z) === 0) {
    check(w[0] > 0, 'Zero can only be raised to a power with a positive real part.', 'c');
    return [0, 0];
  }
  if (w[1] === 0 && Number.isInteger(w[0]) && Math.abs(w[0]) <= 1e6) {
    let r: C = [1, 0];
    let b = z;
    for (let e = Math.abs(w[0]); e > 0; e = Math.floor(e / 2)) {
      if (e % 2) r = mul(r, b);
      if (e > 1) b = mul(b, b);
    }
    return w[0] < 0 ? div([1, 0], r) : r;
  }
  const [u, v] = mul(w, [Math.log(abs(z)), arg(z)]);
  return polar(Math.exp(u), v);
}
function sqrt([a, b]: C): C {
  const r = abs([a, b]);
  if (r === 0) return [0, 0];
  const t = Math.sqrt((r + Math.abs(a)) / 2);
  if (a >= 0) return [t, b / (2 * t)];
  return [Math.abs(b) / (2 * t), b < 0 ? -t : t];
}
const tidy = ([a, b]: C, snap = false): C => {
  const r = finite(abs([finite(a), finite(b)]));
  return snap ? [clean(a, r) || 0, clean(b, r) || 0] : [a || 0, b || 0];
};

const two = ['add', 'subtract', 'multiply', 'divide', 'power'];

export default defineFormula({
  title: 'Complex numbers',
  summary:
    'Adds, multiplies, divides, and raises complex numbers to powers, in rectangular and polar form.',
  about:
    'Enter each number as real and imaginary parts or as a magnitude and angle. The result comes back in both forms, with the angle in the range (−180°, 180°]. Powers, logarithms, and square roots use the principal value. The nth roots option lists all n roots equally spaced around a circle. Whole-number powers are computed by repeated multiplication, so results such as i² come out exact.',
  tags: [
    'complex numbers',
    'imaginary numbers',
    'polar form',
    'rectangular form',
    'phasor',
    'de moivre',
    'roots of unity',
    'argument and modulus',
    'conjugate',
    'how to divide complex numbers',
  ],
  equation:
    'z = a + bi = r(cos θ + i sin θ)\nr = √(a² + b²); θ = atan2(b, a)\n(a + bi)(c + di) = (ac − bd) + (ad + bc)i\nzʷ = e^(w ln z)\nkth of n roots = r^(1/n) ∠ (θ + 360°k) ÷ n',
  sources: [
    {
      title: 'OpenStax Precalculus 2e, 8.5 Polar Form of Complex Numbers',
      url: 'https://openstax.org/books/precalculus-2e/pages/8-5-polar-form-of-complex-numbers',
    },
  ],
  inputs: {
    operation: f.choice({
      label: 'Operation',
      default: 'multiply',
      options: {
        add: 'z + w',
        subtract: 'z − w',
        multiply: 'z × w',
        divide: 'z ÷ w',
        power: 'z raised to w',
        convert: 'Convert z between forms',
        roots: 'All nth roots of z',
        sqrt: 'Square root of z',
        conjugate: 'Conjugate of z',
        reciprocal: '1 ÷ z',
        exp: 'eᶻ',
        log: 'Natural log of z',
      },
    }),
    formZ: f.choice({ label: 'Form of z', default: 'rect', options: forms }),
    a: f.number({
      label: 'Real part of z',
      min: -LIM,
      max: LIM,
      follows: { formZ: { polar: { label: 'Magnitude of z', min: 0 } } },
    }),
    b: f.number({
      label: 'Imaginary part of z',
      min: -LIM,
      max: LIM,
      follows: { formZ: { polar: { label: 'Angle of z', min: -1e6, max: 1e6 } } },
    }),
    formW: f.choice({
      label: 'Form of w',
      default: 'rect',
      options: forms,
      when: { operation: two },
    }),
    c: f.optional(
      f.number({
        label: 'Real part of w',
        min: -LIM,
        max: LIM,
        when: { operation: two },
        follows: { formW: { polar: { label: 'Magnitude of w', min: 0 } } },
      }),
    ),
    d: f.optional(
      f.number({
        label: 'Imaginary part of w',
        min: -LIM,
        max: LIM,
        when: { operation: two },
        follows: { formW: { polar: { label: 'Angle of w', min: -1e6, max: 1e6 } } },
      }),
    ),
    n: f.integer({
      label: 'Number of roots (n)',
      min: 2,
      max: 50,
      default: 3,
      when: { operation: 'roots' },
    }),
    units: f.choice({
      label: 'Angle unit',
      default: 'deg',
      options: { deg: 'Degrees', rad: 'Radians' },
    }),
  },
  outputs: {
    result: f.text({
      label: 'Result',
      follows: { operation: { roots: { label: 'Principal root' } } },
    }),
    polarForm: f.text({ label: 'Polar form' }),
    real: out('Real part'),
    imaginary: out('Imaginary part'),
    magnitude: out('Magnitude (r)'),
    angle: f.number({
      label: 'Angle (θ)',
      unit: '°',
      follows: { units: { rad: { unit: 'rad' } } },
    }),
    roots: f.table({
      label: 'All roots',
      columns: {
        k: f.integer({ label: 'k' }),
        root: f.text({ label: 'Root' }),
        angle: f.number({
          label: 'Angle',
          unit: '°',
          follows: { units: { rad: { unit: 'rad' } } },
        }),
      },
    }),
  },
  compute: (i) => {
    const deg = i.units === 'deg';
    const read = (fm: string, a: number, b: number): C => {
      if (fm === 'rect') return [a, b];
      if (!deg) return polar(a, b);
      const t = ((b % 360) + 360) % 360;
      if (t % 90 === 0)
        return (
          [
            [a, 0],
            [0, a],
            [-a, 0],
            [0, -a],
          ] as C[]
        )[t / 90];
      return polar(a, radians(t));
    };
    const angleOf = (z: C) => {
      const t = abs(z) === 0 ? 0 : arg([z[0] || 0, z[1] || 0]);
      return (deg ? degrees(t) : t) || 0;
    };
    const z = read(i.formZ, i.a, i.b);
    let w: C = [0, 0];
    if (two.includes(i.operation)) {
      check(i.c !== null, 'Enter the second number, w.', 'c');
      check(i.d !== null, 'Enter both parts of w.', 'd');
      w = read(i.formW, i.c, i.d);
    }
    let r: C;
    const roots: { k: number; root: string; angle: number }[] = [];
    switch (i.operation) {
      case 'add':
        r = [z[0] + w[0], z[1] + w[1]];
        break;
      case 'subtract':
        r = [z[0] - w[0], z[1] - w[1]];
        break;
      case 'multiply':
        r = mul(z, w);
        break;
      case 'divide':
        r = div(z, w);
        break;
      case 'power':
        r = pow(z, w);
        break;
      case 'convert':
        r = z;
        break;
      case 'sqrt':
        r = sqrt(z);
        break;
      case 'conjugate':
        r = [z[0], -z[1]];
        break;
      case 'reciprocal':
        check(abs(z) > 0, 'Zero has no reciprocal.', 'a');
        r = div([1, 0], z);
        break;
      case 'exp':
        r = polar(Math.exp(z[0]), z[1]);
        break;
      case 'log':
        check(abs(z) > 0, 'The logarithm of zero is undefined.', 'a');
        r = [Math.log(abs(z)), arg(z)];
        break;
      default: {
        const m = abs(z) ** (1 / i.n);
        for (let k = 0; k < i.n; k++) {
          const v = tidy(polar(m, (arg(z) + 2 * Math.PI * k) / i.n));
          roots.push({ k, root: complex(...v), angle: angleOf(v) });
        }
        r = polar(m, arg(z) / i.n);
      }
    }
    const v = tidy(r, i.formZ === 'polar' || i.formW === 'polar');
    const angle = angleOf(v);
    return {
      result: complex(...v),
      polarForm: `${show(abs(v))} ∠ ${show(angle)}${deg ? '°' : ' rad'}`,
      real: v[0],
      imaginary: v[1],
      magnitude: abs(v),
      angle,
      roots,
    };
  },
  examples: [
    {
      title: 'Multiplying (3 + 2i)(1 − 4i)',
      inputs: { a: 3, b: 2, c: 1, d: -4 },
      outputs: { result: '11 - 10i', real: 11, imaginary: -10 },
    },
    {
      title: 'Adding',
      inputs: { operation: 'add', a: 3, b: 2, c: 1, d: 2 },
      outputs: { result: '4 + 4i', angle: 45 },
    },
    {
      title: 'Subtracting',
      inputs: { operation: 'subtract', a: 5, b: 1, c: 2, d: -3 },
      outputs: { result: '3 + 4i', magnitude: 5 },
    },
    {
      title: 'Dividing',
      inputs: { operation: 'divide', a: 4, b: 2, c: 1, d: -1 },
      outputs: { result: '1 + 3i' },
    },
    {
      title: 'i to the power i',
      inputs: { operation: 'power', a: 0, b: 1, c: 0, d: 1 },
      outputs: { real: 0.2078795764, imaginary: 0 },
    },
    {
      title: 'Cube roots of 8',
      inputs: { operation: 'roots', a: 8, b: 0, n: 3 },
      outputs: { result: '2', roots: [{ angle: 0 }, { angle: 120 }, { angle: -120 }] },
    },
    {
      title: 'Polar to rectangular',
      inputs: { operation: 'convert', formZ: 'polar', a: 10, b: 30 },
      outputs: { real: 8.660254038, imaginary: 5 },
    },
    {
      title: 'Euler’s identity',
      inputs: { operation: 'exp', a: 0, b: Math.PI, units: 'rad' },
      outputs: { result: '-1' },
    },
    {
      title: 'Two phasors',
      inputs: { operation: 'multiply', formZ: 'polar', a: 4, b: 20, formW: 'polar', c: 3, d: 70 },
      outputs: { result: '12i', angle: 90 },
    },
    {
      title: 'Square root of −4',
      inputs: { operation: 'sqrt', a: -4, b: 0 },
      outputs: { result: '2i' },
    },
  ],
  refusals: [
    { inputs: { operation: 'divide', a: 1, b: 1, c: 0, d: 0 }, message: 'divide by zero' },
  ],
});
