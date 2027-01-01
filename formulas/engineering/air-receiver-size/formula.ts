import { check, defineFormula, f } from 'formulast';
import { maybe, need, num, only, out, units, us } from '../_shared/fields';

const flowU = us('ft³/min');

export default defineFormula({
  title: 'Air receiver size',
  summary:
    'Sizes a compressed air receiver to ride through a demand surge or limit compressor cycling.',
  about:
    'A receiver stores air between an upper and a lower pressure. For a surge, it supplies whatever the compressor can’t for the length of the event. For load/unload or start/stop control, it is sized so the compressor cycles no faster than allowed at the worst case, when demand is half of capacity. All flows are free air at atmospheric conditions, and the air in the tank is assumed to stay at intake temperature. Piping volume counts toward the total. Existing receivers can be subtracted from the result.',
  tags: [
    'air receiver',
    'receiver tank',
    'compressed air',
    'air compressor tank',
    'compressor cycling',
    'air storage',
    'pneumatics',
    'what size air receiver',
  ],
  equation:
    'surge: V = t (C − S) pa ÷ (p₁ − p₂)\ncycling: V = Qc pa ÷ (4 f (p₁ − p₂))\nstored free air = V (p₁ − p₂) ÷ pa',
  sources: [
    { title: 'Atlas Copco, Compressed Air Manual, dimensioning of compressor installations' },
    { title: 'US DOE, Improving Compressed Air System Performance: A Sourcebook for Industry' },
  ],
  caution:
    'Air receivers are pressure vessels. Use a rated tank fitted with a relief valve, as local rules require.',
  inputs: {
    units,
    goal: f.choice({
      label: 'Size for',
      options: { surge: 'A demand surge', cycle: 'A limit on compressor cycles' },
      default: 'surge',
    }),
    demand: only({ goal: 'surge' }, 'Air demand during surge', 'm³/min', 0.001, 1e5, {
      follows: flowU,
    }),
    supply: num('Compressor supply during surge', 'm³/min', 0, 1e5, {
      default: 0,
      follows: flowU,
      when: { goal: 'surge' },
    }),
    duration: only({ goal: 'surge' }, 'Surge duration', 'min', 0.01, 1e4),
    capacity: only({ goal: 'cycle' }, 'Compressor capacity', 'm³/min', 0.001, 1e5, {
      follows: flowU,
    }),
    cycles: num('Most cycles per hour', '1/h', 1, 1000, { default: 30, when: { goal: 'cycle' } }),
    high: num('Upper pressure', 'bar g', 0.05, 3000, {
      follows: us('psig', { min: 1, max: 40000 }),
    }),
    low: num('Lower pressure', 'bar g', 0, 3000, { follows: us('psig', { max: 40000 }) }),
    ambient: num('Atmospheric pressure, absolute', 'bar', 0.3, 1.2, {
      default: 1.01325,
      advanced: true,
      follows: us('psia', { min: 5, max: 17, default: 14.7 }),
    }),
  },
  outputs: {
    volume: out('Receiver volume', 'L', { decimals: 0, follows: us('US gal') }),
    cubic: out('Receiver volume, cubic', 'm³', {
      decimals: 3,
      follows: us('ft³', { decimals: 2 }),
    }),
    stored: out('Usable free air stored', 'm³', { follows: us('ft³') }),
    band: out('Pressure band', 'bar', { decimals: 2, follows: us('psi') }),
    drawdown: maybe('Drawdown rate', 'bar/min', { follows: us('psi/min') }),
    period: maybe('Shortest cycle', 'min', { decimals: 2 }),
  },
  compute: (i) => {
    const band = i.high - i.low;
    check(band > 0, 'The upper pressure must be above the lower pressure.', 'low');
    let stored: number;
    let drawdown: number | null = null;
    let period: number | null = null;
    if (i.goal === 'surge') {
      const net = need(i.demand, 'demand', 'the demand') - i.supply;
      check(
        net > 0,
        'The compressor already covers this demand, so no storage is needed for it.',
        'supply',
      );
      const t = need(i.duration, 'duration', 'the duration');
      stored = net * t;
      drawdown = band / t;
    } else {
      period = 60 / i.cycles;
      stored = (need(i.capacity, 'capacity', 'the capacity') * period) / 4;
    }
    const cubic = (stored * i.ambient) / band;
    return {
      volume: i.units === 'us' ? (cubic * 1728) / 231 : cubic * 1000,
      cubic,
      stored,
      band,
      drawdown,
      period,
    };
  },
  examples: [
    {
      title: 'Two-minute surge of 6 m³/min',
      inputs: { demand: 6, supply: 4, duration: 2, high: 8, low: 6 },
      outputs: { cubic: 2.0265, stored: 4, drawdown: 1 },
    },
    {
      title: '25 cfm for one minute, 20 psi band',
      inputs: { units: 'us', demand: 25, duration: 1, high: 120, low: 100 },
      outputs: { cubic: 18.375, volume: 137.454545 },
    },
    {
      title: 'Limiting a 10 m³/min compressor',
      inputs: { goal: 'cycle', capacity: 10, cycles: 120, high: 7.5, low: 7, ambient: 1 },
      outputs: { cubic: 2.5, period: 0.5 },
    },
  ],
  refusals: [
    { inputs: { demand: 2, supply: 3, duration: 1, high: 8, low: 6 }, message: 'already covers' },
  ],
});
