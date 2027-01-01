import { check, defineFormula, f, sum } from 'formulast';
import { AIR, M, measure, unitsInput, W_PER_BTUH } from '../_shared/measures';

const U = measure('W/m²·K', 'BTU/h·ft²·°F', 5.678263);
const U_SI = (label: string, d: number, when: Record<string, string> = {}) =>
  f.number({
    label: `${label} U-value`,
    unit: 'W/m²·K',
    min: 0.05,
    max: 6,
    default: d,
    when: { units: 'metric', ...when },
    help: 'Whole assembly, including framing.',
  });
const R_US = (label: string, d: number, when: Record<string, string> = {}) =>
  f.number({
    label: `${label} R-value`,
    unit: 'h·ft²·°F/BTU',
    min: 1,
    max: 120,
    default: d,
    when: { units: 'imperial', ...when },
    help: 'Whole assembly, including framing.',
  });
const F = measure('W/m·K', 'BTU/h·ft·°F', 1.730735);
const PER = measure('W/m²', 'BTU/h·ft²', 3.154591);

export default defineFormula({
  title: 'Building heat loss',
  summary:
    'Estimates the heating a building needs on a cold design day from its envelope and air leakage.',
  about:
    'Adds up steady heat flow through walls, windows, roof, and floor, plus the heat needed to warm outside air that leaks in. The building is treated as a box. Use whole-assembly values that include framing; metric inputs are U-values and US inputs are R-values, except for windows. A slab loses heat mainly at its edge, through an F-factor of about 1.26 W/m·K (0.73 in US units) uninsulated and 0.93 (0.54) with edge insulation. Air leakage is the natural rate. Dividing a blower-door ACH50 by about 20 gives a rough average, and cold windy days run higher. Duct losses, thermal bridges, and solar gains are left out.',
  tags: [
    'heat loss',
    'heating load',
    'heat load',
    'furnace size',
    'boiler size',
    'heat pump size',
    'hvac',
    'u-value',
    'btu',
    'how much heat does my house lose',
  ],
  equation:
    'surface loss = U × area × ΔT (U = 1 ÷ R)\nslab loss = F × perimeter × ΔT\nair loss = volume × air changes × c × ΔT\nc = 0.335 W·h/(m³·K) = 0.018 BTU/(ft³·°F)',
  sources: [
    { title: 'ASHRAE Handbook—Fundamentals, Residential Cooling and Heating Load Calculations' },
    {
      title:
        'EN 12831-1, Energy performance of buildings: method for calculation of the design heat load',
    },
  ],
  caution:
    'A simplified estimate. Have heating equipment sized with a full load calculation, such as Manual J or EN 12831.',
  chart: { type: 'bar', table: 'parts', x: 'part', y: ['loss'], title: 'Where the heat goes' },
  inputs: {
    units: unitsInput('m, W', 'ft, BTU/h'),
    length: M.m.need('Building length', 1, 300),
    width: M.m.need('Building width', 1, 300),
    height: M.m.def('Total heated wall height', 5, 16, 1.5, 100, {
      help: 'From the lowest heated floor to the top ceiling.',
    }),
    inside: M.temp.def('Indoor temperature', 20, 70, 0, 40, { us: [32, 104] }),
    outside: M.temp.need('Outdoor design temperature', -60, 30, {
      us: [-76, 86],
      help: 'A typical coldest day for your area.',
    }),
    windows: M.area.def('Window and glass door area', 20, 200, 0, 50000),
    wallU: U_SI('Wall', 0.35),
    wallR: R_US('Wall', 15),
    window: U.def('Window U-value', 1.6, 0.3, 0.3, 7, {
      usLabel: 'Window U-factor',
      us: [0.05, 1.3],
    }),
    roofU: U_SI('Roof or ceiling', 0.16),
    roofR: R_US('Roof or ceiling', 38),
    floorType: f.choice({
      label: 'Floor',
      default: 'slab',
      options: {
        slab: 'Slab on grade',
        exposed: 'Over a vented crawlspace or outdoors',
        none: 'No loss (heated space below)',
      },
    }),
    slab: F.def('Slab edge F-factor', 0.93, 0.54, 0.1, 4, {
      when: { floorType: 'slab' },
      us: [0.05, 2.5],
    }),
    floorU: U_SI('Floor', 0.25, { floorType: 'exposed' }),
    floorR: R_US('Floor', 25, { floorType: 'exposed' }),
    ach: f.number({
      label: 'Natural air changes per hour',
      unit: '1/h',
      min: 0,
      max: 10,
      step: 0.05,
      default: 0.5,
      help: 'About 0.2 for a tight house, 0.5 average, 1 or more leaky. Not the ACH50 figure.',
    }),
    stories: f.integer({
      label: 'Stories',
      min: 1,
      max: 30,
      default: 2,
      advanced: true,
      help: 'Used only for heat loss per unit of floor area.',
    }),
  },
  outputs: {
    load: M.heat.out('Design heat loss', 0),
    kw: f.number({ label: 'Heat loss in kilowatts', unit: 'kW', decimals: 2 }),
    perArea: PER.out('Per unit of heated floor', 1),
    coefficient: measure('W/K', 'BTU/h·°F', W_PER_BTUH * 1.8).out('Loss per degree', 0),
    difference: M.delta.out('Temperature difference', 1),
    parts: f.table({
      label: 'Breakdown',
      columns: {
        part: f.text({ label: 'Part' }),
        loss: M.heat.out('Heat loss', 0),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    const u = i.units;
    const l = M.m.si(i.length, u);
    const w = M.m.si(i.width, u);
    const h = M.m.si(i.height, u);
    const dt = M.temp.si(i.inside, u) - M.temp.si(i.outside, u);
    check(dt > 0, 'The outdoor temperature must be below the indoor temperature.', 'outside');
    const perimeter = 2 * (l + w);
    const gross = perimeter * h;
    const glass = M.area.si(i.windows, u);
    check(glass < gross, 'The window area must be smaller than the wall area.', 'windows');
    const uv = (si: number, r: number) => (u === 'imperial' ? 5.678263 / r : si);
    const floor = l * w;
    const ua: [string, number][] = [
      ['Walls', uv(i.wallU, i.wallR) * (gross - glass)],
      ['Windows', U.si(i.window, u) * glass],
      ['Roof', uv(i.roofU, i.roofR) * floor],
      [
        'Floor',
        i.floorType === 'slab'
          ? F.si(i.slab, u) * perimeter
          : i.floorType === 'exposed'
            ? uv(i.floorU, i.floorR) * floor
            : 0,
      ],
      ['Air leakage', AIR * floor * h * i.ach],
    ];
    const k = sum(ua.map((p) => p[1]));
    const watts = k * dt;
    return {
      load: M.heat.show(watts, u),
      kw: watts / 1000,
      perArea: PER.show(watts / (floor * i.stories), u),
      coefficient: u === 'imperial' ? k / (W_PER_BTUH * 1.8) : k,
      difference: M.delta.show(dt, u),
      parts: ua
        .filter((p) => p[1] > 0)
        .map(([part, v]) => ({ part, loss: M.heat.show(v * dt, u), share: (100 * v) / k })),
    };
  },
  examples: [
    {
      title: 'Two-story house on a slab',
      inputs: { length: 10, width: 8, outside: -5 },
      // walls 0.35×160=56; win 32; roof 12.8; slab 33.48; air 0.335331×400×0.5=67.066; k=201.346
      outputs: { coefficient: 201.346, load: 5033.66, kw: 5.03366, perArea: 31.4604 },
      tolerance: 0.01,
    },
    {
      title: 'One-story US house',
      inputs: {
        units: 'imperial',
        length: 40,
        width: 30,
        height: 8,
        outside: 10,
        windows: 160,
        wallR: 12,
        window: 0.35,
        roofR: 30,
        floorType: 'exposed',
        floorR: 20,
        ach: 0.5,
        stories: 1,
      },
      // 80 + 56 + 40 + 60 + 86.4 = 322.4 × 60
      outputs: { coefficient: 322.4, load: 19344, perArea: 16.12 },
      tolerance: 0.01,
    },
    {
      title: 'Top-floor flat',
      inputs: {
        length: 10,
        width: 10,
        height: 3,
        outside: 0,
        windows: 20,
        wallU: 0.5,
        window: 2,
        roofU: 0.2,
        floorType: 'none',
        ach: 0,
        stories: 1,
      },
      outputs: {
        load: 2200,
        parts: [{ loss: 1000 }, { loss: 800 }, { loss: 400 }],
      },
    },
  ],
  refusals: [
    { inputs: { length: 10, width: 8, outside: 25 }, message: 'below' },
    { inputs: { length: 3, width: 3, height: 2, outside: 0, windows: 30 }, message: 'window area' },
  ],
});
