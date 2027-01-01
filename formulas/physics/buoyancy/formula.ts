import { defineFormula, f } from 'formulast';
import { gravity } from '../_shared/common';
import { densityOf, fluidInputs } from '../_shared/fluids';

export default defineFormula({
  title: 'Buoyancy',
  summary: 'Finds the buoyant force on an object and how much of it sits below the surface.',
  about:
    'By Archimedes’ principle, a fluid pushes up with the weight of the fluid an object displaces. An object floats when its average density is lower than the fluid’s. For hollow things such as boats, use the whole enclosed volume. The result ignores surface tension and assumes the object is sealed and the fluid is still.',
  tags: [
    'buoyancy',
    'archimedes',
    'float',
    'sink',
    'displacement',
    'density',
    'fluids',
    'will it float or sink',
  ],
  equation: 'F = ρ·V·g\nfraction submerged = ρ object ÷ ρ fluid\napparent weight = m·g − F',
  inputs: {
    mass: f.number({ label: 'Object mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    volume: f.number({
      label: 'Object volume',
      unit: 'L',
      min: 1e-6,
      max: 1e12,
      help: '1 liter is 1,000 cm³.',
    }),
    ...fluidInputs(),
    gravity: gravity(),
  },
  outputs: {
    outcome: f.text({ label: 'Outcome' }),
    submerged: f.percent({ label: 'Share below the surface', decimals: 1 }),
    buoyant: f.number({ label: 'Buoyant force at rest', unit: 'N' }),
    fullForce: f.number({ label: 'Buoyant force fully submerged', unit: 'N' }),
    apparent: f.number({
      label: 'Apparent weight under the surface',
      unit: 'N',
      help: 'Negative means it must be held down.',
    }),
    spare: f.number({ label: 'Extra load before sinking', unit: 'kg' }),
    density: f.number({ label: 'Object density', unit: 'kg/m³' }),
  },
  compute: ({ mass, volume, fluid, customDensity, gravity: g }) => {
    const rho = densityOf(fluid, customDensity);
    const V = volume / 1000;
    const density = mass / V;
    const fullForce = rho * V * g;
    const weight = mass * g;
    const ratio = density / rho;
    return {
      outcome: Math.abs(ratio - 1) < 1e-9 ? 'Neutrally buoyant' : ratio < 1 ? 'Floats' : 'Sinks',
      submerged: Math.min(1, ratio) * 100,
      buoyant: Math.min(weight, fullForce),
      fullForce,
      apparent: weight - fullForce,
      spare: Math.max(0, rho * V - mass),
      density,
    };
  },
  examples: [
    {
      title: 'Wooden block in water',
      inputs: { mass: 6, volume: 10 },
      outputs: { outcome: 'Floats', submerged: 60, buoyant: 58.8399, spare: 4, density: 600 },
    },
    {
      title: 'Steel block in water',
      inputs: { mass: 7.8, volume: 1 },
      outputs: { outcome: 'Sinks', submerged: 100, buoyant: 9.80665, apparent: 66.68522, spare: 0 },
      tolerance: 0.00001,
    },
    {
      title: 'Ice in seawater',
      inputs: { mass: 917, volume: 1000, fluid: 'seawater' },
      outputs: { submerged: 89.4634 },
      tolerance: 0.0001,
    },
    {
      title: 'Floating in a custom fluid',
      inputs: { mass: 6, volume: 10, fluid: 'custom', customDensity: 1200 },
      outputs: { outcome: 'Floats', submerged: 50, spare: 6 },
    },
  ],
  refusals: [{ inputs: { mass: 1, volume: 1, fluid: 'custom' }, message: 'density' }],
});
