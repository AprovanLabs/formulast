import { check, defineFormula, f } from 'formulast';
import { qty } from '../_shared/units';

const mass = { unit: 'kg', follows: { weightUnit: { lb: { unit: 'lb' } } } };

// [name, % nitrogen by dry weight, C:N, % moisture by wet weight]
const MATERIALS: Record<string, [string, number, number, number]> = {
  grass: ['Grass clippings', 3.4, 17, 82],
  food: ['Mixed food scraps', 2.4, 15, 69],
  vegetable: ['Vegetable scraps', 2.7, 19, 87],
  fruit: ['Fruit waste', 1.4, 40, 80],
  seaweed: ['Seaweed', 1.9, 17, 53],
  treeTrimmings: ['Green tree trimmings', 3.1, 16, 70],
  leaves: ['Leaves', 0.9, 54, 38],
  straw: ['Straw', 0.7, 80, 12],
  shrub: ['Shrub trimmings', 1.0, 53, 15],
  cornCobs: ['Corn cobs', 0.6, 98, 15],
  riceHulls: ['Rice hulls', 0.3, 121, 14],
  cardboard: ['Corrugated cardboard', 0.1, 563, 8],
  sawdust: ['Sawdust', 0.24, 442, 39],
  cattle: ['Cattle manure', 2.4, 19, 81],
  horse: ['Horse manure', 1.6, 30, 72],
  sheep: ['Sheep manure', 2.7, 16, 69],
  hen: ['Laying hen manure', 8.0, 6, 69],
  broiler: ['Broiler litter', 2.7, 14, 37],
};
const options = Object.fromEntries(Object.entries(MATERIALS).map(([k, m]) => [k, m[0]]));

/** Carbon, nitrogen, and water in one unit of fresh weight. */
function parts(m: string) {
  const [, n, cn, w] = MATERIALS[m];
  const nitrogen = ((1 - w / 100) * n) / 100;
  return { c: nitrogen * cn, n: nitrogen, w: w / 100 };
}

export default defineFormula({
  title: 'Compost ratio',
  summary:
    'Estimates the carbon-to-nitrogen ratio and moisture of a compost mix and what to add to balance it.',
  about:
    'Compost breaks down fastest when the mix starts near 30 parts carbon to 1 part nitrogen, with 50–60% moisture. Too little carbon makes a smelly, soggy pile, and too much slows it down. Enter each ingredient by fresh weight. The ratio is worked out on dry matter, so wet greens count for less than their weight suggests. The water advice applies after you add the suggested material. Values are published averages and real materials vary widely, so treat the result as a starting point and adjust by smell and feel.',
  tags: [
    'compost',
    'c:n ratio',
    'carbon to nitrogen',
    'greens and browns',
    'composting',
    'manure',
    'garden',
    'moisture',
    'is my compost balanced',
  ],
  equation:
    'dry weight = weight × (1 − moisture)\nN = dry weight × N%\nC = N × C:N\nmix C:N = total C ÷ total N\namount to add = (target × N − C) ÷ (C per unit − target × N per unit)\nwater to add = (target moisture × weight − water) ÷ (1 − target moisture), for the balanced mix',
  sources: [
    {
      title: 'Cornell Waste Management Institute, C/N Ratio',
      url: 'https://compost.css.cornell.edu/calc/cn_ratio.html',
    },
    {
      title:
        'Rynk (ed.), On-Farm Composting Handbook (NRAES-54), Appendix A: Characteristics of Raw Materials',
      url: 'https://www.aphis.usda.gov/sites/default/files/CharacteristicsofRawMaterial.pdf',
    },
  ],
  inputs: {
    materials: f.table({
      label: 'Ingredients',
      min: 1,
      max: 20,
      columns: {
        material: f.choice({ label: 'Material', options }),
        weight: f.number({ label: 'Fresh weight', ...mass, min: 0.01, max: 1e7 }),
      },
    }),
    weightUnit: f.choice({
      label: 'Weight unit',
      default: 'kg',
      options: { kg: 'Kilograms', lb: 'Pounds' },
    }),
    target: f.number({ label: 'Target C:N ratio', min: 20, max: 50, default: 30 }),
    brown: f.choice({ label: 'Browns to add', default: 'leaves', advanced: true, options }),
    green: f.choice({ label: 'Greens to add', default: 'grass', advanced: true, options }),
    targetMoisture: f.percent({
      label: 'Target moisture',
      min: 40,
      max: 65,
      default: 55,
      advanced: true,
    }),
  },
  outputs: {
    ratio: f.text({ label: 'Carbon to nitrogen' }),
    verdict: f.text({ label: 'Balance' }),
    moisture: f.percent({ label: 'Current moisture', decimals: 0 }),
    toAdd: f.text({ label: 'To reach the target' }),
    balancedMoisture: f.percent({ label: 'Moisture after balancing', decimals: 0 }),
    waterToAdd: f.text({ label: 'Water to add to the balanced mix' }),
    cnRatio: f.number({ label: 'C:N as a number', decimals: 1 }),
    addAmount: f.number({
      label: 'Amount to add',
      ...mass,
      decimals: 1,
    }),
    breakdown: f.table({
      label: 'Share of each ingredient',
      columns: {
        material: f.text({ label: 'Material' }),
        cn: f.number({ label: 'C:N' }),
        carbon: f.percent({ label: 'Carbon', decimals: 0 }),
        nitrogen: f.percent({ label: 'Nitrogen', decimals: 0 }),
      },
    }),
  },
  compute: ({ materials, weightUnit, target, brown, green, targetMoisture }) => {
    check(
      MATERIALS[brown][2] > target,
      'Choose browns with a C:N ratio above the target.',
      'brown',
    );
    check(
      MATERIALS[green][2] < target,
      'Choose greens with a C:N ratio below the target.',
      'green',
    );
    let c = 0,
      n = 0,
      w = 0,
      total = 0;
    const rows = materials.map(({ material, weight }) => {
      const p = parts(material);
      c += p.c * weight;
      n += p.n * weight;
      w += p.w * weight;
      total += weight;
      return { material, c: p.c * weight, n: p.n * weight };
    });
    const r = c / n;
    const moisture = (w / total) * 100;
    let addAmount = 0;
    let toAdd = 'Nothing, the mix is on target';
    if (Math.abs(r - target) > 0.5) {
      const m = r < target ? brown : green;
      const p = parts(m);
      addAmount = (target * n - c) / (p.c - target * p.n);
      w += p.w * addAmount;
      total += addAmount;
      toAdd = `${qty(addAmount, weightUnit, addAmount < 10 ? 2 : 1)} of ${MATERIALS[m][0].toLowerCase()}`;
    }
    const tm = targetMoisture / 100;
    const water = Math.max(0, (tm * total - w) / (1 - tm));
    const balancedMoisture = (w / total) * 100;
    return {
      ratio: `${Math.round(r * 10) / 10}:1`,
      verdict:
        r < 25
          ? 'Too much nitrogen: add browns'
          : r > 35
            ? 'Too much carbon: add greens'
            : 'In the ideal range (25–35:1)',
      moisture,
      balancedMoisture,
      toAdd,
      waterToAdd:
        water > 0
          ? weightUnit === 'kg'
            ? qty(water, 'L')
            : qty(water / 8.34, 'gal')
          : balancedMoisture > 65
            ? 'None, the mix is wet'
            : 'None',
      cnRatio: r,
      addAmount,
      breakdown: rows.map((x) => ({
        material: MATERIALS[x.material][0],
        cn: MATERIALS[x.material][2],
        carbon: (x.c / c) * 100,
        nitrogen: (x.n / n) * 100,
      })),
    };
  },
  examples: [
    {
      title: 'Grass clippings and leaves',
      inputs: {
        materials: [
          { material: 'grass', weight: 10 },
          { material: 'leaves', weight: 10 },
        ],
      },
      outputs: {
        ratio: '34.6:1',
        cnRatio: 34.646,
        moisture: 60,
        addAmount: 6.833,
        balancedMoisture: 65.602,
        waterToAdd: 'None, the mix is wet',
      },
      tolerance: 0.001,
    },
    {
      title: 'Food scraps and cardboard',
      inputs: {
        materials: [
          { material: 'food', weight: 5 },
          { material: 'cardboard', weight: 0.5 },
        ],
        brown: 'cardboard',
      },
      outputs: { cnRatio: 21.694, addAmount: 0.638, toAdd: '0.64 kg of corrugated cardboard' },
      tolerance: 0.001,
    },
    {
      title: 'Cattle manure and straw',
      inputs: {
        weightUnit: 'lb',
        materials: [
          { material: 'cattle', weight: 500 },
          { material: 'straw', weight: 50 },
        ],
        brown: 'straw',
      },
      outputs: { cnRatio: 26.26, addAmount: 31.429, waterToAdd: 'None, the mix is wet' },
      tolerance: 0.001,
    },
    {
      title: 'Dry shrub trimmings',
      inputs: {
        materials: [
          { material: 'shrub', weight: 10 },
          { material: 'grass', weight: 5 },
        ],
      },
      outputs: {
        cnRatio: 43.471,
        moisture: 37.333,
        addAmount: 19.573,
        balancedMoisture: 62.621,
        waterToAdd: 'None',
      },
      tolerance: 0.001,
    },
    {
      title: 'Watering broiler litter and straw',
      inputs: { materials: [{ material: 'broiler', weight: 10 }], brown: 'straw' },
      outputs: { moisture: 37, addAmount: 8.836, balancedMoisture: 25.272, waterToAdd: '12.4 L' },
      tolerance: 0.001,
    },
  ],
  refusals: [
    {
      inputs: { materials: [{ material: 'grass', weight: 5 }], brown: 'food' },
      message: 'above the target',
    },
  ],
});
