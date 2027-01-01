import { check, defineFormula, f } from 'formulast';

const MOST = 20000;

export default defineFormula({
  title: 'Erlang B blocking',
  summary:
    'Finds the share of calls a group of lines turns away, or the lines needed to meet a target.',
  about:
    'Erlang B models trunks, phone lines, and other resources where a request that finds every line busy is lost instead of queued. Traffic is measured in erlangs: one erlang keeps one line busy for the whole hour, so 200 calls of 3 minutes in the busy hour make 10 erlangs. The model assumes independent random arrivals and that blocked callers do not retry. For queues where callers wait, use an Erlang C model.',
  tags: [
    'erlang b',
    'blocking probability',
    'grade of service',
    'trunks',
    'sip trunks',
    'busy hour traffic',
    'telephony',
    'how many phone lines do i need',
  ],
  equation:
    'A = calls per hour × minutes per call ÷ 60\nB(A, N) = (Aᴺ ÷ N!) ÷ Σᵢ₌₀ᴺ (Aⁱ ÷ i!)\nrecursion: B(N) = A·B(N−1) ÷ (N + A·B(N−1))',
  sources: [
    { title: 'Erlang B calculator, Erlang.com', url: 'https://www.erlang.com/calculator/erlb/' },
    {
      title: 'ITU-D Study Group 2, Teletraffic Engineering Handbook (2001)',
      url: 'https://www.itu.int/dms_pub/itu-d/opb/stg/D-STG-SG02.16.1-2001-PDF-E.pdf',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Find',
      default: 'lines',
      options: {
        lines: 'Lines needed for a target',
        blocking: 'Blocking on a fixed number of lines',
      },
    }),
    basis: f.choice({
      label: 'Traffic given as',
      default: 'calls',
      options: { calls: 'Calls and duration', erlangs: 'Erlangs' },
    }),
    calls: f.optional(
      f.number({ label: 'Calls in the busy hour', min: 0.01, max: 1e6, when: { basis: 'calls' } }),
    ),
    minutes: f.number({
      label: 'Average call length',
      unit: 'min',
      min: 0.01,
      max: 1440,
      default: 3,
      when: { basis: 'calls' },
    }),
    erlangs: f.optional(
      f.number({
        label: 'Offered traffic',
        unit: 'erlangs',
        min: 0.001,
        max: 15000,
        when: { basis: 'erlangs' },
      }),
    ),
    target: f.percent({
      label: 'Allowed blocking',
      min: 0.001,
      max: 90,
      step: 0.5,
      default: 1,
      when: { mode: 'lines' },
      help: 'The grade of service. 1% is a common choice.',
    }),
    lines: f.optional(
      f.integer({ label: 'Lines available', min: 1, max: MOST, when: { mode: 'blocking' } }),
    ),
  },
  outputs: {
    needed: f.integer({
      label: 'Lines needed',
      follows: { mode: { blocking: { label: 'Lines' } } },
    }),
    blocking: f.percent({ label: 'Blocking probability' }),
    offered: f.number({ label: 'Offered traffic', unit: 'erlangs' }),
    carried: f.number({ label: 'Carried traffic', unit: 'erlangs' }),
    lost: f.number({ label: 'Lost traffic', unit: 'erlangs' }),
    utilization: f.percent({ label: 'Average line utilization', decimals: 1 }),
    lostCalls: f.optional(f.number({ label: 'Calls lost in the busy hour' })),
  },
  headline: { mode: { blocking: 'blocking' } },
  compute: (i) => {
    let a: number;
    if (i.basis === 'calls') {
      check(i.calls !== null, 'Enter the number of calls in the busy hour.', 'calls');
      a = (i.calls * i.minutes) / 60;
      check(a <= 15000, 'That is more than 15,000 erlangs. Check the call figures.', 'calls');
    } else {
      check(i.erlangs !== null, 'Enter the offered traffic in erlangs.', 'erlangs');
      a = i.erlangs;
    }
    let b = 1;
    let n = 0;
    if (i.mode === 'blocking') {
      check(i.lines !== null, 'Enter the number of lines.', 'lines');
      while (n < i.lines) {
        n++;
        b = (a * b) / (n + a * b);
      }
    } else {
      const goal = i.target / 100;
      while (b > goal && n < MOST) {
        n++;
        b = (a * b) / (n + a * b);
      }
      check(b <= goal, 'That needs more than 20,000 lines.', 'target');
    }
    const carried = a * (1 - b);
    return {
      needed: n,
      blocking: b * 100,
      offered: a,
      carried,
      lost: a * b,
      utilization: (carried / n) * 100,
      lostCalls: i.basis === 'calls' ? i.calls! * b : null,
    };
  },
  examples: [
    {
      title: 'Office lines for 200 calls an hour',
      inputs: { calls: 200, minutes: 3, target: 1 },
      outputs: { offered: 10, needed: 18, blocking: 0.714243816 },
    },
    {
      title: '10 erlangs on 10 lines',
      inputs: { mode: 'blocking', basis: 'erlangs', erlangs: 10, lines: 10 },
      outputs: { blocking: 21.4582343, carried: 7.85417657 },
    },
    {
      title: 'One erlang on one line',
      inputs: { mode: 'blocking', basis: 'erlangs', erlangs: 1, lines: 1 },
      outputs: { blocking: 50, utilization: 50 },
    },
    {
      title: '20 erlangs at 2% blocking',
      inputs: { basis: 'erlangs', erlangs: 20, target: 2 },
      outputs: { needed: 28, blocking: 1.87924006 },
    },
    {
      title: '100 calls on 10 lines',
      inputs: { mode: 'blocking', calls: 100, minutes: 3, lines: 10 },
      outputs: { offered: 5, blocking: 1.83845703, lostCalls: 1.83845703 },
    },
  ],
  refusals: [
    { inputs: { calls: 1e6, minutes: 60 }, message: '15,000 erlangs' },
    { inputs: { mode: 'blocking', calls: 10 }, message: 'number of lines' },
  ],
});
