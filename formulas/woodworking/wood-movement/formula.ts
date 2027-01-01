import { defineFormula, f } from 'formulast';
import { emc, SPECIES, type Species, speciesOptions } from '../_shared/handbook-species';
import { handbook, need, sized, sizedOut, tape, tapeOut, unitsInput } from '../_shared/shop-units';

const ROOM = 21; // °C, about 70 °F

export default defineFormula({
  title: 'Wood movement',
  summary:
    'Estimates how much a solid wood panel swells or shrinks across the grain as its moisture changes.',
  about:
    'Use this to leave room for tabletops, door panels, and breadboard ends. It applies the Wood Handbook’s dimensional change coefficients, which are meant for moisture contents between 6% and 14%. Flatsawn boards move by the tangential coefficient and quartersawn boards by the radial one; the riftsawn option averages the two as a rough guide. Humidity is turned into equilibrium moisture at about 70 °F (21 °C), which assumes the wood stays in that air long enough to settle. Real boards vary by around 15%, and finishes slow the change. Movement along the grain is ignored.',
  tags: [
    'wood movement',
    'wood expansion',
    'wood shrinkage',
    'seasonal movement',
    'tabletop expansion',
    'quartersawn',
    'flatsawn',
    'how much will wood move',
  ],
  equation:
    'ΔD = D × C × (M₂ − M₁)\nD: starting width, C: coefficient per 1% moisture, M: moisture content in %\nnew width = D + ΔD',
  sources: [handbook('Eq. 13–3 and Table 13–5'), handbook('Eq. 4–5, equilibrium moisture content')],
  inputs: {
    units: unitsInput(),
    width: sized('Width across the grain', [0.5, 240], [10, 6000], {
      help: 'Measured now, at the starting moisture.',
    }),
    species: f.choice<Species | 'custom'>({
      label: 'Species',
      options: { ...speciesOptions, custom: 'Other (enter a coefficient)' },
      default: 'redOak',
    }),
    customCoefficient: f.optional(
      f.number({
        label: 'Custom coefficient',
        min: 0.0001,
        max: 0.01,
        when: { species: 'custom' },
        help: 'Change in width per unit width for each 1% change in moisture, such as 0.0025.',
      }),
    ),
    cut: f.choice({
      label: 'Cut',
      options: {
        flatsawn: 'Flatsawn (tangential)',
        quartersawn: 'Quartersawn (radial)',
        riftsawn: 'Riftsawn (midpoint estimate)',
      },
      default: 'flatsawn',
      when: { species: Object.keys(SPECIES) },
    }),
    basis: f.choice({
      label: 'Describe the change by',
      options: {
        moisture: 'Moisture content of the wood',
        humidity: 'Relative humidity of the air',
      },
      default: 'moisture',
    }),
    startMoisture: f.percent({
      label: 'Moisture content now',
      min: 4,
      max: 20,
      default: 7,
      when: { basis: 'moisture' },
    }),
    endMoisture: f.percent({
      label: 'Moisture content later',
      min: 4,
      max: 20,
      default: 11,
      when: { basis: 'moisture' },
    }),
    startHumidity: f.percent({
      label: 'Relative humidity now',
      min: 15,
      max: 85,
      default: 35,
      when: { basis: 'humidity' },
    }),
    endHumidity: f.percent({
      label: 'Relative humidity later',
      min: 15,
      max: 85,
      default: 60,
      when: { basis: 'humidity' },
    }),
    fixedAt: f.choice({
      label: 'Panel is held at',
      options: { center: 'The center', edge: 'One edge' },
      default: 'center',
      advanced: true,
    }),
  },
  outputs: {
    change: sizedOut('Change in width', { help: 'Positive means swelling, negative shrinking.' }),
    changeFraction: tapeOut('Change', 64),
    newWidth: sizedOut('New width'),
    edgeTravel: sizedOut('Travel at each free edge'),
    moistureUsed: f.text({ label: 'Moisture content change' }),
    coefficient: f.number({ label: 'Coefficient per 1% moisture', decimals: 5 }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    let c: number;
    if (i.species === 'custom') c = need(i.customCoefficient, 'customCoefficient', 'coefficient');
    else {
      const [, r, t] = SPECIES[i.species];
      c = i.cut === 'flatsawn' ? t : i.cut === 'quartersawn' ? r : (r + t) / 2;
    }
    const air = i.basis === 'humidity';
    const m1 = air ? emc(ROOM, i.startHumidity) : i.startMoisture;
    const m2 = air ? emc(ROOM, i.endHumidity) : i.endMoisture;
    const change = i.width * c * (m2 - m1);
    const outside = [m1, m2].some((m) => m < 6 || m > 14);
    return {
      change,
      changeFraction: tape(i.units, change, 64),
      newWidth: i.width + change,
      edgeTravel: i.fixedAt === 'center' ? change / 2 : change,
      moistureUsed: `${m1.toFixed(1)}% to ${m2.toFixed(1)}%`,
      coefficient: c,
      note: outside
        ? 'Outside the 6% to 14% range these coefficients were made for, so treat this as a rougher estimate.'
        : null,
    };
  },
  examples: [
    {
      title: 'Red oak tabletop, winter to summer',
      inputs: { width: 36 },
      outputs: {
        change: 0.43776,
        newWidth: 36.43776,
        edgeTravel: 0.21888,
        coefficient: 0.00304,
        changeFraction: '7/16″',
      },
      tolerance: 1e-5,
    },
    {
      title: 'Wood Handbook example: white fir board',
      inputs: {
        units: 'metric',
        width: 232,
        species: 'whiteFir',
        startMoisture: 8,
        endMoisture: 11,
      },
      outputs: { change: 1.705, newWidth: 233.7 },
      tolerance: 0.01,
    },
    {
      title: 'Wood Handbook example in inches',
      inputs: { width: 9.15, species: 'whiteFir', startMoisture: 8, endMoisture: 11 },
      outputs: { change: 0.06725 },
      tolerance: 1e-5,
    },
    {
      title: 'Quartersawn white oak shrinking',
      inputs: {
        width: 14,
        species: 'whiteOak',
        cut: 'quartersawn',
        startMoisture: 10,
        endMoisture: 6,
        fixedAt: 'edge',
      },
      outputs: { change: -0.10864, newWidth: 13.89136, edgeTravel: -0.10864, coefficient: 0.00194 },
      tolerance: 1e-5,
    },
    {
      title: 'Walnut panel from humidity',
      inputs: {
        units: 'metric',
        width: 400,
        species: 'walnut',
        basis: 'humidity',
        startHumidity: 30,
        endHumidity: 65,
      },
      outputs: {
        change: 6.346388,
        newWidth: 406.346388,
        edgeTravel: 3.173194,
        coefficient: 0.00274,
        moistureUsed: '6.2% to 12.0%',
      },
      tolerance: 0.0001,
    },
    {
      title: 'Custom coefficient',
      inputs: {
        width: 20,
        species: 'custom',
        customCoefficient: 0.0025,
        startMoisture: 8,
        endMoisture: 16,
      },
      outputs: { change: 0.4, newWidth: 20.4, edgeTravel: 0.2, coefficient: 0.0025 },
      tolerance: 1e-5,
    },
  ],
  refusals: [{ inputs: { width: 20, species: 'custom' }, message: 'coefficient' }],
});
