import { check, defineFormula, f } from 'formulast';
import { BTU, GAL, labels, measure, TON } from '../_shared/measures';

const KWH = 1e6 / 3412.141633; // kWh per million BTU
const perGal = (btu: number) => (btu * BTU) / 3.6e6 / GAL; // kWh per liter

// Label, kWh per metric unit, metric unit, metric units per US unit, US unit.
const FUELS = {
  heatPump: ['Heat pump', 1, 'kWh', 1, 'kWh'],
  electric: ['Electric heat', 1, 'kWh', 1, 'kWh'],
  gasEnergy: ['Gas by energy', 1, 'kWh', KWH / 10, 'therm'],
  gasVolume: ['Gas by volume', (1036 * 35.3146667 * BTU) / 3.6e6, 'm³', 2.83168466, 'ccf'],
  propane: ['Propane', perGal(91452), 'L', GAL, 'gal'],
  oil: ['Heating oil', perGal(138500), 'L', GAL, 'gal'],
  pellets: ['Wood pellets', (16.5 * KWH * 1000) / TON, 't', TON / 1000, 'ton'],
  wood: ['Firewood', 20 * KWH, 'cord', 1, 'cord'],
} as const;

const NAMES: Record<keyof typeof FUELS, string> = {
  heatPump: 'Heat pump',
  electric: 'Electric resistance',
  gasEnergy: 'Natural gas',
  gasVolume: 'Natural gas',
  propane: 'Propane',
  oil: 'Heating oil',
  pellets: 'Wood pellets',
  wood: 'Firewood',
};
const DEMAND = measure('kWh', 'million BTU', KWH);

export default defineFormula({
  title: 'Heating fuel cost',
  summary:
    'Compares what heat pumps, furnaces, boilers, and stoves cost for the same delivered heat.',
  about:
    'Puts fuels sold in different units on one scale: the cost of the heat that reaches your rooms. Enter each price and the seasonal efficiency of the equipment. For a heat pump, efficiency is its seasonal COP × 100, so a COP of 3 is 300%. An HSPF2 rating divided by 3.412 gives a rough COP. Heat contents are US EIA averages; wood pellets are taken as 16.5 million BTU per US ton. Firewood varies widely with species and dryness. Installation, maintenance, and fixed charges are left out.',
  tags: [
    'heating cost',
    'fuel comparison',
    'heat pump vs gas',
    'cost per million btu',
    'propane',
    'heating oil',
    'natural gas',
    'cop',
    'cheapest way to heat a home',
  ],
  equation:
    'cost per unit of heat = price ÷ (heat content × efficiency)\nseason cost = heat needed × cost per unit\nbreak-even COP = electricity price ÷ cost per kWh of the other heat',
  sources: [
    {
      title: 'US EIA, How do I compare the cost of heating fuels?',
      url: 'https://www.eia.gov/tools/faqs/faq.php?id=987',
    },
    {
      title: 'US EIA, Energy units and calculators explained',
      url: 'https://www.eia.gov/energyexplained/units-and-calculators/',
    },
  ],
  chart: {
    type: 'bar',
    table: 'ranking',
    x: 'system',
    y: ['season'],
    title: 'Cost for the season',
  },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (kWh, L, m³)', imperial: 'US (therms, gal, BTU)' },
    }),
    systems: f.table({
      label: 'Heating systems',
      min: 1,
      max: 12,
      help: 'Price per kWh of electricity or gas by energy, m³ of gas by volume, liter of propane or oil, tonne of pellets, or cord of wood.',
      follows: {
        units: {
          imperial: {
            help: 'Price per kWh of electricity, therm or 100 ft³ of gas, gallon of propane or oil, short ton of pellets, or cord of wood.',
          },
        },
      },
      columns: {
        fuel: f.choice({ label: 'System', options: labels(FUELS) }),
        price: f.money({ label: 'Price per unit', min: 0.001, max: 100000, step: 0.01 }),
        efficiency: f.percent({ label: 'Efficiency', min: 5, max: 800 }),
      },
    }),
    demand: DEMAND.def('Heat needed per season', 12000, 50, 1, 1e9, {
      us: [0.1, 1e6],
      help: 'Heat delivered to the rooms. From past bills, multiply fuel energy by the old system’s efficiency.',
    }),
  },
  outputs: {
    cheapest: f.text({ label: 'Cheapest system' }),
    lowest: f.money({ label: 'Lowest season cost' }),
    saving: f.optional(f.money({ label: 'Saving over the next cheapest' })),
    breakEven: f.optional(
      f.number({
        label: 'Heat pump COP to match the best fuel',
        decimals: 2,
        help: 'Compares the first heat pump’s electricity price with the cheapest system that burns fuel.',
      }),
    ),
    ranking: f.table({
      label: 'Comparison',
      columns: {
        system: f.text({ label: 'System' }),
        rate: f.money({
          label: 'Per 100 kWh of heat',
          follows: { units: { imperial: { label: 'Per million BTU of heat' } } },
        }),
        season: f.money({ label: 'Season cost' }),
        used: f.text({ label: 'Fuel used' }),
      },
    }),
  },
  compute: (i) => {
    const us = i.units === 'imperial';
    const need = DEMAND.si(i.demand, i.units);
    const block = us ? KWH : 100;
    const rows = i.systems.map((s) => {
      const [, content, mu, k, uu] = FUELS[s.fuel];
      const electric = s.fuel === 'heatPump' || s.fuel === 'electric';
      check(
        s.fuel === 'heatPump' || s.efficiency <= 110,
        `${NAMES[s.fuel]} can’t exceed about 100% efficiency. Only heat pumps go higher.`,
        'systems',
      );
      const perUnit = content * (us ? k : 1) * (s.efficiency / 100);
      const used = need / perUnit;
      return {
        fuel: s.fuel,
        electric,
        price: s.price,
        rate: s.price / perUnit,
        text: `${used < 20 ? Number(used.toFixed(1)) : Math.round(used)} ${us ? uu : mu}`,
      };
    });
    rows.sort((a, b) => a.rate - b.rate);
    const pump = i.systems.find((s) => s.fuel === 'heatPump');
    const burner = rows.find((r) => !r.electric);
    return {
      cheapest: NAMES[rows[0].fuel],
      lowest: rows[0].rate * need,
      saving: rows.length > 1 ? (rows[1].rate - rows[0].rate) * need : null,
      breakEven: pump && burner ? pump.price / burner.rate : null,
      ranking: rows.map((r) => ({
        system: NAMES[r.fuel],
        rate: r.rate * block,
        season: r.rate * need,
        used: r.text,
      })),
    };
  },
  examples: [
    {
      title: 'Gas, heat pump, and propane in the US',
      inputs: {
        units: 'imperial',
        systems: [
          { fuel: 'heatPump', price: 0.16, efficiency: 300 },
          { fuel: 'gasEnergy', price: 1.5, efficiency: 95 },
          { fuel: 'propane', price: 2.8, efficiency: 95 },
          { fuel: 'electric', price: 0.16, efficiency: 100 },
        ],
      },
      outputs: {
        cheapest: 'Heat pump',
        lowest: 781.523,
        breakEven: 2.9698,
        ranking: [{ rate: 15.6307 }, { rate: 15.7895 }, { rate: 32.2286 }, { rate: 46.8921 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Heat pump against a gas boiler',
      inputs: {
        systems: [
          { fuel: 'gasEnergy', price: 0.08, efficiency: 90 },
          { fuel: 'heatPump', price: 0.28, efficiency: 350 },
        ],
        demand: 10000,
      },
      outputs: { cheapest: 'Heat pump', lowest: 800, saving: 88.8889, breakEven: 3.15 },
      tolerance: 0.001,
    },
    {
      title: 'Oil boiler in liters',
      inputs: { systems: [{ fuel: 'oil', price: 1, efficiency: 85 }], demand: 10000 },
      // 138500 × 1055.05585 / 3.6e6 / 3.78541 = 10.7228 kWh/L
      outputs: { lowest: 1097.17, saving: null, breakEven: null },
      tolerance: 0.01,
    },
  ],
  refusals: [
    { inputs: { systems: [{ fuel: 'oil', price: 1, efficiency: 300 }] }, message: 'heat pumps' },
  ],
});
