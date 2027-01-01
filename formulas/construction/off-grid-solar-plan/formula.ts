import { check, compose, defineFormula, f, formatNumber, sum } from 'formulast';
import { ceilUnits, coincident, startExtra, uniqueNames } from '../_shared/w3-systems-power';
import solar from '../solar-panel-output/formula';

const lead = (d: number) => ({ chemistry: { lead: { default: d } } });
const NODES = [
  'DC loads',
  'Panels',
  'Battery',
  'Inverter',
  'Charging losses',
  'Surplus',
  'Inverter losses',
  'Other loads',
];

const SUPPLY = { ac: 'AC', dc: 'DC' };
const VOLTAGES = [12, 24, 48];
/** Most parallel strings advised for lead-acid. */
const LEAD_STRINGS = 3;

export default defineFormula({
  title: 'Off-grid solar plan',
  summary:
    'Sizes the solar array, battery bank, and inverter for an off-grid system from your loads.',
  about:
    'List what you run each day and the peak sun hours of your darkest month of use. Panel output comes from the same loss model as the solar panel output tool. All energy is assumed to pass through the battery, so its round-trip loss applies to everything. The bank covers the chosen days without sun, rounded up to whole strings of batteries. Lithium (LiFePO4) is counted at 12.8 V per nominal 12 V and lead-acid at 12 V. Automatic voltage picks 12 V up to 1.2 kW, 24 V up to 3 kW, and 48 V above, judged by the larger of the inverter size and a fifth of daily watt-hours, then moves up if your batteries can’t be wired to it. The inverter carries the loads running together plus a margin, and its surge rating adds the largest single starting surge. The charge controller rating is array watts ÷ system volts × 1.25. Weather, aging, and string voltages aren’t modeled.',
  tags: [
    'off grid solar',
    'solar sizing',
    'battery bank',
    'inverter size',
    'solar panels',
    'charge controller',
    'cabin solar',
    'van solar',
    'how many solar panels do i need',
    'what size battery for solar',
  ],
  equation:
    'E = AC Wh ÷ inverter efficiency + DC Wh + idle W × 24\nbattery Wh = E × days ÷ (depth of discharge × cold factor)\narray need = E × (1 + days ÷ recovery days) ÷ round-trip efficiency\nper panel = W × sun hours × (1 − losses) × (1 − heat loss) × controller efficiency\ninverter = max(largest load, Σ AC W × share together) × (1 + margin)\nsurge = max(inverter, load together + largest extra starting W)',
  sources: [
    {
      title: 'Dobos, PVWatts Version 5 Manual, NREL/TP-6A20-62641 (2014)',
      url: 'https://docs.nlr.gov/docs/fy14osti/62641.pdf',
    },
    {
      title:
        'IEEE 1013, Recommended Practice for Sizing Lead-Acid Batteries for Stand-Alone Photovoltaic Systems',
    },
    {
      title: 'IEEE 1562, Recommended Practice for Sizing Stand-Alone Photovoltaic Systems',
    },
    {
      title: 'Rolls Battery User Manual (parallel strings)',
      url: 'https://www.rollsbattery.com/wp-content/uploads/2024/09/Rolls-Battery-User-Manual-V7.4-0824.pdf',
    },
  ],
  caution:
    'A planning estimate only. Batteries and DC wiring can deliver dangerous currents. Have a qualified installer check fusing, cable sizes, string voltages, and local electrical code.',
  steps: [
    {
      title: 'Loads',
      help: 'List each appliance and how long it actually runs per day. For several identical items, enter their combined watts.',
      inputs: ['loads'],
      outputs: ['dailyUse'],
    },
    {
      title: 'Sun and panels',
      inputs: ['sun', 'panelWatts', 'recovery', 'losses', 'heatLoss', 'controllerEff'],
      outputs: ['arraySize', 'panels'],
    },
    {
      title: 'Battery',
      inputs: ['days', 'chemistry', 'voltage', 'unitVolts', 'unitAh', 'depth', 'roundTrip', 'cold'],
      outputs: ['battery', 'layout', 'parallel'],
    },
    {
      title: 'Inverter',
      help: 'Applies to AC loads only.',
      inputs: ['together', 'margin', 'inverterEff', 'idle'],
      outputs: ['inverter', 'surge'],
    },
  ],
  inputs: {
    loads: f.table({
      label: 'Loads',
      min: 1,
      max: 40,
      columns: {
        name: f.text({ label: 'Appliance', maxLength: 40 }),
        watts: f.number({ label: 'Power', unit: 'W', min: 0, max: 50000 }),
        hours: f.number({
          label: 'Hours a day',
          unit: 'h',
          min: 0,
          max: 24,
          help: 'Time actually drawing that power. A fridge runs about 8 hours in 24.',
        }),
        surge: f.optional(
          f.number({
            label: 'Starting',
            unit: 'W',
            min: 0,
            max: 150000,
            help: 'Total draw for a moment at startup, for motors and compressors.',
          }),
        ),
        supply: f.choice({ label: 'Supply', options: SUPPLY, default: 'ac' }),
      },
    }),
    sun: f.number({
      label: 'Peak sun hours per day',
      unit: 'h',
      min: 0.5,
      max: 10,
      step: 0.1,
      help: 'Use the darkest month you’ll rely on the system. Equal to daily kWh/m² on the panels.',
    }),
    panelWatts: f.number({
      label: 'Rating per panel',
      unit: 'W',
      min: 10,
      max: 1000,
      default: 400,
    }),
    recovery: f.optional(
      f.number({
        label: 'Days to refill an empty bank',
        unit: 'days',
        min: 0.5,
        max: 30,
        help: 'Optional. Enlarges the array so it can refill an emptied bank in this many days.',
      }),
    ),
    losses: f.percent({
      label: 'System losses',
      min: 0,
      max: 60,
      default: 14,
      advanced: true,
      help: 'Dirt, shading, wiring, and mismatch.',
    }),
    heatLoss: f.percent({
      label: 'Heat and reflection loss',
      min: 0,
      max: 40,
      default: 7,
      advanced: true,
    }),
    controllerEff: f.percent({
      label: 'Charge controller efficiency',
      min: 70,
      max: 100,
      default: 97,
      advanced: true,
    }),
    days: f.number({
      label: 'Days without sun to cover',
      unit: 'days',
      min: 0.5,
      max: 14,
      step: 0.5,
      default: 2,
    }),
    chemistry: f.choice({
      label: 'Battery type',
      options: { lithium: 'Lithium (LiFePO4)', lead: 'Lead-acid' },
      default: 'lithium',
    }),
    voltage: f.choice({
      label: 'System voltage',
      options: { auto: 'Automatic', v12: '12 V', v24: '24 V', v48: '48 V' },
      default: 'auto',
    }),
    unitVolts: f.optional(
      f.integer({
        label: 'Voltage of one battery',
        unit: 'V',
        min: 2,
        max: 48,
        help: 'Nominal, such as 6 or 12. Blank means each battery matches the system voltage.',
      }),
    ),
    unitAh: f.number({
      label: 'Capacity of one battery',
      unit: 'Ah',
      min: 5,
      max: 5000,
      default: 100,
    }),
    depth: f.percent({
      label: 'Usable depth of discharge',
      min: 10,
      max: 100,
      default: 90,
      follows: lead(50),
      advanced: true,
    }),
    roundTrip: f.percent({
      label: 'Round-trip efficiency',
      min: 50,
      max: 100,
      default: 95,
      follows: lead(80),
      advanced: true,
    }),
    cold: f.percent({
      label: 'Capacity left in the cold',
      min: 40,
      max: 100,
      default: 100,
      advanced: true,
      help: 'From the battery datasheet for your lowest temperature.',
    }),
    together: f.percent({
      label: 'Share of AC load running at once',
      min: 10,
      max: 100,
      default: 100,
    }),
    margin: f.percent({ label: 'Inverter headroom', min: 0, max: 100, default: 25 }),
    inverterEff: f.percent({
      label: 'Inverter efficiency',
      min: 60,
      max: 100,
      default: 90,
      advanced: true,
    }),
    idle: f.number({
      label: 'Inverter idle draw',
      unit: 'W',
      min: 0,
      max: 500,
      default: 10,
      advanced: true,
      help: 'Counted for all 24 hours when there are AC loads.',
    }),
  },
  outputs: {
    arraySize: f.number({ label: 'Solar array', unit: 'W', si: true }),
    panels: f.integer({ label: 'Panels' }),
    battery: f.number({ label: 'Battery bank', unit: 'kWh', decimals: 1 }),
    layout: f.text({ label: 'Battery layout' }),
    parallel: f.optional(f.text({ label: 'Parallel strings' })),
    batteries: f.integer({ label: 'Number of batteries' }),
    ampHours: f.number({ label: 'Bank capacity', unit: 'Ah', decimals: 0 }),
    systemVolts: f.hidden(f.integer({ label: 'System voltage', unit: 'V' })),
    autonomy: f.number({ label: 'Days covered without sun', unit: 'days', decimals: 1 }),
    inverter: f.optional(f.number({ label: 'Inverter, continuous', unit: 'W', decimals: 0 })),
    surge: f.optional(f.number({ label: 'Inverter, surge', unit: 'W', decimals: 0 })),
    controller: f.number({ label: 'Charge controller', unit: 'A', decimals: 0 }),
    dailyUse: f.number({ label: 'Drawn from the battery per day', unit: 'kWh', decimals: 2 }),
    production: f.number({ label: 'Array output per day', unit: 'kWh', decimals: 2 }),
    breakdown: f.table({
      label: 'Energy by load',
      columns: {
        name: f.text({ label: 'Appliance' }),
        supply: f.choice({ label: 'Supply', options: SUPPLY }),
        energy: f.number({ label: 'Per day', unit: 'Wh', decimals: 0 }),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
    flow: f.hidden(
      f.table({
        label: 'Energy flow',
        columns: {
          from: f.text({ label: 'From' }),
          to: f.text({ label: 'To' }),
          energy: f.number({ label: 'Per day', unit: 'Wh', decimals: 0 }),
        },
      }),
    ),
  },
  chart: {
    type: 'flow',
    table: 'flow',
    title: 'Where a day’s solar energy goes (Wh)',
    from: 'from',
    to: 'to',
    value: 'energy',
  },
  compute: (i) => {
    const names = uniqueNames(
      i.loads.map((l) => l.name),
      'Load',
      NODES,
    );
    const loads = i.loads.map((l, k) => {
      check(
        l.surge === null || l.surge >= l.watts,
        `Starting watts for ${names[k]} can’t be below its running power. Enter the total draw at startup.`,
        'loads',
      );
      return { ...l, name: names[k], energy: l.watts * l.hours };
    });
    const used = sum(loads.map((l) => l.energy));
    check(used > 0, 'Add at least one load with power and hours above zero.', 'loads');

    const ac = loads.filter((l) => l.supply === 'ac' && l.watts > 0);
    const acEnergy = sum(ac.map((l) => l.energy));
    const eff = i.inverterEff / 100;
    const idle = ac.length ? i.idle * 24 : 0;
    const E = acEnergy / eff + (used - acEnergy) + idle;

    const peak = coincident(
      ac.map((l) => l.watts),
      i.together / 100,
    );
    const inverter = peak * (1 + i.margin / 100);
    const surge = Math.max(inverter, peak + startExtra(ac));

    const scale = Math.max(inverter, E / 5);
    const usual = scale <= 1200 ? 12 : scale <= 3000 ? 24 : 48;
    const auto = i.voltage === 'auto';
    if (auto && i.unitVolts !== null)
      check(
        48 % i.unitVolts === 0,
        `${i.unitVolts} V batteries can’t be wired in series to make a 12, 24, or 48 V system. Choose a battery voltage that divides 48, such as 6 or 12.`,
        'unitVolts',
      );
    // Automatic voltage never drops below the usual one to suit a battery.
    const volts = auto
      ? (VOLTAGES.find((v) => v >= usual && v % (i.unitVolts ?? v) === 0) ?? usual)
      : Number(i.voltage.slice(1));
    const unitVolts = i.unitVolts ?? volts;
    check(
      volts % unitVolts === 0,
      `${unitVolts} V batteries can’t be wired in series to make a ${volts} V system. Choose a battery voltage that divides ${volts}.`,
      'unitVolts',
    );
    const real = i.chemistry === 'lithium' ? 12.8 / 12 : 1;
    const usable = (i.depth / 100) * (i.cold / 100);
    const series = volts / unitVolts;
    const perString = volts * real * i.unitAh;
    const stored = (E * i.days) / usable;
    const strings = Math.max(1, ceilUnits(stored, perString));
    const fewer = ceilUnits(stored, volts * real * LEAD_STRINGS);
    const parallel =
      i.chemistry === 'lead' && strings > LEAD_STRINGS
        ? `${strings} strings in parallel charge unevenly. ${
            fewer <= 5000
              ? `Batteries of at least ${formatNumber(fewer)} Ah keep it to ${LEAD_STRINGS} or fewer.`
              : `Use larger batteries${volts < 48 ? ' or a higher system voltage' : ''} to keep it to ${LEAD_STRINGS} or fewer.`
          }`
        : null;
    const bank = strings * perString;

    const rt = i.roundTrip / 100;
    const need = (E * (1 + (i.recovery === null ? 0 : i.days / i.recovery))) / rt;
    const output = (panels: number) =>
      compose(
        solar,
        {
          panels,
          watts: i.panelWatts,
          sun: i.sun,
          rate: null,
          losses: i.losses,
          inverter: 100,
          moduleLoss: i.heatLoss,
          degradation: 0,
          years: 1,
        },
        { sun: 'sun', watts: 'panelWatts', '*': 'loads' },
      ).daily *
      1000 *
      (i.controllerEff / 100);
    const panels = Math.max(1, ceilUnits(need, output(1)));
    check(
      panels <= 100000,
      'This system is too large for this planner. Reduce the loads.',
      'loads',
    );
    const made = output(panels);
    const array = panels * i.panelWatts;

    const sorted = loads.filter((l) => l.energy > 0).sort((a, b) => b.energy - a.energy);
    const gross = array * i.sun;
    const charged = E / rt;
    const flow = [
      { from: 'Panels', to: 'Battery', energy: E },
      { from: 'Battery', to: 'Inverter', energy: acEnergy / eff + idle },
      { from: 'Battery', to: 'DC loads', energy: used - acEnergy },
    ];
    const shown = sorted.length > 6 ? sorted.slice(0, 5) : sorted;
    const src = (s: string) => (s === 'ac' ? 'Inverter' : 'DC loads');
    for (const l of shown) flow.push({ from: src(l.supply), to: l.name, energy: l.energy });
    for (const s of ['ac', 'dc'])
      flow.push({
        from: src(s),
        to: 'Other loads',
        energy: sum(
          sorted
            .slice(shown.length)
            .filter((l) => l.supply === s)
            .map((l) => l.energy),
        ),
      });

    flow.push(
      { from: 'Inverter', to: 'Inverter losses', energy: acEnergy / eff - acEnergy + idle },
      { from: 'Panels', to: 'Charging losses', energy: charged - E },
      { from: 'Panels', to: 'Surplus', energy: made - charged },
    );

    const one = `${unitVolts} V ${formatNumber(i.unitAh)} Ah`;
    const layout =
      series > 1
        ? `${volts} V bank: ${strings} × (${series} × ${one} in series)`
        : strings > 1
          ? `${volts} V bank: ${strings} × ${one} in parallel`
          : `${volts} V bank: one ${one} battery`;
    return {
      arraySize: array,
      panels,
      battery: bank / 1000,
      layout,
      parallel,
      batteries: strings * series,
      ampHours: strings * i.unitAh,
      systemVolts: volts,
      autonomy: (bank * usable) / E,
      inverter: ac.length ? inverter : null,
      surge: ac.length ? surge : null,
      controller: (array / volts) * 1.25,
      dailyUse: E / 1000,
      production: made / 1000,
      breakdown: sorted.map((l) => ({
        name: l.name,
        supply: l.supply,
        energy: l.energy,
        share: (l.energy / used) * 100,
      })),
      flow: flow.filter((x) => x.energy > gross * 1e-9),
    };
  },
  checks: {
    'The array covers daily use': (o) => o.production >= o.dailyUse * (1 - 1e-9),
    'The bank covers the requested days': (o, i) => o.autonomy >= i.days * (1 - 1e-9),
    'Surge rating covers the continuous rating': (o) =>
      o.inverter === null || (o.surge ?? 0) >= o.inverter,
  },
  probes: [
    {
      loads: Array.from({ length: 40 }, (_, k) => ({
        name: `Load ${k}`,
        watts: 100 + k * 50,
        hours: 4,
        supply: k % 2 ? ('ac' as const) : ('dc' as const),
      })),
      unitVolts: 2,
    },
  ],
  examples: [
    {
      title: 'Year-round cabin',
      inputs: {
        loads: [
          { name: 'Refrigerator', watts: 150, hours: 8, surge: 600 },
          { name: 'LED lights', watts: 60, hours: 5 },
          { name: 'Laptop', watts: 65, hours: 6 },
          { name: 'Water pump', watts: 120, hours: 1, surge: 360, supply: 'dc' },
          { name: 'Router', watts: 15, hours: 24, supply: 'dc' },
          { name: 'Microwave', watts: 1100, hours: 0.3 },
        ],
        sun: 3.5,
      },
      outputs: {
        arraySize: 1600,
        panels: 4,
        dailyUse: 3.186667,
        battery: 7.68,
        ampHours: 300,
        batteries: 3,
        autonomy: 2.169038,
        production: 4.344514,
        controller: 83.333333,
        inverter: 1718.75,
        surge: 1825,
      },
    },
    {
      title: 'Camper van, DC only',
      inputs: {
        loads: [
          { name: 'Fridge', watts: 50, hours: 10, supply: 'dc' },
          { name: 'Lights', watts: 20, hours: 5, supply: 'dc' },
          { name: 'Fan', watts: 30, hours: 8, supply: 'dc' },
        ],
        sun: 5,
        panelWatts: 200,
      },
      outputs: {
        panels: 2,
        dailyUse: 0.84,
        battery: 2.56,
        batteries: 2,
        systemVolts: 12,
        autonomy: 2.742857,
        inverter: null,
      },
    },
    {
      title: 'Lead-acid bank with fast recovery',
      inputs: {
        loads: [
          { name: 'Lights', watts: 100, hours: 5 },
          { name: 'Pump', watts: 500, hours: 2, surge: 1500 },
          { name: 'TV', watts: 80, hours: 4 },
        ],
        sun: 4,
        chemistry: 'lead',
        days: 3,
        voltage: 'v24',
        unitVolts: 6,
        unitAh: 225,
        cold: 90,
        recovery: 5,
        together: 80,
      },
      outputs: {
        panels: 4,
        dailyUse: 2.262222,
        battery: 16.2,
        batteries: 12,
        ampHours: 675,
        production: 4.965158,
        inverter: 680,
        surge: 1544,
      },
    },
    {
      title: 'Lossless 48 V system',
      inputs: {
        loads: [{ name: 'Heater', watts: 1000, hours: 2.4, supply: 'dc' }],
        sun: 5,
        panelWatts: 500,
        losses: 0,
        heatLoss: 0,
        controllerEff: 100,
        voltage: 'v48',
        depth: 100,
        roundTrip: 100,
        days: 1,
      },
      outputs: { panels: 1, dailyUse: 2.4, battery: 5.12, production: 2.5, autonomy: 2.133333 },
    },
  ],
  refusals: [
    {
      inputs: { loads: [{ name: 'Nothing', watts: 0, hours: 5 }], sun: 4 },
      message: 'at least one load',
    },
    {
      inputs: {
        loads: [{ name: 'Lamp', watts: 10, hours: 5 }],
        sun: 4,
        voltage: 'v12',
        unitVolts: 24,
      },
      message: 'wired in series',
    },
  ],
});
