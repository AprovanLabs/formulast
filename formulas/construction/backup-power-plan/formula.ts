import { check, defineFormula, f, formatNumber, HOUR, sum, writeDuration } from 'formulast';
import { startExtra, uniqueNames } from '../_shared/w3-systems-power';
import { APPLIANCES, CHOICES } from './appliances';

const onBattery = { source: 'battery' };
const onFuel = { source: 'generator' };
/** Seconds, rounded to what an estimate deserves. */
const tidy = (hours: number) => {
  const s = hours * HOUR;
  const unit = s < 600 ? 1 : s < 3 * 86400 ? 60 : HOUR;
  return Math.round(s / unit) * unit;
};

const watts = (w: number) => `${formatNumber(Math.ceil(w - 1e-9))} W`;

/** How a supply's ratings compare with the running and surge loads. */
function judge(running: number, surge: number, rating: number | null, peak: number | null) {
  if (rating !== null && peak !== null)
    check(peak >= rating, 'The surge rating can’t be below the continuous rating.', 'surgeRating');
  const over = (load: number, max: number) => load > max * (1 + 1e-9);
  const short = `Too little surge: needs ${watts(surge)} at startup`;
  if (rating === null) {
    if (peak === null) return null;
    return over(surge, peak) ? short : `Covers the ${watts(surge)} surge`;
  }
  const used = Math.round((running / rating) * 100);
  if (over(running, rating)) return `Overloaded: ${used}% of its rating`;
  if (peak !== null)
    return over(surge, peak) ? short : `Carries the load at ${used}% of its rating`;
  if (over(surge, rating))
    return `Runs at ${used}% of its rating; check that it covers the ${watts(surge)} surge`;
  return `Carries the load at ${used}% of its rating`;
}

export default defineFormula({
  title: 'Backup power plan',
  summary:
    'Adds up running and surge load for the appliances you choose and estimates battery runtime.',
  about:
    'Choose the appliances to keep on in an outage, or enter your own from their labels. Running load assumes everything is on together. Surge load adds the largest extra starting draw of one appliance, or of all of them if they start at once. Starting watts here mean the total draw at startup; some charts list only the extra, so add that to the running watts. Preset wattages are typical figures and preset hours are rough guesses of actual daily draw. Battery runtime uses the average load over the day, after inverter losses and idle draw, and drains evenly. Cold, age, and heavy loads shorten it. The suggested rating adds headroom to the running load. Large 240 V appliances need a supply that provides 240 V.',
  tags: [
    'backup power',
    'generator size',
    'power station',
    'home battery',
    'starting watts',
    'surge watts',
    'power outage',
    'what size generator do i need',
    'how long will my battery last',
  ],
  equation:
    'running = Σ W × count\nsurge = running + largest (starting W − running W)\naverage = Σ W × count × hours ÷ 24\ndraw = average ÷ efficiency + idle\nruntime = capacity × usable × charge ÷ draw\ncapacity needed = draw × outage ÷ (usable × charge)',
  sources: [
    {
      title: 'Honda Power Equipment, Generator wattage estimation guide',
      url: 'https://powerequipment.honda.com/generators/generator-wattage-estimation-guide',
    },
    {
      title: 'EWEB, Generator Sizing Considerations',
      url: 'https://www.eweb.org/documents/emergency-preparedness/generator-sizing-considerations.pdf',
    },
  ],
  caution:
    'Estimates only; check each appliance’s label. Run fuel generators outdoors, far from windows and doors. Never plug one into a wall outlet: have an electrician fit a transfer switch or interlock.',
  steps: [
    {
      title: 'Appliances',
      help: 'Choose what must keep running. Blank hours use a typical daily figure.',
      inputs: ['appliances', 'custom'],
      outputs: ['running', 'surge'],
    },
    {
      title: 'Supply',
      inputs: ['source', 'outage', 'starting', 'margin', 'rating', 'surgeRating'],
      outputs: ['suggested', 'outageEnergy'],
    },
    {
      title: 'Battery',
      inputs: ['capacity', 'charge', 'usable', 'efficiency', 'idle'],
      outputs: ['runtime', 'needed'],
    },
    {
      title: 'Fuel',
      help: 'Optional. Use the fuel burn from your generator’s specifications at a similar load.',
      inputs: ['fuelUnit', 'burn'],
      outputs: ['fuelNeeded'],
    },
  ],
  inputs: {
    appliances: f.table({
      label: 'Common appliances',
      max: 30,
      columns: {
        kind: f.choice({ label: 'Appliance', options: CHOICES }),
        count: f.integer({ label: 'Count', min: 1, max: 100, default: 1 }),
        hours: f.optional(
          f.number({
            label: 'Hours a day',
            unit: 'h',
            min: 0,
            max: 24,
            help: 'Time actually drawing power. Fridges and pumps cycle on and off.',
          }),
        ),
      },
    }),
    custom: f.table({
      label: 'Your own appliances',
      max: 30,
      default: [],
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        watts: f.number({ label: 'Running', unit: 'W', min: 1, max: 50000 }),
        surge: f.optional(
          f.number({
            label: 'Starting',
            unit: 'W',
            min: 1,
            max: 150000,
            help: 'Total draw at startup. Blank means no extra surge.',
          }),
        ),
        hours: f.number({ label: 'Hours a day', unit: 'h', min: 0, max: 24, default: 4 }),
      },
    }),
    source: f.choice({
      label: 'Backup supply',
      options: { battery: 'Battery or power station', generator: 'Fuel generator' },
      default: 'battery',
    }),
    outage: f.duration({
      label: 'Outage to plan for',
      unit: 'h',
      min: 900,
      max: 14 * 86400,
      default: 12 * HOUR,
    }),
    starting: f.choice({
      label: 'How motors start',
      options: { one: 'One at a time', all: 'All at once' },
      default: 'one',
    }),
    rating: f.optional(
      f.number({
        label: 'Continuous rating of your supply',
        unit: 'W',
        min: 50,
        max: 200000,
        help: 'Optional. Checks whether a supply you own or are considering can carry the load.',
      }),
    ),
    surgeRating: f.optional(
      f.number({
        label: 'Surge rating of your supply',
        unit: 'W',
        min: 50,
        max: 600000,
        help: 'Optional. The peak or starting watts it can supply for a moment.',
      }),
    ),
    margin: f.percent({
      label: 'Headroom',
      min: 0,
      max: 100,
      default: 20,
      advanced: true,
    }),
    capacity: f.number({
      label: 'Battery capacity',
      unit: 'Wh',
      min: 50,
      max: 500000,
      default: 2000,
      when: onBattery,
      help: 'Rated capacity. 1 kWh is 1,000 Wh.',
    }),
    charge: f.percent({
      label: 'Charge when the outage starts',
      min: 5,
      max: 100,
      default: 100,
      when: onBattery,
    }),
    usable: f.percent({
      label: 'Usable share of capacity',
      min: 30,
      max: 100,
      default: 90,
      advanced: true,
      when: onBattery,
    }),
    efficiency: f.percent({
      label: 'Inverter efficiency',
      min: 60,
      max: 100,
      default: 85,
      advanced: true,
      when: onBattery,
    }),
    idle: f.number({
      label: 'Inverter idle draw',
      unit: 'W',
      min: 0,
      max: 500,
      default: 15,
      advanced: true,
      when: onBattery,
    }),
    fuelUnit: f.choice({
      label: 'Fuel unit',
      options: { gal: 'US gallons', l: 'Liters' },
      default: 'gal',
      when: onFuel,
    }),
    burn: f.optional(
      f.number({
        label: 'Fuel burn',
        unit: 'gal/h',
        min: 0.01,
        max: 100,
        when: onFuel,
        follows: { fuelUnit: { l: { unit: 'L/h' } } },
      }),
    ),
  },
  outputs: {
    running: f.number({ label: 'Running load', unit: 'W', si: true }),
    surge: f.number({ label: 'Surge load', unit: 'W', si: true }),
    runtime: f.optional(f.duration({ label: 'Battery runtime' })),
    verdict: f.optional(f.text({ label: 'Outlook' })),
    suggested: f.number({ label: 'Suggested continuous rating', unit: 'W', si: true }),
    fit: f.optional(f.text({ label: 'Your supply' })),
    average: f.number({ label: 'Average load', unit: 'W', si: true }),
    outageEnergy: f.number({ label: 'Energy used in the outage', unit: 'kWh', decimals: 2 }),
    needed: f.optional(
      f.number({ label: 'Battery capacity for the outage', unit: 'kWh', decimals: 1 }),
    ),
    fullLoad: f.optional(f.duration({ label: 'Runtime with everything on' })),
    fuelNeeded: f.optional(
      f.number({
        label: 'Fuel for the outage',
        unit: 'gal',
        decimals: 1,
        follows: { fuelUnit: { l: { unit: 'L' } } },
      }),
    ),
    items: f.table({
      label: 'Load by appliance',
      columns: {
        name: f.text({ label: 'Appliance' }),
        running: f.number({ label: 'Running', unit: 'W', decimals: 0 }),
        extra: f.number({ label: 'Extra to start', unit: 'W', decimals: 0 }),
        hours: f.number({ label: 'Hours a day', unit: 'h', decimals: 1 }),
        energy: f.number({ label: 'Per day', unit: 'Wh', decimals: 0 }),
      },
    }),
    drain: f.hidden(
      f.table({
        label: 'Battery charge over time',
        columns: {
          hour: f.number({ label: 'Time into outage', unit: 'h', decimals: 2 }),
          use: f.text({ label: 'Use' }),
          left: f.percent({ label: 'Charge left', decimals: 0 }),
        },
      }),
    ),
    outageHours: f.hidden(f.number({ label: 'Outage length', unit: 'h' })),
  },
  headline: { source: { battery: 'runtime' } },
  chart: [
    {
      type: 'line',
      table: 'drain',
      title: 'Usable charge remaining',
      x: 'hour',
      y: ['left'],
      group: 'use',
      yRange: [0, 100],
      lines: [{ x: 'outageHours', label: 'End of outage' }],
      when: onBattery,
    },
    {
      type: 'bar',
      table: 'items',
      title: 'Running and starting watts',
      x: 'name',
      y: ['running', 'extra'],
      stacked: true,
      open: true,
    },
  ],
  compute: (i) => {
    check(
      i.appliances.length + i.custom.length > 0,
      'Choose at least one appliance.',
      'appliances',
    );
    const raw = [
      ...i.appliances.map((a) => {
        const [name, watts, surge, hours] = APPLIANCES[a.kind];
        return {
          name: a.count > 1 ? `${name} × ${a.count}` : name,
          watts: watts,
          surge: surge,
          hours: a.hours ?? hours,
          count: a.count,
        };
      }),
      ...i.custom.map((c, k) => {
        const name = c.name.trim() || `Appliance ${k + 1}`;
        check(
          c.surge === null || c.surge >= c.watts,
          `Starting watts for ${name} can’t be below its running watts. Enter the total draw at startup.`,
          'custom',
        );
        return { name, watts: c.watts, surge: c.surge, hours: c.hours, count: 1 };
      }),
    ];
    const names = uniqueNames(
      raw.map((r) => r.name),
      'Appliance',
    );
    const items = raw
      .map((r, k) => ({
        name: names[k],
        running: r.watts * r.count,
        extra: startExtra([r]) * (i.starting === 'all' ? r.count : 1),
        hours: r.hours,
        energy: r.watts * r.count * r.hours,
      }))
      .sort((a, b) => b.running + b.extra - (a.running + a.extra));

    const running = sum(items.map((x) => x.running));
    const surge =
      running + (i.starting === 'all' ? sum(items.map((x) => x.extra)) : startExtra(raw));
    const average = sum(items.map((x) => x.energy)) / 24;
    const hours = i.outage / HOUR;
    const suggested = running * (1 + i.margin / 100);
    const fit = judge(running, surge, i.rating, i.surgeRating);

    const common = {
      running,
      surge,
      suggested,
      fit,
      average,
      outageEnergy: (average * hours) / 1000,
      items,
      outageHours: hours,
    };
    if (i.source === 'generator')
      return {
        ...common,
        runtime: null,
        verdict: null,
        needed: null,
        fullLoad: null,
        fuelNeeded: i.burn === null ? null : i.burn * hours,
        drain: [],
      };

    const share = (i.usable / 100) * (i.charge / 100);
    const stored = i.capacity * share;
    const draw = (w: number) => w / (i.efficiency / 100) + i.idle;
    const typical = draw(average);
    check(
      typical > 0,
      'Nothing draws energy. Give at least one appliance hours above zero.',
      'appliances',
    );
    const full = draw(running);
    const life = stored / typical;
    const runtime = tidy(life);
    const gap = tidy(Math.abs(life - hours));
    // Run the lines out to a round hour, where the chart's axis ends.
    const reach = Math.max(hours, Math.min(life, hours * 3));
    const mag = 10 ** Math.floor(Math.log10(reach / 4));
    const tick = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= reach / 4) ?? 10) * mag;
    const span = Math.ceil(reach / tick - 1e-6) * tick;
    // An even drain is a straight line down to the moment the battery is empty.
    const line = (use: string, lasts: number) =>
      lasts < span
        ? [
            { hour: 0, use, left: 100 },
            { hour: lasts, use, left: 0 },
            { hour: span, use, left: 0 },
          ]
        : [
            { hour: 0, use, left: 100 },
            { hour: span, use, left: Math.max(0, 100 * (1 - span / lasts)) },
          ];

    return {
      ...common,
      runtime,
      verdict:
        gap < 60
          ? 'Runs out just as the outage ends'
          : life >= hours
            ? `Lasts through the outage with ${writeDuration(gap)} to spare`
            : `Runs out ${writeDuration(gap)} before the outage ends`,
      needed: (typical * hours) / share / 1000,
      fullLoad: tidy(stored / full),
      fuelNeeded: null,
      drain: [...line('Typical use', life), ...line('Everything on', stored / full)],
    };
  },
  checks: {
    'Surge is at least the running load': (o) => o.surge >= o.running,
    'Average load is at most the running load': (o) => o.average <= o.running * (1 + 1e-9),
    'Full load drains no slower': (o) => o.runtime === null || (o.fullLoad ?? 0) <= o.runtime,
  },
  examples: [
    {
      title: 'Winter outage on a home battery',
      inputs: {
        appliances: [
          { kind: 'fridge' },
          { kind: 'furnace' },
          { kind: 'sump' },
          { kind: 'light', count: 6 },
          { kind: 'router' },
          { kind: 'laptop' },
        ],
        capacity: 10000,
      },
      outputs: {
        running: 1700,
        surge: 2740,
        suggested: 2040,
        average: 370,
        outageEnergy: 4.44,
        runtime: 71940,
        needed: 6.0039,
        fullLoad: 16080,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Generator for a rural home',
      inputs: {
        appliances: [
          { kind: 'fridge' },
          { kind: 'well' },
          { kind: 'windowAc' },
          { kind: 'microwave' },
          { kind: 'light', count: 8 },
        ],
        source: 'generator',
        outage: 86400,
        burn: 0.5,
        rating: 5500,
        surgeRating: 7000,
      },
      outputs: {
        running: 4240,
        surge: 6240,
        suggested: 5088,
        outageEnergy: 15.51,
        fuelNeeded: 12,
        runtime: null,
        fit: 'Carries the load at 77% of its rating',
      },
    },
    {
      title: 'Power station, everything starting at once',
      inputs: {
        appliances: [
          { kind: 'fridge' },
          { kind: 'router' },
          { kind: 'phone', count: 2 },
          { kind: 'fan' },
        ],
        starting: 'all',
        outage: 8 * 3600,
        capacity: 2000,
      },
      outputs: { running: 260, surge: 1380, runtime: 53580, needed: 1.0745, fullLoad: 20220 },
      tolerance: 0.0001,
    },
    {
      title: 'Custom loads on a part-charged battery',
      inputs: {
        appliances: [],
        custom: [
          { name: 'Pump', watts: 400, surge: 1000, hours: 12 },
          { name: 'Network rack', watts: 100, hours: 24 },
        ],
        margin: 0,
        outage: 36000,
        capacity: 2000,
        usable: 100,
        charge: 80,
        efficiency: 100,
        idle: 0,
      },
      outputs: {
        running: 500,
        surge: 1100,
        runtime: 19200,
        needed: 3.75,
        fullLoad: 11520,
        verdict: 'Runs out 4 h 40 min before the outage ends',
      },
    },
    {
      title: 'Generator in liters',
      inputs: {
        appliances: [{ kind: 'heater', hours: 6 }],
        source: 'generator',
        outage: 36000,
        fuelUnit: 'l',
        burn: 1.5,
      },
      outputs: { running: 1500, fuelNeeded: 15, outageEnergy: 3.75 },
    },
  ],
  refusals: [
    { inputs: { appliances: [] }, message: 'at least one appliance' },
    {
      inputs: { appliances: [], custom: [{ name: 'Pump', watts: 500, surge: 100 }] },
      message: 'Starting watts',
    },
  ],
});
