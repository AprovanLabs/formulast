import { clean, quadraticRoots } from '../_shared/num';

type Root = [number, number];

/**
 * Solves a x³ + b x² + c x + d = 0. The kind of roots follows from the discriminant of the
 * original coefficients. One real root is found on its own, and the other two come from the
 * quadratic left after dividing it out, which stays accurate when roots differ widely in size.
 */
export function solveCubic(a: number, b: number, c: number, d: number) {
  const F = (x: number) => ((a * x + b) * x + c) * x + d;
  const dF = (x: number) => (3 * a * x + 2 * b) * x + c;
  const size = (x: number) =>
    ((Math.abs(a * x) + Math.abs(b)) * Math.abs(x) + Math.abs(c)) * Math.abs(x) + Math.abs(d);
  const polish = (x: number) => {
    for (let i = 0; i < 8; i++) {
      const s = dF(x);
      if (s === 0) break;
      const next = x - F(x) / s;
      if (!(Math.abs(F(next)) < Math.abs(F(x)))) break;
      x = next;
    }
    return x;
  };

  const B = b / a;
  const C = c / a;
  const D = d / a;
  const shift = B / 3;
  const pScale = Math.max(Math.abs(C), (B * B) / 3);
  const p = clean(C - (B * B) / 3, pScale);
  const qScale = Math.max(Math.abs(D), Math.abs((B * C) / 3), (2 * Math.abs(B) ** 3) / 27);
  const q = clean((2 * B ** 3) / 27 - (B * C) / 3 + D, qScale);
  const terms = [
    18 * a * b * c * d,
    -4 * b ** 3 * d,
    b * b * c * c,
    -4 * a * c ** 3,
    -27 * a * a * d * d,
  ];
  let discriminant = clean(
    terms.reduce((s, t) => s + t, 0),
    Math.max(...terms.map(Math.abs)),
  );
  const xScale = Math.max(Math.abs(shift), Math.sqrt(Math.abs(p)), Math.cbrt(Math.abs(q)), 1e-300);
  const tidy = (x: number) => clean(x, xScale);
  const done = (real: number[], pair: Root[], nature: string) => ({
    real: real.sort((m, n) => m - n),
    pair,
    nature,
    discriminant,
    shift,
    q,
    qScale,
  });

  const crit = b * b - 3 * a * c;
  const turns = clean(crit, Math.max(b * b, Math.abs(3 * a * c))) > 0;
  const [t1, t2] = turns ? quadraticRoots(3 * a, 2 * b, c).map((r) => r[0]) : [0, 0];

  const repeated = () => {
    discriminant = 0;
    if (d === 0 && c === 0 && b !== 0) return done([-B, 0], [], 'Three real roots, two equal');
    if (!turns) return done([tidy(-shift)], [], 'One triple real root');
    // The double root sits on the turning point that touches the axis.
    const miss = (x: number) => Math.abs(F(x)) / (size(x) || 1);
    const near = miss(t1) <= miss(t2) ? t1 : t2;
    return done([d === 0 ? 0 : tidy(-B - 2 * near), tidy(near)], [], 'Three real roots, two equal');
  };
  if (discriminant === 0) return repeated();

  // A first estimate of the real root that stands apart from the other two.
  const half = q / 2;
  const third = p / 3;
  const disc = half * half + third ** 3;
  let r: number;
  if (d === 0 && discriminant < 0) r = 0;
  else if (disc > 0) {
    const u = Math.cbrt(-half - (half < 0 ? -1 : 1) * Math.sqrt(disc));
    r = u - third / u - shift;
  } else {
    const rad = 2 * Math.sqrt(Math.max(0, -third));
    const phi = rad ? Math.acos(Math.max(-1, Math.min(1, (3 * q) / (p * rad)))) / 3 : 0;
    r = rad * Math.cos(q > 0 ? phi - (2 * Math.PI) / 3 : phi) - shift;
  }
  r = polish(r);

  // Divide out (x − r), taking the constant term from whichever end is better conditioned.
  let s = b + a * r;
  let k = c + s * r;
  if (r !== 0 && d !== 0) {
    const back = -d / r;
    const mid = (back - c) / r;
    if (Math.abs(a * r) >= 0.5 * Math.abs(b) && Math.abs(back) < 0.5 * Math.abs(c)) {
      // r dominates, so work backward from the constant term.
      s = mid;
      k = back;
    } else if (Math.abs(s * r) > 0.5 * Math.abs(c)) k = back;
  }
  const roots = quadraticRoots(a, s, k);
  const complexPair = roots[0][1] !== 0;
  if (!complexPair && roots[0][0] === roots[1][0]) return repeated();
  if (complexPair !== discriminant < 0) return repeated();

  // Drop rounding dust, judging the pair against its own size.
  const local = Math.max(...roots.map(([re, im]) => Math.hypot(re, im)), 1e-300);
  const snap = (x: number) => clean(x, d === 0 ? xScale : local);
  if (complexPair) {
    const re = snap(roots[0][0]);
    return done(
      [r || 0],
      roots.map(([, im]) => [re, im] as Root),
      'One real and two complex roots',
    );
  }
  return done(
    [d === 0 ? tidy(r) : r, snap(polish(roots[0][0])), snap(polish(roots[1][0]))],
    [],
    'Three distinct real roots',
  );
}
