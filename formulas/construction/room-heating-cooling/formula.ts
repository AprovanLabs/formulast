import { check, defineFormula, f } from 'formulast';
import { areaOut, areas, dim, SQFT, scale, unitsInput } from '../_shared/units';

const W_PER_BTU = 1055.05585262 / 3600;
// ENERGY STAR: upper bound in ft² and BTU/h.
const CHART = [
  [150, 5000],
  [250, 6000],
  [300, 7000],
  [350, 8000],
  [400, 9000],
  [450, 10000],
  [550, 12000],
  [700, 14000],
  [1000, 18000],
  [1200, 21000],
  [1400, 23000],
  [1500, 24000],
  [2000, 30000],
  [2500, 34000],
];

export default defineFormula({
  title: 'Room heating and cooling size',
  summary: 'Estimates cooling and heating capacity for one room in BTU/h and kilowatts.',
  about:
    'Cooling follows the ENERGY STAR chart for room air conditioners, which assumes an 8 ft (2.4 m) ceiling. Heavy shade cuts it by 10%, strong sun adds 10%, each person beyond two adds 600 BTU/h, and a kitchen adds 4,000. Rooms under 100 ft² get the smallest size. Heating uses a common rule of 10 W per ft² for supplemental heat and 15 W per ft² when the heater is the only source or the room is poorly insulated.',
  tags: [
    'btu',
    'air conditioner',
    'ac size',
    'heater size',
    'hvac',
    'room cooling',
    'space heater',
    'mini split',
    'tons of cooling',
    'what size ac do i need',
  ],
  equation:
    'cooling = chart BTU/h × sun factor + 600 × (people − 2) + 4,000 if kitchen\nheating (W) = ft² × 10 or 15',
  sources: [
    {
      title: 'ENERGY STAR, Room Air Conditioners sizing chart',
      url: 'https://www.energystar.gov/products/room_air_conditioners',
    },
    {
      title: 'Broan-NuTone, How do I determine the appropriate size heater for my room?',
      url: 'https://help.broan-nutone.com/en/wall-heaters/How-do-I-determine-the-appropriate-size-heater-for-my-room-2eaf',
    },
  ],
  caution:
    'These are rules of thumb for a single room. Have whole-house systems sized with a proper heat load calculation.',
  inputs: {
    units: unitsInput(),
    length: dim('Room length', 'm', 'ft', 0.5, 500),
    width: dim('Room width', 'm', 'ft', 0.5, 500),
    sun: f.choice({
      label: 'Sun exposure',
      default: 'normal',
      options: { normal: 'Average', shade: 'Heavily shaded', sunny: 'Very sunny' },
    }),
    people: f.integer({ label: 'People usually in the room', min: 0, max: 100, default: 2 }),
    kitchen: f.boolean({ label: 'Kitchen', default: false }),
    heating: f.choice({
      label: 'Heating need',
      default: 'supplemental',
      options: {
        supplemental: 'Supplemental heat',
        primary: 'Only heat source or poor insulation',
      },
    }),
  },
  outputs: {
    cooling: f.number({ label: 'Cooling capacity', unit: 'BTU/h', decimals: 0 }),
    coolingKw: f.number({ label: 'Cooling in kilowatts', unit: 'kW', decimals: 2 }),
    tons: f.number({ label: 'Cooling in tons', unit: 'tons', decimals: 2 }),
    heat: f.number({ label: 'Heating capacity', unit: 'W', decimals: 0 }),
    heatBtu: f.number({ label: 'Heating in BTU/h', unit: 'BTU/h', decimals: 0 }),
    ...areaOut,
  },
  headline: { units: { metric: 'coolingKw' } },
  compute: (i) => {
    const s = scale(i.units);
    const area = s.long(i.length) * s.long(i.width);
    const ft2 = area / SQFT;
    check(
      ft2 <= 2500 + 1e-6,
      'The chart covers rooms up to 2,500 ft² (232 m²). Split larger spaces or get a load calculation.',
      'length',
    );
    const base = (CHART.find(([top]) => ft2 < top - 1e-9) ?? CHART[CHART.length - 1])[1];
    const factor = { normal: 1, shade: 0.9, sunny: 1.1 }[i.sun];
    const cooling = base * factor + 600 * Math.max(0, i.people - 2) + (i.kitchen ? 4000 : 0);
    const heat = ft2 * (i.heating === 'primary' ? 15 : 10);
    return {
      cooling,
      coolingKw: (cooling * W_PER_BTU) / 1000,
      tons: cooling / 12000,
      heat,
      heatBtu: heat / W_PER_BTU,
      ...areas(area),
    };
  },
  examples: [
    {
      title: '5 × 4 m bedroom',
      inputs: { length: 5, width: 4 },
      outputs: { cooling: 6000, coolingKw: 1.7584, heat: 2152.78208 },
      tolerance: 0.001,
    },
    {
      title: 'Sunny 20 × 25 ft living room',
      inputs: {
        units: 'imperial',
        length: 25,
        width: 20,
        sun: 'sunny',
        people: 4,
        heating: 'primary',
      },
      outputs: { cooling: 14400, tons: 1.2, heat: 7500, heatBtu: 25591 },
      tolerance: 0.5,
    },
    {
      title: 'Shaded kitchen',
      inputs: { units: 'imperial', length: 15, width: 10, sun: 'shade', kitchen: true },
      outputs: { cooling: 9400 },
    },
  ],
  refusals: [{ inputs: { length: 20, width: 20 }, message: '2,500' }],
});
