import { check, defineFormula, f } from 'formulast';
import { exactly } from '../_shared/common';
import { maybe, num, opt, out, solved } from '../_shared/fields';

const KV = 0.865; // Kv per Cv, IEC 60534-2-1 constant N1 for bar and m³/h

export default defineFormula({
  title: 'Control valve Cv',
  summary: 'Finds the flow coefficient, flow, or pressure drop of a valve passing liquid.',
  about:
    'Cv is the flow of water in US gallons per minute that a valve passes with a 1 psi drop; Kv is the metric counterpart in m³/h at 1 bar. Give any two of flow, pressure drop, and Cv. The relation holds for turbulent, non-choked liquid flow through a valve without reducers. Add inlet pressure, vapor pressure, and the valve’s recovery factor FL to check for choking; past that limit, more pressure drop brings no more flow. Viscous liquids and gases need other sizing equations. Valves are usually chosen so the working Cv falls in the middle of their travel.',
  tags: [
    'cv',
    'kv',
    'valve sizing',
    'flow coefficient',
    'control valve',
    'iec 60534',
    'process control',
    'fluid mechanics',
    'what size control valve',
  ],
  equation:
    'US: Q (gpm) = Cv √(Δp (psi) ÷ SG)\nmetric: Q (m³/h) = 0.865 Cv √(Δp (bar) ÷ SG)\nKv = 0.865 Cv\nchoked Δp = FL² (p₁ − FF pv), FF = 0.96 − 0.28 √(pv ÷ pc)',
  sources: [
    { title: 'IEC 60534-2-1 / ANSI/ISA-75.01.01, Flow equations for sizing control valves' },
    { title: 'Emerson, Control Valve Handbook' },
  ],
  inputs: {
    units: f.choice({
      label: 'Units',
      options: { us: 'US (gpm, psi)', metric: 'Metric (m³/h, bar)' },
      default: 'us',
    }),
    flow: opt('Flow rate', 'US gal/min', 1e-4, 1e7, {
      follows: { units: { metric: { unit: 'm³/h' } } },
    }),
    drop: opt('Pressure drop', 'psi', 1e-4, 1e5, {
      follows: { units: { metric: { unit: 'bar' } } },
    }),
    cv: opt('Flow coefficient Cv', '', 1e-5, 1e6),
    gravity: num('Specific gravity', '', 0.1, 20, { default: 1, step: 0.01 }),
    inlet: opt('Inlet pressure, absolute', 'psia', 0.01, 1e5, {
      advanced: true,
      follows: { units: { metric: { unit: 'bar' } } },
      help: 'With vapor pressure, checks for choked flow.',
    }),
    vapor: opt('Vapor pressure, absolute', 'psia', 0, 1e5, {
      advanced: true,
      follows: { units: { metric: { unit: 'bar' } } },
    }),
    critical: num('Critical pressure, absolute', 'psia', 1, 1e5, {
      default: 3200,
      advanced: true,
      follows: { units: { metric: { unit: 'bar', default: 220.64 } } },
    }),
    recovery: num('Pressure recovery factor FL', '', 0.3, 1, {
      default: 0.9,
      step: 0.05,
      advanced: true,
    }),
  },
  solve: { inputs: ['flow', 'drop', 'cv'], count: 2 },
  headline: 'solved',
  outputs: {
    coefficient: out('Flow coefficient Cv'),
    q: out('Flow rate', 'US gal/min', { follows: { units: { metric: { unit: 'm³/h' } } } }),
    dp: out('Pressure drop', 'psi', { follows: { units: { metric: { unit: 'bar' } } } }),
    kv: out('Flow coefficient Kv'),
    limit: maybe('Choked pressure drop', 'psi', {
      follows: { units: { metric: { unit: 'bar' } } },
    }),
    choking: f.optional(f.text({ label: 'Choking check' })),
    solved,
  },
  compute: ({ units, flow, drop, cv, gravity, inlet, vapor, critical, recovery }) => {
    exactly(2, [flow, drop, cv], 'Enter exactly two of flow, pressure drop, and Cv.');
    const n = units === 'us' ? 1 : KV;
    let limit: number | null = null;
    if (inlet !== null && vapor !== null) {
      check(vapor < inlet, 'Vapor pressure must be below the inlet pressure.', 'vapor');
      check(vapor < critical, 'Vapor pressure must be below the critical pressure.', 'vapor');
      limit = recovery ** 2 * (inlet - (0.96 - 0.28 * Math.sqrt(vapor / critical)) * vapor);
    }
    const dp = drop ?? gravity * (flow! / (n * cv!)) ** 2;
    const choked = limit !== null && dp > limit;
    const used = choked ? limit! : dp;
    const k = n * Math.sqrt(used / gravity);
    const c = cv ?? flow! / k;
    const q = flow ?? c * k;
    return {
      coefficient: c,
      q,
      dp,
      kv: c * KV,
      limit,
      choking:
        limit === null
          ? null
          : !choked
            ? 'Not choked'
            : drop === null
              ? 'Choked: this valve can’t pass that flow at any pressure drop'
              : 'Choked: sized at the limiting pressure drop',
      solved: cv === null ? 'coefficient' : flow === null ? 'q' : 'dp',
    };
  },
  examples: [
    {
      title: 'Cv for 100 gpm at 10 psi',
      inputs: { flow: 100, drop: 10 },
      outputs: { coefficient: 31.6227766, kv: 27.3537018 },
    },
    {
      title: 'Flow through a Cv 25 valve',
      inputs: { cv: 25, drop: 16, gravity: 0.81 },
      outputs: { q: 111.111111 },
    },
    {
      title: 'Pressure drop in metric units',
      inputs: { units: 'metric', flow: 20, cv: 40 },
      outputs: { dp: 0.334124 },
      tolerance: 1e-5,
    },
    {
      title: 'Choked flow of hot water',
      inputs: { flow: 200, drop: 150, inlet: 200, vapor: 50, recovery: 0.9 },
      outputs: { limit: 124.5375, coefficient: 17.9217297 },
    },
  ],
  refusals: [{ inputs: { flow: 10 }, message: 'exactly two' }],
});
