import { defineFormula, f, steps } from 'formulast';
import { gravity } from '../_shared/common';

export default defineFormula({
  title: 'Terminal velocity',
  summary:
    'Finds the top speed of an object falling through air and how long it takes to get there.',
  about:
    'A falling object stops speeding up once air drag balances its weight. Drag is taken to grow with the square of speed, which holds for objects from roughly a raindrop up to a skydiver. Typical drag coefficients are 0.47 for a sphere, 1.0 for a person falling face down, and 1.4 for a parachute. Air density and posture are held constant, and buoyancy is ignored.',
  tags: [
    'terminal velocity',
    'drag',
    'air resistance',
    'free fall',
    'skydiving',
    'parachute',
    'drag coefficient',
    'how fast can it fall',
  ],
  equation: 'vₜ = √(2·m·g ÷ (ρ·C·A))\nv(t) = vₜ·tanh(g·t ÷ vₜ)\nd(t) = (vₜ² ÷ g)·ln cosh(g·t ÷ vₜ)',
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e7 }),
    area: f.number({ label: 'Frontal area', unit: 'm²', min: 1e-8, max: 1e5 }),
    drag: f.number({ label: 'Drag coefficient', min: 0.01, max: 3, step: 0.05, default: 1 }),
    density: f.number({
      label: 'Air density',
      unit: 'kg/m³',
      min: 0.001,
      max: 100,
      default: 1.225,
      advanced: true,
    }),
    gravity: gravity(),
  },
  outputs: {
    terminal: f.number({ label: 'Terminal velocity', unit: 'm/s', decimals: 1 }),
    kmh: f.number({ label: 'In km/h', unit: 'km/h', decimals: 0 }),
    mph: f.number({ label: 'In mph', unit: 'mph', decimals: 0 }),
    time95: f.number({ label: 'Time to reach 95%', unit: 's', decimals: 1 }),
    drop95: f.number({ label: 'Distance to reach 95%', unit: 'm', decimals: 0 }),
    curve: f.table({
      label: 'Speed over time',
      columns: {
        t: f.number({ label: 'Time', unit: 's', decimals: 2 }),
        v: f.number({ label: 'Speed', unit: 'm/s', decimals: 2 }),
      },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 't', y: ['v'], title: 'Speed after release' },
  compute: ({ mass, area, drag, density, gravity: g }) => {
    const vt = Math.sqrt((2 * mass * g) / (density * drag * area));
    const tau = vt / g;
    return {
      terminal: vt,
      kmh: vt * 3.6,
      mph: vt / 0.44704,
      time95: tau * Math.atanh(0.95),
      drop95: -0.5 * vt * tau * Math.log(1 - 0.95 ** 2),
      curve: steps(0, 3 * tau, 31).map((t) => ({ t, v: vt * Math.tanh(t / tau) })),
    };
  },
  examples: [
    {
      title: 'Skydiver face down',
      inputs: { mass: 80, area: 0.7, drag: 1 },
      outputs: { terminal: 42.7763, time95: 7.99017, drop95: 217.18 },
      tolerance: 0.001,
    },
    {
      title: 'Baseball',
      inputs: { mass: 0.145, area: 0.0043, drag: 0.3 },
      outputs: { terminal: 42.42, time95: 7.92 },
      tolerance: 0.01,
    },
  ],
});
