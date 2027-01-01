import { check, defineFormula, f } from 'formulast';
import { extra, MAX, money, pct, rate, TAX } from '../_shared/money';

const US_2027 = [
  { over: 0, rate: 0 },
  { over: 51050, rate: 15 },
  { over: 563200, rate: 20 },
];

export default defineFormula({
  title: 'Capital gains tax',
  summary:
    'Estimates tax on the profit from selling an asset, after costs, losses, and any allowance.',
  about:
    'A capital gain is the sale proceeds less what you paid and the costs of buying and selling. Losses elsewhere and any tax-free allowance reduce it. Where the rate depends on income, as with US long-term gains, the gain is stacked on top of your other taxable income and each slice takes its own rate. For a flat rate, enter one bracket starting at 0. For short-term gains, enter your ordinary income brackets. An additional tax, such as a state tax, can apply to the whole gain or only to the part above an income threshold. The US net investment income tax is 3.8% on the smaller of investment income and modified adjusted gross income above $200,000 for single filers or $250,000 for joint filers. This counts only the gain entered here as investment income. A net loss produces no tax here.',
  tags: [
    'capital gains tax',
    'cgt',
    'capital gain',
    'long term capital gains',
    'cost basis',
    'stock sale',
    'investment tax',
    'niit',
    'how much tax will i pay',
  ],
  equation:
    'gain = proceeds − cost basis − costs\ntaxable gain = max(0, gain − losses − allowance)\ntax = Σ rate × slice of gain stacked above other income + surtax × min(taxable gain, max(0, income for surtax − surtax threshold))',
  sources: [
    {
      title: 'IRS Tax Topic 409, Capital gains and losses',
      url: 'https://www.irs.gov/taxtopics/tc409',
    },
    {
      title: 'IRS Revenue Procedure 2026-35, capital gain thresholds for 2027',
      url: 'https://www.irs.gov/pub/irs-drop/rp-26-35.pdf',
    },
    {
      title: 'IRS Tax Topic 559, Net investment income tax',
      url: 'https://www.irs.gov/taxtopics/tc559',
    },
  ],
  caution: TAX,
  inputs: {
    proceeds: f.money({ label: 'Sale proceeds', min: 0, max: MAX }),
    basis: f.money({
      label: 'Cost basis',
      min: 0,
      max: MAX,
      help: 'What you paid, adjusted for improvements or reinvested dividends.',
    }),
    brackets: f.table({
      label: 'Rates',
      min: 1,
      max: 20,
      help: 'Thresholds apply to total taxable income. Use a single row from 0 for a flat rate.',
      columns: {
        over: f.money({ label: 'Income over', min: 0, max: MAX }),
        rate: f.percent({ label: 'Rate', min: 0, max: 100 }),
      },
    }),
    otherIncome: extra('Other taxable income'),
    costs: extra('Buying and selling costs', { advanced: true }),
    losses: extra('Losses to offset', { advanced: true }),
    allowance: extra('Tax-free allowance', { advanced: true }),
    surtax: rate('Additional flat tax', {
      max: 50,
      step: 0.1,
      default: 0,
      advanced: true,
      help: 'State tax or a surcharge such as the 3.8% US net investment income tax.',
    }),
    surtaxOver: extra('Additional tax starts above', {
      advanced: true,
      help: 'Income threshold. Leave at 0 to tax the whole gain. US net investment income tax: $200,000 single, $250,000 joint.',
    }),
    surtaxAddBack: extra('Deductions to add back for that threshold', {
      advanced: true,
      help: 'The US threshold uses income before the standard or itemized deduction. Enter that deduction here.',
    }),
  },
  outputs: {
    tax: money('Capital gains tax'),
    gain: money('Gain or loss'),
    taxable: money('Taxable gain'),
    effective: pct('Effective rate on the gain'),
    kept: money('Gain after tax'),
    netProceeds: money('Proceeds after costs and tax'),
    slices: f.table({
      label: 'Tax by rate',
      columns: { rate: pct('Rate'), amount: money('Gain taxed'), tax: money('Tax') },
    }),
  },
  compute: (i) => {
    const sorted = i.brackets.slice().sort((a, b) => a.over - b.over);
    for (let k = 1; k < sorted.length; k++)
      check(
        sorted[k].over > sorted[k - 1].over,
        'Two rates start at the same income. Give each its own threshold.',
        'brackets',
      );
    const gain = i.proceeds - i.basis - i.costs;
    const taxable = Math.max(0, gain - i.losses - i.allowance);
    const lo = i.otherIncome;
    const hi = lo + taxable;
    let tax = 0;
    const slices = [];
    for (let k = 0; k < sorted.length; k++) {
      const top = k + 1 < sorted.length ? sorted[k + 1].over : Infinity;
      const part = Math.min(hi, top) - Math.max(lo, sorted[k].over);
      if (part <= 0) continue;
      const t = (part * sorted[k].rate) / 100;
      tax += t;
      slices.push({ rate: sorted[k].rate, amount: part, tax: t });
    }
    const exposed = Math.min(taxable, Math.max(0, hi + i.surtaxAddBack - i.surtaxOver));
    if (i.surtax > 0 && exposed > 0) {
      const t = (exposed * i.surtax) / 100;
      tax += t;
      slices.push({ rate: i.surtax, amount: exposed, tax: t });
    }
    return {
      tax,
      gain,
      taxable,
      effective: gain >= 0.01 ? (tax / gain) * 100 : 0,
      kept: gain - tax,
      netProceeds: i.proceeds - i.costs - tax,
      slices,
    };
  },
  examples: [
    {
      title: 'US long-term gain, single filer 2027',
      inputs: { proceeds: 90000, basis: 50000, otherIncome: 40000, brackets: US_2027 },
      outputs: {
        gain: 40000,
        tax: 4342.5,
        kept: 35657.5,
        slices: [
          { amount: 11050, tax: 0 },
          { amount: 28950, tax: 4342.5 },
        ],
      },
    },
    {
      title: 'Large gain crossing into 20%',
      inputs: {
        proceeds: 400000,
        basis: 100000,
        otherIncome: 363200,
        brackets: US_2027,
        surtax: 3.8,
        surtaxOver: 200000,
      },
      outputs: { tax: 61400, effective: 20.4667 },
      tolerance: 0.001,
    },
    {
      title: 'NIIT on part of the gain',
      inputs: {
        proceeds: 90000,
        basis: 50000,
        otherIncome: 180000,
        brackets: US_2027,
        surtax: 3.8,
        surtaxOver: 200000,
      },
      outputs: {
        tax: 6760,
        slices: [
          { amount: 40000, tax: 6000 },
          { amount: 20000, tax: 760 },
        ],
      },
    },
    {
      title: 'NIIT with the deduction added back',
      inputs: {
        proceeds: 90000,
        basis: 50000,
        otherIncome: 163400,
        brackets: US_2027,
        surtax: 3.8,
        surtaxOver: 200000,
        surtaxAddBack: 16600,
      },
      outputs: { tax: 6760 },
    },
    {
      title: 'Flat rate with costs and allowance',
      inputs: {
        proceeds: 30000,
        basis: 18000,
        costs: 500,
        losses: 1500,
        allowance: 3000,
        brackets: [{ over: 0, rate: 24 }],
      },
      outputs: { gain: 11500, taxable: 7000, tax: 1680, netProceeds: 27820 },
    },
    {
      title: 'Sold at a loss',
      inputs: { proceeds: 8000, basis: 10000, brackets: US_2027 },
      outputs: { gain: -2000, tax: 0, taxable: 0, slices: [] },
    },
  ],
});
