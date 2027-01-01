import { check, defineFormula, f, sum } from 'formulast';
import { INSTALL_CAUTION } from '../_shared/circuits';

const va = (label: string, help?: string) =>
  f.number({ label, unit: 'VA', min: 0, max: 500000, default: 0, help });

export default defineFormula({
  title: 'Residential service load',
  summary:
    'Estimates the electrical service a house needs from its floor area and major appliances.',
  about:
    'Follows the NEC optional method for one dwelling on a single 120/240 V or 208Y/120 V three-wire service of 100 A or more. General loads are counted in full up to a threshold and at 40% beyond it. Only the larger of cooling and heating is added. The 2026 edition lowered the lighting allowance and the threshold and counts EV charging in full at its nameplate rating. The 2023 text doesn’t name EV charging; folding it into general loads is the common reading, though some inspectors count it in full. Use the edition your jurisdiction enforces. Existing homes and multifamily buildings have other methods, and thermal storage or continuous heat counts in full.',
  tags: [
    'load calculation',
    'service size',
    'electrical service',
    'panel upgrade',
    'nec 220.82',
    'optional method',
    'demand load',
    'ev charger',
    'what size electrical service',
  ],
  equation:
    'general = area × VA/ft² + circuits × 1500 + appliances\ndemand = first part × 100% + rest × 40%\nclimate = larger of cooling and heating\ntotal = demand + climate + EV (2026)\nI = total ÷ V',
  sources: [
    {
      title:
        'Mike Holt, Electrical Exam Preparation (2026 NEC), Unit 6: Dwelling Unit Calculations',
      url: 'https://www.mikeholt.com/instructor2/img/product/pdf/2678e0acc0def6f177511dfdc4fe0e28.pdf',
    },
    {
      title: 'NAHB, Significant changes to the 2026 National Electrical Code',
      url: 'https://www.nahb.org/-/media/NAHB/advocacy/docs/top-priorities/codes/code-adoption/2026-nec-signficant-changes.pdf',
    },
    { title: 'NFPA 70 (NEC) 2023, 220.82 and 220.57; 2026, 120.82 and 120.57' },
  ],
  caution: INSTALL_CAUTION,
  inputs: {
    edition: f.choice({
      label: 'NEC edition',
      default: 'nec2023',
      options: { nec2023: '2023 (220.82)', nec2026: '2026 (120.82)' },
    }),
    area: f.number({
      label: 'Floor area',
      unit: 'ft²',
      min: 100,
      max: 50000,
      help: 'From outside dimensions, leaving out open porches, garages, and unfinished space not adaptable for future use.',
      follows: {
        edition: {
          nec2026: {
            help: 'From outside dimensions, leaving out open porches, detached garages, and unfinished space not adaptable for future use.',
          },
        },
      },
    }),
    appliances: f.table({
      label: 'Fixed appliances',
      max: 40,
      help: 'Nameplate ratings of the range, dryer, water heater, dishwasher, and other fixed loads. Leave out heating, cooling, and EV charging.',
      columns: {
        name: f.text({ label: 'Appliance', maxLength: 60, default: 'Appliance' }),
        load: f.number({ label: 'Rating', unit: 'VA', min: 0, max: 200000 }),
      },
    }),
    circuits: f.integer({
      label: 'Kitchen and laundry circuits',
      min: 0,
      max: 20,
      default: 3,
      help: 'Usually two small-appliance circuits and one laundry circuit.',
    }),
    cooling: va('Air conditioning', 'Nameplate rating. For a heat pump, enter its cooling rating.'),
    heating: f.choice({
      label: 'Electric heating',
      options: {
        none: 'None',
        resistance: 'Electric resistance heat',
        heatPump: 'Heat pump',
      },
    }),
    heat: f.number({
      label: 'Total heating rating',
      unit: 'VA',
      min: 0,
      max: 500000,
      default: 0,
      when: { heating: ['resistance', 'heatPump'] },
      follows: { heating: { heatPump: { label: 'Heat pump compressor rating' } } },
    }),
    zones: f.integer({
      label: 'Separately controlled heating units',
      min: 1,
      max: 100,
      default: 1,
      when: { heating: 'resistance' },
    }),
    backup: f.number({
      label: 'Supplemental electric heat',
      unit: 'VA',
      min: 0,
      max: 500000,
      default: 0,
      when: { heating: 'heatPump' },
    }),
    ev: f.number({
      label: 'EV charger',
      unit: 'VA',
      min: 0,
      max: 500000,
      default: 0,
      help: 'Nameplate rating. At least 7,200 VA is counted under the 2023 edition.',
      follows: {
        edition: {
          nec2026: {
            help: 'Nameplate rating of the charging equipment. Enter 7200 if the rating is unknown.',
          },
        },
      },
    }),
    voltage: f.number({ label: 'Service voltage', unit: 'V', min: 100, max: 600, default: 240 }),
    density: f.number({
      label: 'Lighting and receptacles',
      unit: 'VA/ft²',
      min: 0,
      max: 20,
      default: 3,
      advanced: true,
      follows: { edition: { nec2026: { default: 2 } } },
    }),
    perCircuit: f.number({
      label: 'Load per kitchen or laundry circuit',
      unit: 'VA',
      min: 0,
      max: 10000,
      default: 1500,
      advanced: true,
    }),
    first: f.number({
      label: 'General load counted in full',
      unit: 'VA',
      min: 0,
      max: 100000,
      default: 10000,
      advanced: true,
      follows: { edition: { nec2026: { default: 8000 } } },
    }),
    rest: f.percent({
      label: 'Share of the remaining load',
      min: 0,
      max: 100,
      default: 40,
      advanced: true,
    }),
    heatShare: f.percent({
      label: 'Share of resistance or supplemental heat',
      min: 0,
      max: 100,
      default: 65,
      advanced: true,
    }),
    zonedShare: f.percent({
      label: 'Share for four or more heating units',
      min: 0,
      max: 100,
      default: 40,
      advanced: true,
    }),
    evMinimum: f.number({
      label: 'Minimum EV charger load',
      unit: 'VA',
      min: 0,
      max: 50000,
      default: 7200,
      advanced: true,
      help: 'Applied only when a charger is entered.',
      follows: { edition: { nec2026: { default: 0 } } },
    }),
  },
  outputs: {
    amps: f.number({ label: 'Calculated service current', unit: 'A', decimals: 1 }),
    total: f.number({ label: 'Total demand load', unit: 'VA', decimals: 0 }),
    service: f.text({ label: 'Next common service size' }),
    general: f.number({ label: 'Connected general load', unit: 'VA', decimals: 0 }),
    demand: f.number({ label: 'General load after demand', unit: 'VA', decimals: 0 }),
    climate: f.number({ label: 'Heating or cooling counted', unit: 'VA', decimals: 0 }),
    governs: f.text({ label: 'Which governs' }),
    charger: f.optional(f.number({ label: 'EV charging counted', unit: 'VA', decimals: 0 })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (x) => {
    check(
      x.heating === 'none' || x.heat > 0,
      'Enter the heating rating, or set electric heating to none.',
      'heat',
    );
    const ev = x.ev > 0 ? Math.max(x.ev, x.evMinimum) : 0;
    const evInside = x.edition === 'nec2023';
    const general =
      x.area * x.density +
      x.circuits * x.perCircuit +
      sum(x.appliances.map((a) => a.load)) +
      (evInside ? ev : 0);
    const demand = Math.min(general, x.first) + (Math.max(0, general - x.first) * x.rest) / 100;
    const heat =
      x.heating === 'resistance'
        ? (x.heat * (x.zones >= 4 ? x.zonedShare : x.heatShare)) / 100
        : x.heating === 'heatPump'
          ? x.heat + (x.backup * x.heatShare) / 100
          : 0;
    const climate = Math.max(x.cooling, heat);
    const total = demand + climate + (evInside ? 0 : ev);
    const amps = total / x.voltage;
    const size = [100, 125, 150, 200, 225, 300, 400].find((s) => s >= amps);
    return {
      amps,
      total,
      service: size ? `${size} A` : 'Over 400 A',
      general,
      demand,
      climate,
      governs: climate === 0 ? 'Neither' : heat > x.cooling ? 'Heating' : 'Cooling',
      charger: ev > 0 ? ev : null,
      note:
        amps < 100
          ? 'This method applies to services of 100 A or more, the usual minimum for a house.'
          : null,
    };
  },
  examples: [
    {
      title: '2,000 ft² all-electric house',
      inputs: {
        area: 2000,
        appliances: [
          { name: 'Range', load: 12000 },
          { name: 'Dryer', load: 5000 },
          { name: 'Water heater', load: 4500 },
          { name: 'Dishwasher', load: 1500 },
        ],
        cooling: 4800,
        heating: 'resistance',
        heat: 10000,
      },
      outputs: {
        general: 33500,
        demand: 19400,
        climate: 6500,
        total: 25900,
        amps: 107.916667,
        service: '125 A',
      },
    },
    {
      title: 'Mike Holt 2026 example',
      inputs: {
        edition: 'nec2026',
        area: 6000,
        appliances: [
          { name: 'Dishwasher', load: 1440 },
          { name: 'Disposal', load: 1200 },
          { name: 'Trash compactor', load: 960 },
          { name: 'Water heater', load: 4500 },
          { name: 'Microwave', load: 1920 },
          { name: 'Vent fan', load: 1176 },
          { name: 'Dryer', load: 4000 },
          { name: 'Range', load: 14000 },
        ],
        cooling: 7200,
        heating: 'resistance',
        heat: 9600,
        ev: 9600,
      },
      outputs: { general: 45696, demand: 23078, total: 39878, amps: 166 },
      tolerance: 0.5,
    },
    {
      title: 'Heat pump and EV charger, 2023',
      inputs: {
        area: 1500,
        appliances: [{ name: 'All appliances', load: 15000 }],
        cooling: 3600,
        heating: 'heatPump',
        heat: 3600,
        backup: 5000,
        ev: 3800,
      },
      outputs: { general: 31200, climate: 6850, total: 25330, charger: 7200 },
    },
    {
      title: 'Apartment with zoned baseboards',
      inputs: {
        edition: 'nec2026',
        area: 1200,
        appliances: [{ name: 'All appliances', load: 8000 }],
        heating: 'resistance',
        heat: 8000,
        zones: 4,
        voltage: 208,
      },
      outputs: { total: 13960, amps: 67.1153846, service: '100 A' },
    },
    {
      title: 'Small EV charger under 2026 rules',
      inputs: {
        edition: 'nec2026',
        area: 1800,
        appliances: [{ name: 'All appliances', load: 20000 }],
        cooling: 4000,
        heating: 'none',
        ev: 3840,
      },
      outputs: { general: 28100, demand: 16040, charger: 3840, total: 23880, amps: 99.5 },
    },
  ],
  refusals: [
    { inputs: { area: 1500, appliances: [], heating: 'resistance' }, message: 'heating rating' },
  ],
});
