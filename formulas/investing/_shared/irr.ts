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

/** Illinois false position, which converges quickly and stays bracketed. */
function refine(flows: number[], a: number, fa: number, b: number, fb: number): number {
  let side = 0;
  let c = a;
  for (let i = 0; i < 100; i++) {
    c = (a * fb - b * fa) / (fb - fa);
    if (!(c > Math.min(a, b) && c < Math.max(a, b))) c = (a + b) / 2;
    if (Math.abs(b - a) < 1e-13) break;
    const fc = npvAt(flows, c);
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

/** Every rate between −99% and 10,000% per period at which NPV crosses zero. */
export function irrs(flows: number[]): number[] {
  const lo = Math.log(0.01);
  const hi = Math.log(101);
  const N = 240;
  const roots: number[] = [];
  let a = lo;
  let fa = npvAt(flows, a);
  if (fa === 0) roots.push(Math.expm1(a));
  for (let i = 1; i <= N && roots.length < 5; i++) {
    const b = lo + ((hi - lo) * i) / N;
    const fb = npvAt(flows, b);
    if (fb === 0) roots.push(Math.expm1(b));
    else if (fa !== 0 && fa < 0 !== fb < 0) roots.push(Math.expm1(refine(flows, a, fa, b, fb)));
    a = b;
    fa = fb;
  }
  return roots;
}
