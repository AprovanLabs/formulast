import { defineFormula, f } from 'formulast';
import { exactly, fluidInputs, fluidOf, optional, regime } from '../_shared/common';

export default defineFormula({
  title: 'Reynolds number',
  summary: 'Finds the Reynolds number in a pipe and whether the flow is laminar or turbulent.',
  about:
    'The Reynolds number compares inertia with viscosity in a moving fluid. In a round pipe, flow is usually smooth and laminar below about 2,300, unsettled up to about 4,000, and turbulent above. Give either the mean velocity or the flow rate. For a duct that isn’t round, enter its hydraulic diameter (4 × area ÷ wetted perimeter) and also its actual flow area. Without that area, flow rate and velocity are converted as if the duct were round.',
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
  equation:
    'Re = ρ × v × D ÷ µ\nv = Q ÷ A, with A = πD²/4 for a round pipe\nhydraulic diameter = 4A ÷ wetted perimeter',
  sources: [
    { title: 'Çengel and Cimbala, Fluid Mechanics: Fundamentals and Applications, chapter 8' },
  ],
  inputs: {
    diameter: f.number({
      label: 'Inside diameter',
      unit: 'mm',
      min: 0.01,
      max: 1e5,
      help: 'Hydraulic diameter for a duct that isn’t round.',
    }),
    velocity: optional(
      'Mean velocity',
      'm/s',
      1e-6,
      1000,
      'Give velocity or flow rate, and clear the other.',
    ),
    flow: optional('Flow rate', 'L/min', 1e-6, 1e9),
    ductArea: optional(
      'Flow area of a non-round duct',
      'cm²',
      1e-4,
      1e10,
      'Leave blank for a round pipe.',
    ),
    ...fluidInputs,
  },
  outputs: {
    reynolds: f.number({ label: 'Reynolds number' }),
    flowRegime: f.text({ label: 'Flow regime' }),
    speed: f.number({ label: 'Mean velocity', unit: 'm/s' }),
    rate: f.number({ label: 'Flow rate', unit: 'L/min' }),
    kinematic: f.number({ label: 'Kinematic viscosity', unit: 'mm²/s' }),
  },
  compute: ({ diameter, velocity, flow, ductArea, fluid, density, viscosity }) => {
    exactly(1, [velocity, flow], 'Enter either the velocity or the flow rate.');
    const { rho, mu } = fluidOf(fluid, density, viscosity);
    const d = diameter / 1000;
    const area = ductArea === null ? (Math.PI * d * d) / 4 : ductArea / 1e4;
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
    {
      title: 'Air in a 400 × 100 mm duct',
      inputs: { diameter: 160, flow: 18000, ductArea: 400, fluid: 'air' },
      outputs: { speed: 7.5, reynolds: 79823.2044 },
    },
  ],
  refusals: [{ inputs: { diameter: 10 }, message: 'either' }],
});
