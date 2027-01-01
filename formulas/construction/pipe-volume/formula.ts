import { defineFormula, f } from 'formulast';
import { labels, M, measure, must, unitsInput } from '../_shared/measures';

const PER = measure('L/m', 'gal/ft', 3.785411784 / 0.3048);
const inch = (label: string, d: number) => [label, d * 25.4] as const;
// Inside diameters in mm.
const PIPES = {
  auto: ['Typical for the units (22 mm or ¾ in copper)', 0],
  cuL12: inch('Copper L ½ in', 0.545),
  cuL34: inch('Copper L ¾ in', 0.785),
  cuL1: inch('Copper L 1 in', 1.025),
  cuL114: inch('Copper L 1¼ in', 1.265),
  cuL112: inch('Copper L 1½ in', 1.505),
  cuL2: inch('Copper L 2 in', 1.985),
  cuM12: inch('Copper M ½ in', 0.569),
  cuM34: inch('Copper M ¾ in', 0.811),
  cuM1: inch('Copper M 1 in', 1.055),
  pex12: inch('PEX ½ in', 0.475),
  pex34: inch('PEX ¾ in', 0.671),
  pex1: inch('PEX 1 in', 0.862),
  s40x12: inch('Schedule 40 ½ in', 0.622),
  s40x34: inch('Schedule 40 ¾ in', 0.824),
  s40x1: inch('Schedule 40 1 in', 1.049),
  s40x114: inch('Schedule 40 1¼ in', 1.38),
  s40x112: inch('Schedule 40 1½ in', 1.61),
  s40x2: inch('Schedule 40 2 in', 2.067),
  s40x3: inch('Schedule 40 3 in', 3.068),
  s40x4: inch('Schedule 40 4 in', 4.026),
  s40x6: inch('Schedule 40 6 in', 6.065),
  s40x8: inch('Schedule 40 8 in', 7.981),
  m15: ['Metric copper 15 mm', 13.6],
  m22: ['Metric copper 22 mm', 20.2],
  m28: ['Metric copper 28 mm', 26.2],
  p16: ['Metric PEX 16 × 2 mm', 12],
  p20: ['Metric PEX 20 × 2 mm', 16],
  p25: ['Metric PEX 25 × 2.3 mm', 20.4],
  p32: ['Metric PEX 32 × 2.9 mm', 26.2],
  w4: inch('Well casing 4 in', 4),
  w5: inch('Well casing 5 in', 5),
  w6: inch('Well casing 6 in', 6),
  w8: inch('Well casing 8 in', 8),
  w100: ['Well casing 100 mm', 100],
  w125: ['Well casing 125 mm', 125],
  w150: ['Well casing 150 mm', 150],
  custom: ['Custom inside diameter', 0],
} as const;

export default defineFormula({
  title: 'Pipe and well volume',
  summary:
    'Works out how much water a pipe run or well casing holds from its nominal size and length.',
  about:
    'Nominal pipe sizes differ from the real bore, so each preset uses the inside diameter for that material. For a well, enter only the depth of standing water: total depth minus the depth to the water surface. Add a flow rate to see how long water takes to pass through, which is roughly the wait for hot water at a distant tap. Volumes for purging or disinfecting a well are often several times the standing volume. Real bores vary a little by maker, and the well presets take the nominal size as the bore.',
  tags: [
    'pipe volume',
    'well volume',
    'well casing',
    'gallons per foot',
    'water in pipe',
    'plumbing',
    'pex',
    'copper pipe',
    'how much water is in my well',
  ],
  equation:
    'volume = π ÷ 4 × inside diameter² × length\ntime to fill = volume ÷ flow\nwater mass ≈ 1 kg per liter',
  sources: [
    {
      title: 'Copper Development Association, The Copper Tube Handbook',
    },
    { title: 'ASME B36.10M and ASTM D1785, Schedule 40 pipe dimensions' },
  ],
  inputs: {
    units: unitsInput('m, L', 'ft, gal'),
    pipe: f.choice({ label: 'Pipe or casing', default: 'auto', options: labels(PIPES) }),
    bore: M.mm.opt('Inside diameter', 1, 5000, { when: { pipe: 'custom' } }),
    length: M.m.need('Length or depth of water', 0.01, 100000),
    flow: M.flow.opt('Flow rate', 0.01, 100000, {
      help: 'Optional. Gives the time to fill or flush.',
    }),
    volumes: f.number({
      label: 'Volumes to flush',
      min: 1,
      max: 100,
      default: 1,
      advanced: true,
      help: 'Well sampling often purges three volumes.',
    }),
  },
  outputs: {
    volume: M.liters.out('Water held', 1, { decimals: 2 }),
    perLength: PER.out('Water per unit length', 3),
    diameter: M.mm.out('Inside diameter used', 1, { decimals: 3 }),
    mass: M.kg.out('Mass of water', 1),
    flush: M.liters.outOpt('Water to flush', 1),
    minutes: f.optional(f.number({ label: 'Time at that flow', unit: 'min', decimals: 1 })),
  },
  compute: (i) => {
    const u = i.units;
    const d =
      i.pipe === 'custom'
        ? M.mm.si(must(i.bore, 'bore', 'inside diameter'), u)
        : PIPES[i.pipe === 'auto' ? (u === 'imperial' ? 'cuL34' : 'm22') : i.pipe][1];
    const per = (Math.PI / 4) * (d / 1000) ** 2 * 1000;
    const v = per * M.m.si(i.length, u);
    const total = v * i.volumes;
    return {
      volume: M.liters.show(v, u),
      perLength: PER.show(per, u),
      diameter: M.mm.show(d, u),
      mass: M.kg.show(v, u),
      flush: i.volumes === 1 ? null : M.liters.show(total, u),
      minutes: i.flow === null ? null : total / M.flow.si(i.flow, u),
    };
  },
  examples: [
    {
      title: '100 ft of ¾ in copper',
      inputs: { units: 'imperial', length: 100, flow: 2 },
      outputs: { volume: 2.5142, perLength: 0.0251, minutes: 1.2571 },
      tolerance: 0.0001,
    },
    {
      title: '6 in well with 100 ft of water',
      inputs: { units: 'imperial', pipe: 'w6', length: 100, volumes: 3, flow: 10 },
      outputs: { volume: 146.8797, perLength: 1.4688, flush: 440.639, minutes: 44.0639 },
      tolerance: 0.0001,
    },
    {
      title: 'Custom 20 mm bore',
      inputs: { pipe: 'custom', bore: 20, length: 25 },
      outputs: { volume: 7.854, perLength: 0.3142, mass: 7.854 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { pipe: 'custom', length: 10 }, message: 'inside diameter' }],
});
