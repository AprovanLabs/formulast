import { check, defineFormula, f, steps } from 'formulast';
import { asked, need, textbook } from '../_shared/reactions';

const per = (u: string) => ({
  timeUnit: {
    min: { unit: `${u}min` },
    h: { unit: `${u}h` },
    d: { unit: `${u}d` },
    y: { unit: `${u}yr` },
  },
});
const t = per('');

export default defineFormula({
  title: 'Reaction kinetics',
  summary:
    'Follows a reactant’s concentration over time and finds its half-life for zero-, first-, and second-order reactions.',
  about:
    'Integrated rate laws describe how a reactant is used up at constant temperature. Give the rate constant or the half-life. Only first-order reactions, including radioactive decay, have a half-life that stays fixed; for the others it depends on the starting concentration. The rate constant is defined by −d[A]/dt = k·[A]ⁿ, and a zero-order reaction stops when the reactant runs out. Any concentration unit works if the rate constant uses the same one.',
  tags: [
    'half-life',
    'half life',
    'rate law',
    'integrated rate law',
    'first order',
    'second order',
    'zero order',
    'rate constant',
    'radioactive decay',
    'kinetics',
  ],
  equation:
    'zero order: [A] = [A]₀ − k·t, t½ = [A]₀ ÷ (2k)\nfirst order: [A] = [A]₀·e^(−k·t), t½ = ln 2 ÷ k\nsecond order: 1/[A] = 1/[A]₀ + k·t, t½ = 1 ÷ (k·[A]₀)',
  sources: [textbook('12-4-integrated-rate-laws', 'Integrated Rate Laws')],
  headline: { find: { time: 'elapsed', rate: 'rateConstant' } },
  inputs: {
    order: f.choice({
      label: 'Reaction order',
      default: 'first',
      options: { first: 'First order', zero: 'Zero order', second: 'Second order' },
    }),
    find: f.choice({
      label: 'Find',
      default: 'left',
      options: {
        left: 'Concentration after a time',
        time: 'Time to reach a concentration',
        rate: 'Rate constant from a measurement',
      },
    }),
    timeUnit: f.choice({
      label: 'Time unit',
      default: 's',
      options: { s: 'Seconds', min: 'Minutes', h: 'Hours', d: 'Days', y: 'Years' },
    }),
    initial: f.number({
      label: 'Starting concentration',
      min: 1e-15,
      max: 1e15,
      help: 'Usually mol/L. Any unit works, such as grams for radioactive decay.',
    }),
    given: f.choice({
      label: 'Rate given as',
      default: 'k',
      options: { k: 'Rate constant', half: 'Half-life' },
      when: { find: ['left', 'time'] },
    }),
    k: asked(
      'Rate constant k',
      undefined,
      1e-20,
      1e20,
      { find: ['left', 'time'], given: 'k' },
      'Per chosen time unit: conc/time, 1/time, or 1/(conc·time) for orders 0, 1, 2.',
    ),
    halfLife: f.optional(
      f.number({
        label: 'Half-life',
        unit: 's',
        follows: t,
        min: 1e-15,
        max: 1e20,
        when: { find: ['left', 'time'], given: 'half' },
      }),
    ),
    time: f.optional(
      f.number({
        label: 'Elapsed time',
        unit: 's',
        follows: t,
        min: 0,
        max: 1e20,
        when: { find: ['left', 'rate'] },
      }),
    ),
    final: asked('Final concentration', undefined, 0, 1e15, { find: ['time', 'rate'] }),
  },
  outputs: {
    left: f.number({ label: 'Concentration remaining' }),
    elapsed: f.number({ label: 'Elapsed time', unit: 's', follows: t }),
    rateConstant: f.number({ label: 'Rate constant k' }),
    kUnit: f.text({ label: 'Unit of k' }),
    half: f.number({ label: 'Half-life', unit: 's', follows: t }),
    remaining: f.percent({ label: 'Share remaining' }),
    halves: f.number({
      label: 'Half-lives elapsed',
      decimals: 2,
      help: 'Elapsed time divided by the first half-life.',
    }),
    rate: f.number({
      label: 'Reaction rate at that time',
      help: 'Concentration used per time unit.',
    }),
    curve: f.table({
      label: 'Concentration over time',
      columns: {
        t: f.number({ label: 'Time', unit: 's', follows: t }),
        c: f.number({ label: 'Concentration' }),
      },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 't', y: ['c'], title: 'Concentration over time' },
  compute: (i) => {
    const n = { zero: 0, first: 1, second: 2 }[i.order];
    const A = i.initial;
    const halfOf = (k: number) => (n === 0 ? A / (2 * k) : n === 1 ? Math.LN2 / k : 1 / (k * A));
    // k·t needed to fall from A to c.
    const progress = (c: number) =>
      n === 0 ? A - c : n === 1 ? Math.log(A / c) : (A - c) / (A * c);
    const at = (k: number, x: number) =>
      n === 0 ? Math.max(0, A - k * x) : n === 1 ? A * Math.exp(-k * x) : A / (1 + k * A * x);
    let c = 0;
    if (i.find !== 'left') {
      c = need(i.final, 'final', 'the final concentration');
      check(c < A, 'The final concentration must be below the starting one.', 'final');
      check(c > 0 || n === 0, 'Only a zero-order reaction reaches exactly zero.', 'final');
    }
    let k: number;
    let x: number;
    if (i.find === 'rate') {
      x = need(i.time, 'time', 'the elapsed time');
      check(x > 0, 'The elapsed time must be above zero.', 'time');
      check(c > 0, 'Use a measurement taken before the reactant ran out.', 'final');
      k = progress(c) / x;
    } else {
      k =
        i.given === 'k'
          ? need(i.k, 'k', 'the rate constant')
          : halfOf(1) / need(i.halfLife, 'halfLife', 'the half-life');
      if (i.find === 'left') {
        x = need(i.time, 'time', 'the elapsed time');
        c = at(k, x);
      } else x = progress(c) / k;
    }
    const half = halfOf(k);
    const u = { s: 's', min: 'min', h: 'h', d: 'd', y: 'yr' }[i.timeUnit];
    let end = Math.max(x * 1.25, x > 0 ? Math.min(4 * half, 10 * x) : 4 * half);
    if (n === 0) end = Math.min(end, Math.max(x, 2.2 * half));
    return {
      left: c,
      elapsed: x,
      rateConstant: k,
      kUnit: [`concentration/${u}`, `1/${u}`, `1/(concentration·${u})`][n],
      half,
      remaining: (100 * c) / A,
      halves: x / half,
      rate: c > 0 ? k * c ** n : 0,
      curve: steps(0, end, 61).map((s) => ({ t: s, c: at(k, s) })),
    };
  },
  examples: [
    {
      title: 'First-order decomposition',
      inputs: { initial: 0.8, k: 0.005, time: 200 },
      outputs: { left: 0.294303553, half: 138.629436 },
    },
    {
      title: 'Carbon-14 after 10,000 years',
      inputs: { timeUnit: 'y', initial: 100, given: 'half', halfLife: 5730, time: 10000 },
      outputs: { left: 29.8292436 },
    },
    {
      title: 'Time for 90% to react',
      inputs: { find: 'time', timeUnit: 'min', initial: 1, k: 0.05, final: 0.1 },
      outputs: { elapsed: 46.0517019 },
    },
    {
      title: 'Second-order reaction',
      inputs: { order: 'second', initial: 0.5, k: 0.2, time: 30 },
      outputs: { left: 0.125, half: 10 },
    },
    {
      title: 'Zero-order reaction',
      inputs: { order: 'zero', timeUnit: 'h', initial: 2, k: 0.25, time: 3 },
      outputs: { left: 1.25, half: 4 },
    },
    {
      title: 'Zero-order reaction run dry',
      inputs: { order: 'zero', initial: 1, k: 0.1, time: 20 },
      outputs: { left: 0, rate: 0 },
    },
    {
      title: 'Rate constant from a measurement',
      inputs: { find: 'rate', timeUnit: 'd', initial: 80, time: 8, final: 40 },
      outputs: { rateConstant: 0.0866433976, half: 8 },
    },
  ],
  refusals: [{ inputs: { find: 'time', initial: 1, k: 1, final: 2 }, message: 'below' }],
});
