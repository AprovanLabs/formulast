import { seeded } from 'formulast';

export type Timing = 'start' | 'monthly' | 'end';

/** Mean and deviation of the log of a gross return whose plain mean is m and deviation s. */
export function lognormal(m: number, s: number) {
  const v = Math.log1p((s / (1 + m)) ** 2);
  return { mu: Math.log1p(m) - v / 2, sigma: Math.sqrt(v) };
}

/** What one unit withdrawn over a year costs at the year's end, given growth g. */
export function cost(g: number, t: Timing) {
  if (t === 'start') return g;
  if (t === 'end') return 1;
  const k = g ** (1 / 12);
  const k2 = k * k;
  const k3 = k2 * k;
  // (k + k² + … + k¹²) / 12
  return ((k + k2 + k3) * (1 + k3) * (1 + k3 * k3)) / 12;
}

/** Up to 1,000 paths, fewer for long horizons so the work stays bounded. */
export const trialsFor = (years: number) => Math.min(1000, Math.floor(300 / years) * 100);

function quantileOf(sorted: Float64Array, p: number) {
  const at = (sorted.length - 1) * p;
  const i = Math.floor(at);
  return i + 1 < sorted.length ? sorted[i] + (sorted[i + 1] - sorted[i]) * (at - i) : sorted[i];
}

export interface Plan {
  savings: number;
  spend: number;
  /** Other income in each simulated year. */
  income: number[];
  delay: number;
  mean: number;
  sd: number;
  fee: number;
  timing: Timing;
  trials: number;
  seed: number;
}

const P = [0.1, 0.25, 0.5, 0.75, 0.9];

export function simulate(p: Plan) {
  const { savings, spend, income, delay, timing, trials } = p;
  const years = income.length;
  const { mu, sigma } = lognormal(p.mean, p.sd);
  const keep = 1 - p.fee;
  const next = seeded(p.seed);
  const dust = 1e-9 * Math.max(savings, spend, 1);
  const bal = new Float64Array(trials).fill(savings);
  const dead = new Uint8Array(trials);
  // For the most each path could spend: value of savings plus income, and cost of 1 a year.
  const have = new Float64Array(trials).fill(savings);
  const owe = new Float64Array(trials);
  const most = new Float64Array(trials).fill(Infinity);
  const sorted = new Float64Array(trials);
  const grow = new Float64Array(trials).fill((1 + p.mean) * keep);
  const failed = new Array<number>(years).fill(0);
  const rows = [{ q: P.map(() => savings), alive: 1 }];
  let alive = trials;
  for (let y = 0; y < years; y++) {
    const inc = income[y];
    const net = spend - inc;
    if (sigma)
      // Box–Muller, keeping both draws of each pair.
      for (let i = 0; i < trials; i += 2) {
        const rad = sigma * Math.sqrt(-2 * Math.log(1 - next()));
        const th = 2 * Math.PI * next();
        grow[i] = Math.exp(mu + rad * Math.cos(th)) * keep;
        if (i + 1 < trials) grow[i + 1] = Math.exp(mu + rad * Math.sin(th)) * keep;
      }
    if (y < delay)
      for (let i = 0; i < trials; i++) {
        bal[i] *= grow[i];
        have[i] = bal[i];
      }
    else
      for (let i = 0; i < trials; i++) {
        const g = grow[i];
        const c = timing === 'start' ? g : timing === 'end' ? 1 : cost(g, timing);
        if (!dead[i]) {
          const b = bal[i] * g - net * c;
          if (b < -dust) {
            dead[i] = 1;
            bal[i] = 0;
            alive--;
            failed[y]++;
          } else bal[i] = b > dust ? b : 0;
        }
        const h = have[i] * g + inc * c;
        const o = owe[i] * g + c;
        have[i] = h;
        owe[i] = o;
        const cap = h / o;
        if (cap < most[i]) most[i] = cap;
      }
    sorted.set(bal);
    sorted.sort();
    rows.push({ q: P.map((q) => quantileOf(sorted, q)), alive: alive / trials });
  }
  most.sort();
  return { rows, alive, failed, most };
}
