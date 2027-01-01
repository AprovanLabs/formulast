/** NPV of flows at log-growth g = ln(1 + r). */
export function npvAt(flows: number[], g: number): number {
  const step = Math.exp(-g);
  let d = 1;
  let t = 0;
  for (let i = 0; i < flows.length; i++) {
    t += flows[i] * d;
    d *= step;
  }
  return t;
}

/** The slope of NPV with respect to g. */
function slopeAt(flows: number[], g: number): number {
  const step = Math.exp(-g);
  let d = step;
  let t = 0;
  for (let i = 1; i < flows.length; i++) {
    t -= i * flows[i] * d;
    d *= step;
  }
  return t;
}

/** The combined size of the discounted flows, which sets the scale of rounding error. */
function scaleAt(flows: number[], g: number): number {
  const step = Math.exp(-g);
  let d = 1;
  let t = 0;
  for (let i = 0; i < flows.length; i++) {
    t += Math.abs(flows[i]) * d;
    d *= step;
  }
  return t;
}

/** How often the nonzero flows change sign, which caps the number of IRRs. */
function signChanges(flows: number[]): number {
  let n = 0;
  let last = 0;
  for (const x of flows) {
    if (x === 0) continue;
    if (x * last < 0) n++;
    last = x;
  }
  return n;
}

/** Illinois false position, which converges quickly and stays bracketed. */
function refine(
  fn: (flows: number[], g: number) => number,
  flows: number[],
  a: number,
  fa: number,
  b: number,
  fb: number,
): number {
  let side = 0;
  let c = a;
  for (let i = 0; i < 100; i++) {
    c = (a * fb - b * fa) / (fb - fa);
    if (!(c > Math.min(a, b) && c < Math.max(a, b))) c = (a + b) / 2;
    if (Math.abs(b - a) < 1e-13) break;
    const fc = fn(flows, c);
    if (fc === 0) return c;
    if (fc * fb > 0) {
      if (side === -1) fa /= 2;
      side = -1;
    } else {
      a = b;
      fa = fb;
      if (side === 1) fa /= 2;
      side = 1;
    }
    b = c;
    fb = fc;
  }
  return c;
}

/** Every rate between −99% and 10,000% per period at which NPV reaches zero. */
export function irrs(flows: number[]): number[] {
  const lo = Math.log(0.01);
  const hi = Math.log(101);
  const N = 240;
  const roots: number[] = [];
  const add = (g: number) => roots.push(Math.expm1(g));
  const several = signChanges(flows) > 1;
  let a = lo;
  let fa = npvAt(flows, a);
  let sa = several ? slopeAt(flows, a) : 0;
  if (fa === 0) add(a);
  for (let i = 1; i <= N && roots.length < 5; i++) {
    const b = lo + ((hi - lo) * i) / N;
    const fb = npvAt(flows, b);
    const sb = several ? slopeAt(flows, b) : 0;
    if (fb === 0) add(b);
    else if (fa !== 0 && fa < 0 !== fb < 0) add(refine(npvAt, flows, a, fa, b, fb));
    else if (
      several &&
      fa !== 0 &&
      Number.isFinite(fa + fb + sa + sb) &&
      // NPV heads toward zero and turns back inside this step: a close pair of roots may hide here.
      sa < 0 !== fa < 0 &&
      sa !== 0 &&
      (sb === 0 || sb < 0 === fb < 0)
    ) {
      const m = sb === 0 ? b : refine(slopeAt, flows, a, sa, b, sb);
      const fm = npvAt(flows, m);
      if (Math.abs(fm) <= 1e-13 * scaleAt(flows, m)) add(m);
      else if (fm < 0 !== fa < 0) {
        add(refine(npvAt, flows, a, fa, m, fm));
        add(refine(npvAt, flows, m, fm, b, fb));
      }
    }
    a = b;
    fa = fb;
    sa = sb;
  }
  return roots;
}
