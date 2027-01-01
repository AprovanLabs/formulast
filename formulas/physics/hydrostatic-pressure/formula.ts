import { defineFormula, f, steps } from 'formulast';
import { gravity } from '../_shared/common';
import { densityOf, fluidInputs } from '../_shared/fluids';

export default defineFormula({
  title: 'Hydrostatic pressure',
  summary: 'Finds the pressure beneath the surface of a liquid, with and without the air above it.',
  about:
    'Pressure in a still liquid rises steadily with depth and does not depend on the shape of the container. Gauge pressure counts the liquid alone, and absolute pressure adds the air pressing on the surface. Density is held constant, which slightly understates pressure in the deep ocean.',
  tags: [
    'hydrostatic pressure',
    'water pressure',
    'depth',
    'gauge pressure',
    'diving',
    'fluids',
    'pressure',
    'pressure at depth',
  ],
  equation: 'gauge pressure = ρ·g·h\nabsolute pressure = p₀ + ρ·g·h\nforce = gauge pressure × area',
  caution:
    'A textbook estimate. Don’t rely on it for dive planning or for designing tanks and dams.',
  inputs: {
    depth: f.number({ label: 'Depth', unit: 'm', min: 0, max: 20000 }),
    ...fluidInputs(),
    surface: f.number({
      label: 'Pressure at the surface',
      unit: 'kPa',
      min: 0,
      max: 1e5,
      default: 101.325,
      advanced: true,
    }),
    area: f.number({
      label: 'Area pressed on',
      unit: 'm²',
      min: 0,
      max: 1e6,
      default: 1,
      advanced: true,
    }),
    gravity: gravity(),
  },
  outputs: {
    gauge: f.number({ label: 'Gauge pressure', unit: 'kPa' }),
    absolute: f.number({ label: 'Absolute pressure', unit: 'kPa' }),
    atmospheres: f.number({ label: 'Absolute pressure in atmospheres', unit: 'atm', decimals: 2 }),
    psi: f.number({ label: 'Gauge pressure in psi', unit: 'psi', decimals: 2 }),
    force: f.number({ label: 'Force from the liquid on that area', unit: 'N' }),
    profile: f.table({
      label: 'Pressure by depth',
      columns: {
        depth: f.number({ label: 'Depth', unit: 'm' }),
        pressure: f.number({ label: 'Absolute pressure', unit: 'kPa' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'profile',
    x: 'depth',
    y: ['pressure'],
    scale: 'fit',
    title: 'Pressure with depth',
  },
  compute: ({ depth, fluid, customDensity, surface, area, gravity: g }) => {
    const perMeter = (densityOf(fluid, customDensity) * g) / 1000;
    const gauge = perMeter * depth;
    const absolute = surface + gauge;
    return {
      gauge,
      absolute,
      atmospheres: absolute / 101.325,
      psi: gauge / 6.894757293168,
      force: gauge * 1000 * area,
      profile: steps(0, depth, 11).map((d) => ({ depth: d, pressure: surface + perMeter * d })),
    };
  },
  examples: [
    {
      title: '10 m down in the sea',
      inputs: { depth: 10, fluid: 'seawater' },
      outputs: { gauge: 100.518, absolute: 201.843, atmospheres: 1.99204 },
      tolerance: 0.001,
    },
    {
      title: 'Bottom of a 2 m pool',
      inputs: { depth: 2, area: 0.5 },
      outputs: { gauge: 19.6133, psi: 2.84467, force: 9806.65 },
      tolerance: 0.0001,
    },
    {
      title: 'Tank of a custom fluid',
      inputs: { depth: 3, fluid: 'custom', customDensity: 1200 },
      outputs: { gauge: 35.30394, absolute: 136.62894 },
    },
  ],
});
