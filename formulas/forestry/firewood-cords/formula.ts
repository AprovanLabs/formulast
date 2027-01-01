import { defineFormula, f } from 'formulast';
import { KG_PER_LB, M_PER_FT, M3_PER_FT3, measure, names, result, units } from '../_shared/common';
import data from './species.json';

/** Name, million Btu per cord, air-dry lb per cord, ease of splitting. */
const SPECIES = data as unknown as Record<string, [string, number, number, string]>;
const GJ_PER_MMBTU = 1.05505585262;

export default defineFormula({
  title: 'Firewood cords',
  summary: 'Works out how many cords are in a stack of firewood and how much heat the wood holds.',
  about:
    'A full cord is 128 cubic feet of neatly stacked wood, classically 4 ft high, 8 ft long, and 4 ft deep. A face cord, or rick, has the same 4 by 8 ft face but is only one piece deep, so three face cords of 16-inch wood make a full cord. Heat and weight are typical figures for air-dried wood. Denser species hold more heat per cord. Wet, crooked, or loosely piled wood gives less. Stove efficiency decides how much of that heat reaches the room: modern certified stoves often deliver 60 to 80%, open fireplaces far less.',
  tags: [
    'firewood',
    'cord of wood',
    'face cord',
    'how many cords',
    'btu',
    'wood stove',
    'rick',
    'heating',
  ],
  equation:
    'cords = length × height × depth (ft) ÷ 128\nface cords = length × height (ft) ÷ 32\nheat = cords × heat per cord\ndelivered heat = heat × stove efficiency',
  sources: [
    {
      title: 'Kuhns, M. and Schmidt, T. Wood Heating. Utah State University Extension',
      url: 'https://extension.usu.edu/forestry/resources/forest-products/wood-heating',
    },
  ],
  inputs: {
    units: units(),
    length: measure('ft', 'm', { label: 'Stack length', min: 0.5, max: 10000 }),
    height: measure('ft', 'm', { label: 'Stack height', min: 0.25, max: 50 }),
    piece: measure(
      'in',
      'cm',
      { label: 'Piece length', min: 4, max: 120, default: 16 },
      { min: 10, max: 300, default: 40 },
    ),
    rows: f.integer({
      label: 'Rows deep',
      min: 1,
      max: 100,
      default: 1,
      help: 'How many piece lengths deep the stack is.',
    }),
    species: f.choice({ label: 'Species', default: 'redOak', options: names(SPECIES) }),
    efficiency: f.percent({ label: 'Stove efficiency', min: 5, max: 100, default: 70 }),
    price: f.optional(f.money({ label: 'Price per full cord', min: 0, max: 10000 })),
  },
  outputs: {
    cords: f.number({ label: 'Full cords', unit: 'cords', decimals: 2 }),
    faceCords: f.number({ label: 'Face cords', unit: 'face cords', decimals: 2 }),
    volume: result('Stacked volume', 'ft³', 'm³', 1),
    heat: result('Heat in the wood', 'million Btu', 'GJ', 1),
    delivered: result('Heat delivered to the room', 'million Btu', 'GJ', 1),
    weight: result('Air-dry weight', 'lb', 'kg', 0),
    splitting: f.text({ label: 'Ease of splitting' }),
    cost: f.optional(f.money({ label: 'Cost' })),
    perHeat: f.optional(
      f.money({
        label: 'Cost per million Btu delivered',
        follows: { units: { metric: { label: 'Cost per GJ delivered' } } },
      }),
    ),
  },
  compute: (i) => {
    const us = i.units === 'us';
    const [, mmbtu, lb, splitting] = SPECIES[i.species] ?? SPECIES.redOak;
    const face = i.length * i.height * i.rows;
    const volume = face * (i.piece / (us ? 12 : 100));
    const cords = volume / (us ? 128 : 128 * M3_PER_FT3);
    const heat = cords * mmbtu * (us ? 1 : GJ_PER_MMBTU);
    const delivered = (heat * i.efficiency) / 100;
    const cost = i.price === null ? null : i.price * cords;
    return {
      cords,
      faceCords: face / (us ? 32 : 32 * M_PER_FT ** 2),
      volume,
      heat,
      delivered,
      weight: cords * lb * (us ? 1 : KG_PER_LB),
      splitting,
      cost,
      perHeat: cost === null ? null : cost / delivered,
    };
  },
  examples: [
    {
      title: 'Winter supply of red oak',
      inputs: { length: 24, height: 4, rows: 3, price: 300 },
      outputs: {
        cords: 3,
        faceCords: 9,
        volume: 384,
        heat: 73.8,
        delivered: 51.66,
        weight: 10584,
        cost: 900,
        perHeat: 17.42160279,
      },
    },
    {
      title: 'One standard cord of white ash',
      inputs: { length: 8, height: 4, piece: 48, species: 'whiteAsh' },
      outputs: { cords: 1, heat: 24.2, weight: 3472 },
    },
    {
      title: 'One face cord of Douglas-fir',
      inputs: { length: 8, height: 4, species: 'douglasFir', efficiency: 75 },
      outputs: { faceCords: 1, volume: 42.6666667, heat: 6.9, delivered: 5.175 },
    },
    {
      title: 'Metric stack of beech',
      inputs: { units: 'metric', length: 6, height: 1.5, rows: 2, species: 'beech', price: 350 },
      outputs: {
        cords: 1.986450003,
        faceCords: 6.054699609,
        volume: 7.2,
        heat: 57.6349318,
        delivered: 40.34445226,
        weight: 3387.905004,
        cost: 695.2575011,
        perHeat: 17.23303855,
      },
    },
  ],
});
