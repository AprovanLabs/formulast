import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Cloud hosting cost',
  summary: 'Adds up compute, storage, outbound traffic, and fixed fees into a monthly cloud bill.',
  about:
    'A first estimate of what a workload costs to host. Enter current list prices from your provider, since they vary by region and change over time. Compute is billed per instance-hour, and the discount applies to compute only, as with reserved instances or savings plans. A month is taken as 730 hours by default. Taxes, support plans, tiered pricing, and per-request charges are left out unless you fold them into the fixed fees.',
  tags: [
    'cloud cost',
    'hosting',
    'aws',
    'azure',
    'gcp',
    'finops',
    'egress',
    'infrastructure',
    'server cost',
    'how much will hosting cost',
  ],
  equation:
    'compute = instances × hourly price × hours × (1 − discount)\nstorage = GB × price per GB-month\negress = max(0, GB − free GB) × price per GB',
  inputs: {
    instances: f.integer({ label: 'Instances', min: 0, max: 1e6 }),
    hourly: f.money({
      label: 'Price per instance-hour',
      min: 0,
      max: 1e5,
      step: 0.01,
      decimals: 4,
    }),
    storage: f.number({ label: 'Storage', unit: 'GB', min: 0, max: 1e12, default: 0 }),
    storagePrice: f.money({
      label: 'Storage price per GB-month',
      min: 0,
      max: 1000,
      step: 0.01,
      default: 0.1,
      decimals: 4,
    }),
    egress: f.number({
      label: 'Outbound traffic per month',
      unit: 'GB',
      min: 0,
      max: 1e12,
      default: 0,
    }),
    egressPrice: f.money({
      label: 'Traffic price per GB',
      min: 0,
      max: 1000,
      step: 0.01,
      default: 0.09,
      decimals: 4,
    }),
    fixed: f.money({
      label: 'Other fixed monthly fees',
      min: 0,
      max: 1e10,
      default: 0,
      help: 'Load balancers, managed databases, licenses.',
    }),
    hours: f.number({
      label: 'Hours run per month',
      unit: 'h',
      min: 0,
      max: 744,
      default: 730,
      advanced: true,
    }),
    discount: f.percent({
      label: 'Compute discount',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
    freeEgress: f.number({
      label: 'Free outbound traffic',
      unit: 'GB',
      min: 0,
      max: 1e12,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    monthly: f.money({ label: 'Monthly cost' }),
    yearly: f.money({ label: 'Yearly cost' }),
    compute: f.money({ label: 'Compute' }),
    storageCost: f.money({ label: 'Storage' }),
    egressCost: f.money({ label: 'Outbound traffic' }),
    fixedCost: f.money({ label: 'Fixed fees' }),
    savings: f.money({ label: 'Saved by compute discount' }),
    perHour: f.money({ label: 'Average per hour' }),
  },
  compute: (i) => {
    const list = i.instances * i.hourly * i.hours;
    const compute = list * (1 - i.discount / 100);
    const storageCost = i.storage * i.storagePrice;
    const egressCost = Math.max(0, i.egress - i.freeEgress) * i.egressPrice;
    const monthly = compute + storageCost + egressCost + i.fixed;
    return {
      monthly,
      yearly: monthly * 12,
      compute,
      storageCost,
      egressCost,
      fixedCost: i.fixed,
      savings: list - compute,
      perHour: monthly / 730,
    };
  },
  examples: [
    {
      title: 'Small production service',
      inputs: {
        instances: 3,
        hourly: 0.192,
        storage: 500,
        storagePrice: 0.08,
        egress: 2000,
        egressPrice: 0.09,
        fixed: 45,
      },
      outputs: {
        compute: 420.48,
        storageCost: 40,
        egressCost: 180,
        monthly: 685.48,
        yearly: 8225.76,
      },
    },
    {
      title: 'With a commitment discount',
      inputs: {
        instances: 10,
        hourly: 0.5,
        discount: 40,
        egress: 1000,
        egressPrice: 0.1,
        freeEgress: 100,
      },
      outputs: { compute: 2190, savings: 1460, egressCost: 90, monthly: 2280 },
    },
    {
      title: 'Office-hours test server',
      inputs: { instances: 1, hourly: 0.25, hours: 220 },
      outputs: { monthly: 55 },
    },
  ],
});
