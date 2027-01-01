import { defineFormula, f } from 'formulast';
import { exactly } from '../_shared/common';
import { maybe, need, only, opt, out, solved } from '../_shared/fields';

export default defineFormula({
  title: 'Residence time',
  summary: 'Finds holdup time in a tank and the conversion reached in ideal flow reactors.',
  about:
    'Mean residence time is the working volume divided by the volumetric flow. Give any two of volume, flow, and time. For a constant-density, isothermal, irreversible reaction, the same time gives different conversions in a stirred tank (CSTR) and a plug flow reactor (PFR), because a stirred tank runs entirely at its low outlet concentration. Several stirred tanks in series approach plug flow. Real vessels have some bypassing and dead zones that these ideal models ignore.',
  tags: [
    'residence time',
    'retention time',
    'detention time',
    'holdup time',
    'space time',
    'cstr',
    'plug flow reactor',
    'conversion',
    'chemical engineering',
    'how long is fluid in a tank',
  ],
  equation:
    'τ = V ÷ Q\nfirst order: X PFR = 1 − e^(−kτ), X CSTR = 1 − 1/(1 + kτ/N)^N\nsecond order: Da = k C₀ τ, X PFR = Da ÷ (1 + Da)\nX CSTR from Da/N = (xᵢ − xᵢ₋₁) ÷ (1 − xᵢ)²',
  sources: [{ title: 'Fogler, Elements of Chemical Reaction Engineering, chapters 2 and 5' }],
  inputs: {
    volume: opt('Working volume', 'm³', 1e-6, 1e9),
    flow: opt('Flow rate', 'm³/h', 1e-6, 1e9),
    time: opt('Residence time', 'min', 1e-4, 1e8),
    reaction: f.choice({
      label: 'Reaction',
      options: { none: 'None, holdup only', first: 'First order', second: 'Second order' },
      default: 'none',
    }),
    k1: only({ reaction: 'first' }, 'Rate constant k', '1/min', 1e-8, 1e6),
    k2: only({ reaction: 'second' }, 'Rate constant k', 'L/mol·min', 1e-8, 1e6),
    c0: only({ reaction: 'second' }, 'Feed concentration C₀', 'mol/L', 1e-8, 1e4),
    tanks: f.integer({
      label: 'Stirred tanks in series',
      min: 1,
      max: 50,
      default: 1,
      when: { reaction: ['first', 'second'] },
    }),
  },
  solve: { inputs: ['volume', 'flow', 'time'], count: 2 },
  headline: 'solved',
  outputs: {
    minutes: out('Residence time', 'min'),
    hours: out('Residence time in hours', 'h'),
    v: out('Working volume', 'm³'),
    q: out('Flow rate', 'm³/h'),
    turnover: out('Space velocity', '1/h'),
    da: maybe('Damköhler number', ''),
    pfr: f.optional(f.percent({ label: 'Conversion, plug flow' })),
    cstr: f.optional(f.percent({ label: 'Conversion, stirred tanks' })),
    single: f.optional(f.percent({ label: 'Conversion, one stirred tank' })),
    solved,
  },
  compute: ({ volume, flow, time, reaction, k1, k2, c0, tanks }) => {
    exactly(2, [volume, flow, time], 'Enter exactly two of volume, flow, and residence time.');
    const t = time ?? (volume! / flow!) * 60;
    const v = volume ?? (flow! * t) / 60;
    const q = flow ?? (v / t) * 60;
    let da: number | null = null;
    let pfr: number | null = null;
    let series = (_n: number) => 0;
    if (reaction === 'first') {
      const d = need(k1, 'k1', 'the rate constant') * t;
      da = d;
      pfr = -Math.expm1(-d);
      series = (n) => -Math.expm1(-n * Math.log1p(d / n));
    } else if (reaction === 'second') {
      const d = need(k2, 'k2', 'the rate constant') * need(c0, 'c0', 'the feed concentration') * t;
      da = d;
      pfr = d / (1 + d);
      series = (n) => {
        let c = 1;
        for (let i = 0; i < n; i++) c = (2 * c) / (1 + Math.sqrt(1 + (4 * d * c) / n));
        return 1 - c;
      };
    }
    return {
      minutes: t,
      hours: t / 60,
      v,
      q,
      turnover: 60 / t,
      da,
      pfr: pfr === null ? null : 100 * pfr,
      cstr: da === null ? null : 100 * series(tanks),
      single: da === null || tanks === 1 ? null : 100 * series(1),
      solved: time === null ? 'minutes' : volume === null ? 'v' : 'q',
    };
  },
  examples: [
    {
      title: 'Holdup in a 30 m³ tank',
      inputs: { volume: 30, flow: 45 },
      outputs: { minutes: 40, turnover: 1.5 },
    },
    {
      title: 'Volume for 15 minutes',
      inputs: { flow: 12, time: 15 },
      outputs: { v: 3, solved: 'v' },
    },
    {
      title: 'First-order reaction, three tanks',
      inputs: { volume: 5, flow: 15, reaction: 'first', k1: 0.1, tanks: 3 },
      outputs: { da: 2, pfr: 86.4664717, cstr: 78.4, single: 66.6666667 },
    },
    {
      title: 'Second-order reaction',
      inputs: { volume: 2, time: 10, reaction: 'second', k2: 0.2, c0: 1.5, tanks: 2 },
      outputs: { q: 12, da: 3, pfr: 75, cstr: 64.2801926, single: 56.5741454 },
    },
  ],
});
