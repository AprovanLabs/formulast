import { check, defineFormula, f } from 'formulast';
import { labels, M, measure, must, SQFT, unitsInput, up } from '../_shared/measures';

// Typical maintained illuminance in lux.
const ROOMS = {
  living: ['Living room (150 lux)', 150],
  bedroom: ['Bedroom (100 lux)', 100],
  hall: ['Hallway (100 lux)', 100],
  dining: ['Dining room (200 lux)', 200],
  bathroom: ['Bathroom (200 lux)', 200],
  kitchen: ['Kitchen (300 lux)', 300],
  office: ['Office or study (500 lux)', 500],
  workshop: ['Workshop (500 lux)', 500],
  custom: ['Custom level', 0],
} as const;
const LUX = measure('lux', 'fc', 1 / SQFT);
const DENSITY = measure('W/m²', 'W/ft²', 1 / SQFT);

export default defineFormula({
  title: 'Room lighting',
  summary:
    'Estimates the lumens and number of light fixtures a room needs for a target brightness.',
  about:
    'Uses the lumen method. Not all the light from a fixture reaches the working surface: the utilization factor is the share that does, often 0.5 to 0.7 in rooms with light walls and less in small or dark ones. The maintenance factor allows for dirt and aging. Preset levels are typical starting points. Simple rules that multiply area by footcandles skip both losses, so this gives a higher count; set both factors to 1 to match them. The result is an average and says nothing about glare or dark corners.',
  tags: [
    'lumens',
    'lighting',
    'lux',
    'footcandles',
    'lumen method',
    'recessed lights',
    'light fixtures',
    'illuminance',
    'how many lumens do i need',
  ],
  equation:
    'lumens = E × area ÷ (UF × MF)\nfixtures = ceil(lumens ÷ lumens per fixture)\nE = maintained illuminance, UF = utilization, MF = maintenance',
  sources: [
    { title: 'CIBSE SLL Code for Lighting, lumen method' },
    { title: 'IES Lighting Handbook, zonal cavity (lumen) method' },
  ],
  inputs: {
    units: unitsInput('m, lux', 'ft, fc'),
    length: M.m.need('Room length', 0.5, 500),
    width: M.m.need('Room width', 0.5, 500),
    room: f.choice({ label: 'Room', default: 'living', options: labels(ROOMS) }),
    level: LUX.opt('Target light level', 5, 10000, { when: { room: 'custom' }, us: [0.5, 1000] }),
    lumens: f.number({
      label: 'Light per fixture',
      unit: 'lm',
      min: 10,
      max: 500000,
      default: 800,
      help: 'About 800 lm for a 60 W-equivalent LED bulb.',
    }),
    watts: f.optional(f.number({ label: 'Power per fixture', unit: 'W', min: 0.1, max: 10000 })),
    uf: f.number({ label: 'Utilization factor', min: 0.1, max: 1.2, step: 0.05, default: 0.6 }),
    mf: f.number({ label: 'Maintenance factor', min: 0.3, max: 1, step: 0.05, default: 0.8 }),
  },
  outputs: {
    fixtures: f.integer({ label: 'Fixtures needed' }),
    total: f.number({ label: 'Lumens needed from fixtures', unit: 'lm', decimals: 0 }),
    target: LUX.out('Target light level', 0, { decimals: 1 }),
    achieved: LUX.out('Level with that many fixtures', 0, { decimals: 1 }),
    grid: f.text({ label: 'Even grid' }),
    gridCount: f.integer({ label: 'Fixtures in the grid' }),
    power: f.optional(f.number({ label: 'Total power', unit: 'W', decimals: 0 })),
    density: DENSITY.outOpt('Power per unit area', 1, { decimals: 2 }),
  },
  compute: (i) => {
    const u = i.units;
    const l = M.m.si(i.length, u);
    const w = M.m.si(i.width, u);
    const area = l * w;
    const e =
      i.room === 'custom'
        ? LUX.si(must(i.level, 'level', 'target light level'), u)
        : ROOMS[i.room][1];
    const k = i.uf * i.mf;
    const total = (e * area) / k;
    const n = up(total / i.lumens);
    check(
      n <= 100000,
      'That takes more than 100,000 fixtures. Choose a brighter fixture.',
      'lumens',
    );
    // The grid with the fewest spare fixtures whose cells stay close to square.
    let best = [n, 1];
    let score = Infinity;
    const ideal = Math.sqrt((n * w) / l);
    for (let r = Math.max(1, Math.floor(ideal) - 2); r <= Math.ceil(ideal) + 2; r++) {
      const c = up(n / r);
      const s = c * r - n + n * 0.5 * Math.abs(Math.log(l / c / (w / r)));
      if (s < score) {
        score = s;
        best = [c, r];
      }
    }
    return {
      fixtures: n,
      total,
      target: LUX.show(e, u),
      achieved: LUX.show((n * i.lumens * k) / area, u),
      grid: `${best[0]} along the length × ${best[1]} across`,
      gridCount: best[0] * best[1],
      power: i.watts === null ? null : n * i.watts,
      density: i.watts === null ? null : DENSITY.show((n * i.watts) / area, u),
    };
  },
  examples: [
    {
      title: '5 × 4 m living room',
      inputs: { length: 5, width: 4, watts: 9 },
      outputs: { total: 6250, fixtures: 8, achieved: 153.6, power: 72, density: 3.6 },
    },
    {
      title: '20 × 12 m office at 500 lux',
      inputs: { length: 20, width: 12, room: 'office', lumens: 5000, watts: 40 },
      outputs: { fixtures: 50, achieved: 500, power: 2000, density: 8.3333, gridCount: 50 },
      tolerance: 0.0001,
    },
    {
      title: '12 × 10 ft room at 20 fc, no losses',
      inputs: { units: 'imperial', length: 12, width: 10, room: 'custom', level: 20, uf: 1, mf: 1 },
      outputs: { total: 2400, fixtures: 3, achieved: 20 },
    },
  ],
  refusals: [{ inputs: { length: 4, width: 4, room: 'custom' }, message: 'target' }],
});
