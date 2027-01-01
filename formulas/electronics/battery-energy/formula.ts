import { check, defineFormula, f } from 'formulast';
import { oneOf } from '../_shared/circuits';

export default defineFormula({
  title: 'Battery energy',
  summary: 'Converts battery capacity between mAh and Wh and estimates how long charging takes.',
  about:
    'Milliamp-hours measure charge, so two batteries compare fairly only once voltage turns that into energy. Use the nominal voltage printed on the battery; power banks usually quote mAh at the 3.7 V of their cells, not the 5 V of the USB port. Charge time assumes a steady current into the battery. Lithium chargers taper off near full, so the last stretch takes longer than this. The travel note reflects US FAA limits for lithium-ion batteries.',
  tags: [
    'mah to wh',
    'wh to mah',
    'watt hours',
    'battery capacity',
    'charge time',
    'power bank',
    'c rate',
    'battery',
    'airline battery limit',
    'how many wh is my battery',
  ],
  equation:
    'Wh = V × mAh ÷ 1000\ncharge time = Ah × (target − start) ÷ (I × efficiency)\nC rate = I ÷ Ah',
  sources: [
    {
      title: 'FAA, Airline Passengers and Batteries',
      url: 'https://www.faa.gov/hazmat/packsafe/resources/airline-passengers-batteries',
    },
    {
      title: 'FAA PackSafe, Lithium batteries',
      url: 'https://www.faa.gov/hazmat/packsafe/lithium-batteries',
    },
  ],
  caution:
    'Spare lithium batteries and power banks must travel in carry-on bags only, and airlines may set stricter limits. Charge only within the rate the battery maker allows.',
  inputs: {
    voltage: f.number({
      label: 'Nominal voltage',
      unit: 'V',
      min: 0.5,
      max: 2000,
      help: 'About 3.6–3.7 V per lithium-ion cell, 3.2 V for LiFePO4, and 12 V for a car battery.',
    }),
    capacity: f.optional(
      f.number({ label: 'Capacity', unit: 'mAh', min: 1, max: 1e8, help: '1 Ah = 1,000 mAh.' }),
    ),
    energy: f.optional(f.number({ label: 'Energy', unit: 'Wh', min: 0.001, max: 1e6 })),
    charger: f.optional(
      f.number({
        label: 'Charging current',
        unit: 'A',
        min: 0.001,
        max: 2000,
        help: 'Optional. The current flowing into the battery.',
      }),
    ),
    start: f.percent({ label: 'Charge at start', min: 0, max: 99, default: 0 }),
    target: f.percent({ label: 'Charge wanted', min: 1, max: 100, default: 100 }),
    efficiency: f.percent({
      label: 'Charging efficiency',
      min: 30,
      max: 100,
      default: 90,
      advanced: true,
      help: 'Share of the charging current that ends up stored. Lead-acid is often nearer 80–85%.',
    }),
  },
  outputs: {
    wattHours: f.number({ label: 'Energy', unit: 'Wh' }),
    milliampHours: f.number({ label: 'Capacity', unit: 'mAh' }),
    ampHours: f.number({ label: 'Capacity in amp-hours', unit: 'Ah' }),
    kilojoules: f.number({ label: 'Energy in kilojoules', unit: 'kJ' }),
    chargeTime: f.optional(f.text({ label: 'Charging time' })),
    hours: f.optional(f.number({ label: 'Charging time in hours', unit: 'h', decimals: 2 })),
    cRate: f.optional(f.number({ label: 'Charge rate', unit: 'C', decimals: 2 })),
    note: f.optional(f.text({ label: 'Note' })),
    travel: f.text({ label: 'Air travel, if lithium-ion' }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  solve: { inputs: ['capacity', 'energy'], count: 1 },
  headline: 'solved',
  compute: ({ voltage, capacity, energy, charger, start, target, efficiency }) => {
    oneOf([capacity, energy], 'Enter either the capacity in mAh or the energy in Wh.');
    check(target > start, 'The charge wanted must be above the charge at start.', 'target');
    const ah = capacity === null ? energy! / voltage : capacity / 1000;
    const wh = energy === null ? ah * voltage : energy;
    const hours =
      charger === null ? null : (ah * (target - start)) / 100 / (charger * (efficiency / 100));
    let chargeTime: string | null = null;
    if (hours !== null) {
      const minutes = Math.round(hours * 60);
      chargeTime =
        minutes < 1
          ? 'Under a minute'
          : minutes < 60
            ? `${minutes} min`
            : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
    }
    return {
      wattHours: wh,
      milliampHours: ah * 1000,
      ampHours: ah,
      kilojoules: wh * 3.6,
      chargeTime,
      hours,
      cRate: charger === null ? null : charger / ah,
      note:
        charger !== null && charger / ah > 1
          ? 'Above 1 C, which is faster than many batteries accept. Check the maker’s maximum charge rate.'
          : null,
      travel:
        wh <= 100
          ? 'Within the usual 100 Wh limit. Spares and power banks go in carry-on only.'
          : wh <= 160
            ? 'Needs airline approval (over 100 Wh, up to 160 Wh). At most two spares per person, in carry-on only.'
            : 'Over the 160 Wh limit for passengers',
      solved: capacity === null ? 'milliampHours' : 'wattHours',
    };
  },
  examples: [
    {
      title: '20,000 mAh power bank',
      inputs: { voltage: 3.7, capacity: 20000, charger: 4, start: 10 },
      outputs: { wattHours: 74, hours: 5, chargeTime: '5 h 0 min', cRate: 0.2 },
    },
    {
      title: 'FAA example: 12 V, 8 Ah',
      inputs: { voltage: 12, capacity: 8000 },
      outputs: { wattHours: 96, kilojoules: 345.6, hours: null },
    },
    {
      title: 'Laptop battery from its watt-hours',
      inputs: { voltage: 11.4, energy: 57, charger: 2.5, efficiency: 100, target: 80 },
      outputs: { milliampHours: 5000, hours: 1.6, chargeTime: '1 h 36 min' },
    },
    {
      title: '12.8 V 100 Ah storage battery',
      inputs: { voltage: 12.8, capacity: 100000 },
      outputs: { wattHours: 1280, travel: 'Over the 160 Wh limit for passengers' },
    },
    {
      title: 'Power bank with no charger given',
      inputs: { voltage: 3.7, capacity: 20000 },
      outputs: {
        wattHours: 74,
        note: null,
        travel: 'Within the usual 100 Wh limit. Spares and power banks go in carry-on only.',
      },
    },
    {
      title: '150 Wh spare battery',
      inputs: { voltage: 15, capacity: 10000 },
      outputs: {
        wattHours: 150,
        travel:
          'Needs airline approval (over 100 Wh, up to 160 Wh). At most two spares per person, in carry-on only.',
      },
    },
    {
      title: 'Charging far too fast',
      inputs: { voltage: 3.7, capacity: 3000, charger: 30 },
      outputs: {
        cRate: 10,
        hours: 0.111111111,
        chargeTime: '7 min',
        note: 'Above 1 C, which is faster than many batteries accept. Check the maker’s maximum charge rate.',
      },
    },
  ],
  refusals: [
    { inputs: { voltage: 12 }, message: 'either' },
    { inputs: { voltage: 12, capacity: 1000, start: 50, target: 40 }, message: 'above' },
  ],
});
