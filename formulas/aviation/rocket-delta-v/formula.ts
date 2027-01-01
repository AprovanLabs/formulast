import { check, defineFormula, f } from 'formulast';
import { G } from '../_shared/flight';

const opt = (label: string, unit: string, min: number, max: number, help?: string) =>
  f.optional(f.number({ label, unit, min, max, help }));

export default defineFormula({
  title: 'Rocket delta-v',
  summary:
    'Solves the rocket equation for delta-v, specific impulse, or either mass from the other three.',
  about:
    'Fill in any three values and the fourth is worked out. Delta-v is the total change in speed a stage can deliver. Reaching low Earth orbit takes roughly 9.4 km/s once losses are counted. The ideal rocket equation leaves out gravity and drag losses during the burn, so treat the result as an upper bound for a launch and a close figure for maneuvers in space.',
  tags: [
    'tsiolkovsky',
    'rocket equation',
    'specific impulse',
    'isp',
    'mass ratio',
    'propellant',
    'spaceflight',
    'how much delta v',
  ],
  equation: 'Δv = Isp × g₀ × ln(m₀ ÷ m₁)\ng₀ = 9.80665 m/s²',
  sources: [
    {
      title: 'NASA Glenn Research Center, Ideal Rocket Equation',
      url: 'https://www.grc.nasa.gov/www/k-12/rocket/rktpow.html',
    },
  ],
  solve: { inputs: ['isp', 'wet', 'dry', 'deltaV'], count: 3 },
  headline: 'solved',
  inputs: {
    isp: opt('Specific impulse', 's', 10, 100000),
    wet: opt('Mass before the burn', 'kg', 0.001, 1e9),
    dry: opt('Mass after the burn', 'kg', 0.001, 1e9),
    deltaV: opt('Delta-v', 'm/s', 0.01, 1e6),
  },
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    dv: f.number({ label: 'Delta-v', unit: 'm/s', decimals: 1 }),
    impulse: f.number({ label: 'Specific impulse', unit: 's', decimals: 1 }),
    initial: f.number({ label: 'Mass before the burn', unit: 'kg' }),
    final: f.number({ label: 'Mass after the burn', unit: 'kg' }),
    propellant: f.number({ label: 'Propellant used', unit: 'kg' }),
    fraction: f.percent({ label: 'Propellant share of initial mass', decimals: 1 }),
    massRatio: f.number({ label: 'Mass ratio', decimals: 3 }),
    exhaust: f.number({ label: 'Effective exhaust velocity', unit: 'm/s', decimals: 0 }),
  },
  compute: ({ isp, wet, dry, deltaV }) => {
    check(
      [isp, wet, dry, deltaV].filter((v) => v !== null).length === 3,
      'Enter exactly three of the four values.',
    );
    if (wet !== null && dry !== null)
      check(wet > dry, 'The mass before the burn must exceed the mass after it.', 'dry');
    let ve = (isp ?? 0) * G;
    if (isp === null) ve = deltaV! / Math.log(wet! / dry!);
    const ratio = wet !== null && dry !== null ? wet / dry : Math.exp(deltaV! / ve);
    check(
      ratio <= 1e6,
      'That needs an impossible mass ratio. Lower the delta-v or raise the specific impulse.',
      'deltaV',
    );
    const initial = wet ?? dry! * ratio;
    const final = dry ?? initial / ratio;
    return {
      solved:
        deltaV === null ? 'dv' : isp === null ? 'impulse' : wet === null ? 'initial' : 'final',
      dv: deltaV ?? ve * Math.log(ratio),
      impulse: isp ?? ve / G,
      initial,
      final,
      propellant: initial - final,
      fraction: (1 - 1 / ratio) * 100,
      massRatio: ratio,
      exhaust: ve,
    };
  },
  examples: [
    {
      title: 'Upper stage',
      inputs: { isp: 450, wet: 30000, dry: 5000 },
      outputs: { solved: 'dv', dv: 7907.0211, propellant: 25000, massRatio: 6 },
    },
    {
      title: 'Fueled mass for a maneuver',
      inputs: { isp: 320, dry: 1000, deltaV: 2000 },
      outputs: { solved: 'initial', initial: 1891.410095 },
    },
    {
      title: 'Mass left after a burn',
      inputs: { isp: 300, wet: 2000, deltaV: 1000 },
      outputs: { solved: 'final', final: 1423.675313 },
    },
    {
      title: 'Impulse needed',
      inputs: { wet: 2718.281828, dry: 1000, deltaV: 2941.995 },
      outputs: { solved: 'impulse', impulse: 300 },
    },
  ],
  refusals: [
    { inputs: { isp: 300, wet: 100 }, message: 'exactly three' },
    { inputs: { isp: 300, wet: 100, dry: 200 }, message: 'exceed' },
  ],
});
