import { check, defineFormula, f } from 'formulast';
import { G } from '../_shared/common';
import { circle, maybe, need, num, only, out } from '../_shared/fields';

const CD = { sharp: 0.61, tube: 0.8, nozzle: 0.97, custom: 0 };

export default defineFormula({
  title: 'Orifice flow',
  summary: 'Finds flow through an orifice or nozzle and the time a tank takes to drain.',
  about:
    'Torricelli’s law gives the jet speed from the head on the opening, and a discharge coefficient allows for contraction and friction. The presets are typical values for turbulent flow; use a measured coefficient when accuracy matters. Draining assumes a tank with vertical sides, open to the air, with no inflow, and a head measured above the center of the outlet. The last moments of draining through a side outlet are only approximate. For a pressurized supply, convert pressure to head as p ÷ (ρg).',
  tags: [
    'orifice',
    'torricelli',
    'tank drain time',
    'discharge coefficient',
    'nozzle flow',
    'hydraulics',
    'fluid mechanics',
    'how long to drain a tank',
  ],
  equation: 'v = √(2gH)\nQ = Cd × a × √(2gH)\nt = A × √(2/g) × (√H₁ − √H₂) ÷ (Cd × a)',
  sources: [
    {
      title: 'US Bureau of Reclamation, Water Measurement Manual, chapter 9',
      url: 'https://www.usbr.gov/tsc/techreferences/mands/wmm/',
    },
  ],
  inputs: {
    goal: f.choice({
      label: 'Find',
      options: { flow: 'Flow at a steady head', drain: 'Time to drain a tank' },
      default: 'flow',
    }),
    diameter: num('Opening diameter', 'mm', 0.1, 1e4),
    head: num('Head above opening', 'm', 0.001, 1e4),
    outlet: f.choice({
      label: 'Opening',
      options: {
        sharp: 'Sharp-edged orifice (0.61)',
        tube: 'Short tube (0.80)',
        nozzle: 'Rounded nozzle (0.97)',
        custom: 'Custom coefficient',
      },
      default: 'sharp',
    }),
    coefficient: only({ outlet: 'custom' }, 'Discharge coefficient Cd', '', 0.1, 1.2, {
      step: 0.01,
    }),
    tank: only({ goal: 'drain' }, 'Tank cross-sectional area', 'm²', 1e-4, 1e7),
    final: num('Final head', 'm', 0, 1e4, {
      default: 0,
      when: { goal: 'drain' },
      help: 'Leave at 0 to drain down to the opening.',
    }),
  },
  outputs: {
    minutes: maybe('Drain time', 'min'),
    hours: maybe('Drain time in hours', 'h'),
    flow: out('Flow rate', 'L/s', { follows: { goal: { drain: { label: 'Initial flow rate' } } } }),
    hourly: out('Flow rate per hour', 'm³/h', {
      follows: { goal: { drain: { label: 'Initial flow per hour' } } },
    }),
    speed: out('Ideal jet speed', 'm/s', { decimals: 2 }),
    drained: maybe('Volume drained', 'm³'),
    cd: out('Discharge coefficient used', '', { decimals: 2 }),
  },
  compute: ({ goal, diameter, head, outlet, coefficient, tank, final }) => {
    const cd =
      outlet === 'custom'
        ? need(coefficient, 'coefficient', 'the discharge coefficient')
        : CD[outlet];
    const a = circle(diameter / 1000);
    const speed = Math.sqrt(2 * G * head);
    const q = cd * a * speed;
    let t: number | null = null;
    let drained: number | null = null;
    if (goal === 'drain') {
      const area = need(tank, 'tank', 'the tank area');
      check(final < head, 'The final head must be below the starting head.', 'final');
      check(area > a, 'The tank must be wider than the opening.', 'tank');
      t = (area * Math.sqrt(2 / G) * (Math.sqrt(head) - Math.sqrt(final))) / (cd * a);
      drained = area * (head - final);
    }
    return {
      minutes: t === null ? null : t / 60,
      hours: t === null ? null : t / 3600,
      flow: q * 1000,
      hourly: q * 3600,
      speed,
      drained,
      cd,
    };
  },
  examples: [
    {
      title: '50 mm orifice under 3 m of head',
      inputs: { diameter: 50, head: 3 },
      outputs: { flow: 9.1874648, speed: 7.67071705 },
    },
    {
      title: 'Draining a 4 m² tank',
      inputs: { goal: 'drain', diameter: 50, head: 2, tank: 4 },
      outputs: { minutes: 35.5482867, drained: 8 },
    },
    {
      title: 'Partial drawdown through a nozzle',
      inputs: { goal: 'drain', diameter: 100, head: 5, outlet: 'nozzle', tank: 20, final: 2 },
      outputs: { minutes: 16.2392767, drained: 60 },
    },
    {
      title: 'Custom coefficient',
      inputs: { diameter: 25, head: 10, outlet: 'custom', coefficient: 0.65 },
      outputs: { flow: 4.46846737 },
    },
  ],
  refusals: [
    { inputs: { goal: 'drain', diameter: 50, head: 2, tank: 4, final: 3 }, message: 'final head' },
  ],
});
