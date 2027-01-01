import { check, defineFormula, f } from 'formulast';
import {
  KG_PER_LB,
  length,
  M_PER_FT,
  MM_PER_IN,
  measure,
  need,
  price,
  result,
  unitsField,
} from '../_shared/shop';

const MM2 = MM_PER_IN ** 2;
const L_PER_FT3 = 28.316846592;
const RHO = 7.85; // g/cm³

const METHODS = {
  mig: { name: 'MIG/MAG, solid wire (95%)', eff: 95, op: 30, gas: true },
  fcaw: { name: 'Flux-cored, gas-shielded (86%)', eff: 86, op: 30, gas: true },
  selfShielded: { name: 'Flux-cored, self-shielded (78%)', eff: 78, op: 30, gas: false },
  stick: { name: 'Stick (62%)', eff: 62, op: 25, gas: false },
  tig: { name: 'TIG (99%)', eff: 99, op: 25, gas: true },
  saw: { name: 'Submerged arc (99%)', eff: 99, op: 50, gas: false },
};
type Method = keyof typeof METHODS;
const by = (pick: (m: (typeof METHODS)[Method]) => number) => ({
  method: Object.fromEntries(Object.entries(METHODS).map(([k, m]) => [k, { default: pick(m) }])),
});
const GAS = Object.keys(METHODS).filter((k) => METHODS[k as Method].gas);

export default defineFormula({
  title: 'Welding cost',
  summary: 'Estimates filler metal, shielding gas, labor, and arc time for a welded joint.',
  about:
    'Weld metal comes from the joint’s cross-section, its length, and the density of steel (7.85 g/cm³), plus an allowance for reinforcement and overwelding. Fillets are equal-legged triangles. V grooves are single-sided with no root face. Filler bought is weld metal divided by deposition efficiency, and labor time is arc time divided by the operating factor, the share of paid time with the arc on. The process defaults are rough starting points; published operating factors run from about 20% to 45% for manual work. Take the deposition rate from your filler’s data sheet at 100% arc time. Gas flows only during arc time. Prices are placeholders. Power, flux, fit-up, and cleanup beyond the operating factor are left out.',
  tags: [
    'weld cost',
    'filler metal consumption',
    'weld metal weight',
    'deposition rate',
    'operating factor',
    'arc time',
    'welding estimate',
    'how much welding wire do i need',
  ],
  equation:
    'fillet area = z² ÷ 2\nV groove area = g × t + t² × tan(β ÷ 2)\nweld metal = area × length × density × (1 + extra)\nfiller = weld metal ÷ efficiency\narc time = weld metal ÷ deposition rate\nlabor time = arc time ÷ operating factor\ngas = flow × arc time',
  sources: [
    {
      title: 'ESAB Welding Filler Metal Data Book, filler metal calculations',
      url: 'https://econtent.adhq.com/dam/Original/10000/ESAB_242200947_Catalog.pdf',
    },
    {
      title: 'The Welder: Deposition rate, deposition efficiency, and production output',
      url: 'https://www.thefabricator.com/thewelder/article/consumables/understanding-the-relationship-between-deposition-rate-deposition-efficiency-and-production-output',
    },
  ],
  inputs: {
    units: unitsField('Metric (mm, kg)', 'US (in, lb)'),
    joint: f.choice({
      label: 'Joint',
      default: 'fillet',
      options: { fillet: 'Fillet', groove: 'Single-V groove', area: 'Known cross-section' },
    }),
    leg: f.optional(length('Fillet leg size', 1, 100, { when: { joint: 'fillet' } })),
    plate: f.optional(length('Plate thickness', 1, 200, { when: { joint: 'groove' } })),
    bevel: f.number({
      label: 'Included groove angle',
      unit: '°',
      min: 0,
      max: 120,
      default: 60,
      when: { joint: 'groove' },
    }),
    gap: length('Root gap', 0, 30, { default: 2, us: 0.0625, when: { joint: 'groove' } }),
    section: f.optional(
      measure('Weld cross-section', ['mm²', 'in²', MM2], 0.5, 50000, { when: { joint: 'area' } }),
    ),
    weldLength: measure('Total weld length', ['m', 'ft', M_PER_FT], 0.01, 100000),
    method: f.choice<Method>({
      label: 'Welding process',
      default: 'mig',
      options: Object.fromEntries(Object.entries(METHODS).map(([k, m]) => [k, m.name])) as Record<
        Method,
        string
      >,
    }),
    rate: measure('Deposition rate', ['kg/h', 'lb/h', KG_PER_LB], 0.05, 100, {
      help: 'Weld metal deposited per hour of arc time. Roughly 3–5 kg/h (7–11 lb/h) for MIG, 1–2 kg/h for stick, 0.5–1 kg/h for TIG.',
    }),
    operating: f.percent({
      label: 'Operating factor',
      min: 1,
      max: 100,
      default: 30,
      follows: by((m) => m.op),
      help: 'Share of paid time with the arc on.',
    }),
    efficiency: f.percent({
      label: 'Deposition efficiency',
      min: 20,
      max: 100,
      default: 95,
      follows: by((m) => m.eff),
    }),
    laborRate: f.money({ label: 'Labor and overhead per hour', min: 0, max: 10000, default: 60 }),
    fillerPrice: price('Filler', 'kg', 'lb', 6, 2.75),
    gasFlow: measure('Gas flow', ['L/min', 'ft³/h', L_PER_FT3 / 60], 0, 100, {
      default: 15,
      us: 35,
      when: { method: GAS },
    }),
    gasPrice: price('Gas', 'm³', '100 ft³', 5, 15, { when: { method: GAS } }),
    extra: f.percent({
      label: 'Extra for reinforcement',
      min: 0,
      max: 100,
      default: 10,
      advanced: true,
    }),
  },
  outputs: {
    total: f.money({ label: 'Total cost' }),
    perLength: f.money({
      label: 'Cost per meter',
      follows: { units: { us: { label: 'Cost per foot' } } },
    }),
    labor: f.money({ label: 'Labor cost' }),
    fillerCost: f.money({ label: 'Filler cost' }),
    gasCost: f.optional(f.money({ label: 'Gas cost' })),
    deposited: result('Weld metal deposited', 'kg', 'lb', 2),
    filler: result('Filler metal needed', 'kg', 'lb', 2),
    arcTime: f.number({ label: 'Arc time', unit: 'h', decimals: 2 }),
    laborTime: f.number({ label: 'Labor time', unit: 'h', decimals: 2 }),
    gas: f.optional(result('Shielding gas', 'm³', 'ft³', 2, 1)),
  },
  compute: (i) => {
    const us = i.units === 'us';
    let a: number;
    if (i.joint === 'fillet') a = need(i.leg, 'leg', 'fillet leg size') ** 2 / 2;
    else if (i.joint === 'groove') {
      const t = need(i.plate, 'plate', 'plate thickness');
      a = i.gap * t + t * t * Math.tan((i.bevel * Math.PI) / 360);
      check(a > 0, 'Give the groove an angle or a root gap.', 'gap');
    } else a = need(i.section, 'section', 'weld cross-section');
    // mm² × m = cm³.
    const cm3 = us ? a * i.weldLength * 12 * (MM_PER_IN / 10) ** 3 : a * i.weldLength;
    const kg = ((cm3 * RHO) / 1000) * (1 + i.extra / 100);
    const deposited = us ? kg / KG_PER_LB : kg;
    const filler = deposited / (i.efficiency / 100);
    const arcTime = deposited / i.rate;
    const laborTime = arcTime / (i.operating / 100);
    const labor = laborTime * i.laborRate;
    const fillerCost = filler * i.fillerPrice;
    const usesGas = METHODS[i.method].gas;
    const gas = usesGas ? (us ? i.gasFlow : (i.gasFlow * 60) / 1000) * arcTime : null;
    const gasCost = gas === null ? null : (us ? gas / 100 : gas) * i.gasPrice;
    const total = labor + fillerCost + (gasCost ?? 0);
    return {
      total,
      perLength: total / i.weldLength,
      labor,
      fillerCost,
      gasCost,
      deposited,
      filler,
      arcTime,
      laborTime,
      gas,
    };
  },
  examples: [
    {
      title: '20 m of 6 mm MIG fillet',
      inputs: { leg: 6, weldLength: 20, rate: 4 },
      outputs: {
        total: 178.5604382,
        perLength: 8.928021908,
        labor: 155.43,
        fillerCost: 19.63326316,
        gasCost: 3.497175,
        deposited: 3.1086,
        filler: 3.272210526,
        arcTime: 0.77715,
        laborTime: 2.5905,
        gas: 0.699435,
      },
    },
    {
      title: 'V groove with flux-cored wire',
      inputs: { joint: 'groove', plate: 12, weldLength: 5, method: 'fcaw', rate: 5 },
      outputs: {
        total: 221.4635558,
        perLength: 44.29271116,
        labor: 185.0280837,
        fillerCost: 32.27234019,
        gasCost: 4.163131884,
        deposited: 4.625702094,
        filler: 5.378723365,
        arcTime: 0.9251404187,
        laborTime: 3.083801396,
        gas: 0.8326263768,
      },
    },
    {
      title: '1/4 in stick fillets',
      inputs: { units: 'us', leg: 0.25, weldLength: 100, method: 'stick', rate: 3, laborRate: 75 },
      outputs: {
        total: 1221.735243,
        perLength: 12.21735243,
        labor: 1169.846874,
        fillerCost: 51.88836941,
        gasCost: null,
        deposited: 11.69846874,
        filler: 18.86849797,
        arcTime: 3.89948958,
        laborTime: 15.59795832,
        gas: null,
      },
    },
    {
      title: 'MIG in US units, known section',
      inputs: {
        units: 'us',
        joint: 'area',
        section: 0.1,
        weldLength: 50,
        rate: 9,
        operating: 40,
        extra: 0,
      },
      outputs: {
        total: 342.7819262,
        perLength: 6.855638523,
        labor: 283.5992422,
        fillerCost: 49.25671049,
        gasCost: 9.925973477,
        deposited: 17.01595453,
        filler: 17.91153109,
        arcTime: 1.890661615,
        laborTime: 4.726654037,
        gas: 66.17315651,
      },
    },
    {
      title: 'Inch V groove',
      inputs: { units: 'us', joint: 'groove', plate: 0.5, weldLength: 10, rate: 8 },
      outputs: {
        total: 187.6695804,
        perLength: 18.76695804,
        labor: 164.3284534,
        fillerCost: 19.02750513,
        gasCost: 4.313621901,
        deposited: 6.573138135,
        filler: 6.919092774,
        arcTime: 0.8216422669,
        laborTime: 2.738807556,
        gas: 28.75747934,
      },
    },
    {
      title: 'Known cross-section',
      inputs: { joint: 'area', section: 60, weldLength: 10, rate: 4 },
      outputs: {
        total: 297.6007303,
        perLength: 29.76007303,
        labor: 259.05,
        fillerCost: 32.72210526,
        gasCost: 5.828625,
        deposited: 5.181,
        filler: 5.453684211,
        arcTime: 1.29525,
        laborTime: 4.3175,
        gas: 1.165725,
      },
    },
  ],
  refusals: [
    {
      inputs: { joint: 'groove', plate: 10, bevel: 0, gap: 0, weldLength: 1, rate: 3 },
      message: 'root gap',
    },
  ],
});
