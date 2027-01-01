import { defineFormula, f } from 'formulast';
import { exactly, fluidInputs, fluidOf, optional, regime } from '../_shared/common';

export default defineFormula({
  title: 'Reynolds number',
  summary: 'Finds the Reynolds number in a pipe and whether the flow is laminar or turbulent.',
  about:
    'The Reynolds number compares inertia with viscosity in a moving fluid. In a round pipe, flow is usually smooth and laminar below about 2,300, unsettled up to about 4,000, and turbulent above. Give either the mean velocity or the flow rate. For ducts that aren’t round, use the hydraulic diameter.',
  tags: [
    'reynolds number',
    'laminar',
    'turbulent',
    'flow regime',
    'viscosity',
    'pipe flow',
    'fluid mechanics',
    'is my flow laminar or turbulent',
  ],
  equation: 'Re = ρ × v × D ÷ µ\nv = Q ÷ (πD²/4)',
  sources: [
    { title: 'Çengel and Cimbala, Fluid Mechanics: Fundamentals and Applications, chapter 8' },
  ],
  inputs: {
    diameter: f.number({ label: 'Inside diameter', unit: 'mm', min: 0.01, max: 1e5 }),
    velocity: optional(
      'Mean velocity',
      'm/s',
      1e-6,
      1000,
      'Give velocity or flow rate, and clear the other.',
    ),
    flow: optional('Flow rate', 'L/min', 1e-6, 1e9),
    ...fluidInputs,
  },
  outputs: {
    reynolds: f.number({ label: 'Reynolds number' }),
    flowRegime: f.text({ label: 'Flow regime' }),
    speed: f.number({ label: 'Mean velocity', unit: 'm/s' }),
    rate: f.number({ label: 'Flow rate', unit: 'L/min' }),
    kinematic: f.number({ label: 'Kinematic viscosity', unit: 'mm²/s' }),
  },
  compute: ({ diameter, velocity, flow, fluid, density, viscosity }) => {
    exactly(1, [velocity, flow], 'Enter either the velocity or the flow rate.');
    const { rho, mu } = fluidOf(fluid, density, viscosity);
    const d = diameter / 1000;
    const area = (Math.PI * d * d) / 4;
    const speed = velocity ?? flow! / 60000 / area;
    const reynolds = (rho * speed * d) / mu;
    return {
      reynolds,
      flowRegime: regime(reynolds),
      speed,
      rate: flow ?? speed * area * 60000,
      kinematic: (mu / rho) * 1e6,
    };
  },
  examples: [
    {
      title: 'Water in a 25 mm pipe',
      inputs: { diameter: 25, flow: 30 },
      outputs: { reynolds: 25368.2178, flowRegime: 'Turbulent' },
    },
    {
      title: 'Oil line',
      inputs: { diameter: 20, velocity: 1.5, fluid: 'oil' },
      outputs: { reynolds: 938.181818, flowRegime: 'Laminar' },
    },
    {
      title: 'Custom fluid in transition',
      inputs: { diameter: 10, velocity: 0.3, fluid: 'custom', density: 1000, viscosity: 1 },
      outputs: { reynolds: 3000, flowRegime: 'Transitional', kinematic: 1 },
    },
  ],
  refusals: [{ inputs: { diameter: 10 }, message: 'either' }],
});
