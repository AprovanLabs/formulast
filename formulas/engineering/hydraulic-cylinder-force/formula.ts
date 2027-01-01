import { check, defineFormula, f } from 'formulast';
import { optional } from '../_shared/common';

export default defineFormula({
  title: 'Hydraulic cylinder force',
  summary: 'Finds push and pull force, and travel speed, of a hydraulic or pneumatic cylinder.',
  about:
    'Cylinder force is pressure times piston area. On the return stroke the rod takes up part of that area, so the cylinder pulls with less force and moves faster for the same flow. Seal friction typically costs 5 to 10%. The same arithmetic gives the theoretical force of an air cylinder, though its speed depends on more than flow.',
  tags: [
    'hydraulic cylinder',
    'cylinder force',
    'piston',
    'ram',
    'pneumatic cylinder',
    'actuator',
    'hydraulics',
    'how much force does it give',
  ],
  equation: 'A push = πD²/4, A pull = π(D² − d²)/4\nF = p × A × efficiency\nspeed = Q ÷ A',
  inputs: {
    bore: f.number({ label: 'Bore diameter', unit: 'mm', min: 1, max: 5000 }),
    rod: f.number({ label: 'Rod diameter', unit: 'mm', min: 0, max: 5000 }),
    pressure: f.number({ label: 'Pressure', unit: 'bar', min: 0.01, max: 10000 }),
    flow: optional('Flow rate', 'L/min', 0.001, 1e5, 'Optional. Adds travel speed.'),
    efficiency: f.percent({
      label: 'Mechanical efficiency',
      min: 10,
      max: 100,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    push: f.number({ label: 'Push force', unit: 'kN', decimals: 2 }),
    pull: f.number({ label: 'Pull force', unit: 'kN', decimals: 2 }),
    tonnes: f.number({ label: 'Push force in tonnes-force', unit: 'tf', decimals: 2 }),
    lbf: f.number({ label: 'Push force in lbf', unit: 'lbf', decimals: 0 }),
    extend: f.optional(f.number({ label: 'Extension speed', unit: 'mm/s', decimals: 1 })),
    retract: f.optional(f.number({ label: 'Retraction speed', unit: 'mm/s', decimals: 1 })),
    ratio: f.number({ label: 'Area ratio', decimals: 2 }),
  },
  compute: ({ bore, rod, pressure, flow, efficiency }) => {
    check(rod < bore, 'The rod must be narrower than the bore.', 'rod');
    const a = (Math.PI * bore * bore) / 4;
    const b = a - (Math.PI * rod * rod) / 4;
    const p = (pressure / 10) * (efficiency / 100); // N/mm²
    const q = flow === null ? null : (flow * 1e6) / 60;
    const push = a * p;
    return {
      push: push / 1000,
      pull: (b * p) / 1000,
      tonnes: push / 9806.65,
      lbf: push / 4.4482216152605,
      extend: q === null ? null : q / a,
      retract: q === null ? null : q / b,
      ratio: a / b,
    };
  },
  examples: [
    {
      title: '63/36 mm cylinder at 160 bar',
      inputs: { bore: 63, rod: 36, pressure: 160, flow: 20 },
      outputs: {
        push: 49.875925,
        pull: 33.5899087,
        extend: 106.932019,
      },
    },
    {
      title: 'Air cylinder, 90% efficiency',
      inputs: { bore: 50, rod: 20, pressure: 6, efficiency: 90 },
      outputs: { push: 1.06028752, extend: null },
    },
  ],
  refusals: [{ inputs: { bore: 50, rod: 50, pressure: 100 }, message: 'narrower' }],
});
