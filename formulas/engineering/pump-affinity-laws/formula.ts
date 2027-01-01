import { check, defineFormula, f, steps } from 'formulast';
import { maybe, need, num, only, out, pct, units, us } from '../_shared/fields';

const flowU = us('US gal/min');
const headU = us('ft');
const powU = us('hp');

export default defineFormula({
  title: 'Pump affinity laws',
  summary:
    'Predicts a centrifugal pump’s flow, head, and power after a change in speed or impeller size.',
  about:
    'For a centrifugal pump or fan, flow scales with speed, head with speed squared, and power with speed cubed. The same ratios approximate an impeller trim, though accuracy fades beyond a trim of about 10 to 20%. The laws move points along the pump curve at constant efficiency. The real operating point lands there only when system resistance is all friction; with static lift, flow drops faster than speed and the savings are smaller. The chart sketches the shape of both curves through the given point.',
  tags: [
    'affinity laws',
    'pump affinity',
    'fan laws',
    'vfd',
    'impeller trim',
    'pump curve',
    'pump',
    'variable speed drive',
    'how much does a vfd save',
  ],
  equation: 'r = N₂ ÷ N₁ or D₂ ÷ D₁\nQ₂ = Q₁ r\nH₂ = H₁ r²\nP₂ = P₁ r³',
  sources: [
    {
      title:
        'US DOE and Hydraulic Institute, Improving Pumping System Performance: A Sourcebook for Industry',
      url: 'https://www.energy.gov/sites/prod/files/2014/05/f16/pump.pdf',
    },
  ],
  inputs: {
    units,
    change: f.choice({
      label: 'Change',
      options: { speed: 'Speed', trim: 'Impeller diameter', target: 'Speed for a target flow' },
      default: 'speed',
    }),
    n1: only({ change: ['speed', 'target'] }, 'Original speed', 'rpm', 1, 1e5),
    n2: only({ change: 'speed' }, 'New speed', 'rpm', 1, 1e5),
    d1: only({ change: 'trim' }, 'Original impeller diameter', 'mm', 1, 1e4, { follows: us('in') }),
    d2: only({ change: 'trim' }, 'New impeller diameter', 'mm', 1, 1e4, { follows: us('in') }),
    q1: num('Original flow', 'm³/h', 0.001, 1e7, { follows: flowU }),
    h1: num('Original head', 'm', 0.001, 1e5, { follows: headU }),
    p1: num('Original power', 'kW', 0.001, 1e7, { follows: powU }),
    goal: only({ change: 'target' }, 'Target flow', 'm³/h', 0.001, 1e7, { follows: flowU }),
    shutoff: num('Shutoff head ÷ head at this point', '', 1.05, 2, {
      default: 1.25,
      step: 0.05,
      advanced: true,
      help: 'Shapes the sketched curves only.',
    }),
  },
  headline: { change: { target: 'speed' } },
  outputs: {
    p2: out('New power', 'kW', { follows: powU }),
    q2: out('New flow', 'm³/h', { follows: flowU }),
    h2: out('New head', 'm', { follows: headU }),
    speed: maybe('New speed', 'rpm', { decimals: 0 }),
    ratio: out('Ratio', '', { decimals: 3 }),
    saved: pct('Power reduction', 1),
    warning: f.optional(f.text({ label: 'Note' })),
    curves: f.table({
      label: 'Sketched pump curves',
      columns: {
        q: out('Flow', 'm³/h', { follows: flowU }),
        before: f.optional(out('Original head', 'm', { follows: headU })),
        after: f.optional(out('New head', 'm', { follows: headU })),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curves',
    x: 'q',
    y: ['before', 'after'],
    title: 'Sketched head curves',
  },
  compute: (i) => {
    let r: number;
    let speed: number | null = null;
    if (i.change === 'trim')
      r = need(i.d2, 'd2', 'the new diameter') / need(i.d1, 'd1', 'the original diameter');
    else {
      const n1 = need(i.n1, 'n1', 'the original speed');
      r =
        i.change === 'speed'
          ? need(i.n2, 'n2', 'the new speed') / n1
          : need(i.goal, 'goal', 'the target flow') / i.q1;
      speed = n1 * r;
    }
    check(r >= 0.1 && r <= 5, 'Keep the change between one tenth and five times the original.');
    const k = i.shutoff - 1;
    const head = (q: number, s: number) => i.h1 * (i.shutoff * s * s - k * (q / i.q1) ** 2);
    const end = 1.4 * i.q1 * Math.max(1, r);
    return {
      p2: i.p1 * r ** 3,
      q2: i.q1 * r,
      h2: i.h1 * r * r,
      speed,
      ratio: r,
      saved: 100 * (1 - r ** 3),
      warning:
        i.change === 'trim' && r > 1
          ? 'A larger impeller must fit the casing; check with the maker.'
          : i.change === 'trim' && r < 0.8
            ? 'Trims beyond 20% stray from the affinity laws. Use the maker’s curve.'
            : null,
      curves: steps(0, end, 29).map((q) => {
        const [before, after] = [head(q, 1), head(q, r)];
        return { q, before: before > 0 ? before : null, after: after > 0 ? after : null };
      }),
    };
  },
  examples: [
    {
      title: 'Slowing from 1,800 to 1,500 rpm',
      inputs: { n1: 1800, n2: 1500, q1: 120, h1: 36, p1: 18 },
      outputs: { q2: 100, h2: 25, p2: 10.4166667, saved: 42.1296296 },
    },
    {
      title: 'Trimming a 10 in impeller to 9 in',
      inputs: { units: 'us', change: 'trim', d1: 10, d2: 9, q1: 500, h1: 100, p1: 20 },
      outputs: { q2: 450, h2: 81, p2: 14.58 },
    },
    {
      title: 'Speed for 60% flow',
      inputs: { change: 'target', n1: 2900, q1: 50, h1: 40, p1: 7.5, goal: 30 },
      outputs: { speed: 1740, h2: 14.4, p2: 1.62 },
    },
  ],
});
