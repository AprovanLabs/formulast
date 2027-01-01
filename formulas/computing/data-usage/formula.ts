import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Monthly data usage',
  summary: 'Adds up the data that streaming, calls, browsing, and downloads use in a month.',
  about:
    'List what you do online, how long you do it each day, and how much data each hour takes. The example uses the upper figures Netflix publishes for video; other services, settings, and call apps differ, so adjust the rates to match yours. One gigabyte per hour equals about 2.22 Mbit/s. Compare the total with a plan’s allowance to see what is left or how much you would go over.',
  tags: [
    'data usage',
    'data cap',
    'internet usage',
    'streaming data',
    'mobile data',
    'hotspot',
    'gb per month',
    'bandwidth',
    'how much data do i use',
  ],
  equation:
    'monthly GB = Σ hours per day × GB per hour × days + downloads\nGB per hour = Mbit/s × 0.45',
  sources: [
    {
      title: 'Netflix Help Center, How to control how much data Netflix uses',
      url: 'https://help.netflix.com/en/node/87',
    },
  ],
  inputs: {
    activities: f.table({
      label: 'Activities',
      min: 1,
      max: 30,
      columns: {
        name: f.text({ label: 'Activity', maxLength: 60 }),
        hours: f.number({ label: 'Per day', unit: 'h', min: 0, max: 24, step: 0.5 }),
        rate: f.number({ label: 'Data rate', unit: 'GB/h', min: 0, max: 10000, step: 0.1 }),
      },
    }),
    downloads: f.number({
      label: 'Downloads and updates per month',
      unit: 'GB',
      min: 0,
      max: 1e7,
      default: 0,
    }),
    allowance: f.optional(f.number({ label: 'Plan allowance', unit: 'GB', min: 0.01, max: 1e7 })),
    days: f.integer({
      label: 'Days of use per month',
      min: 1,
      max: 31,
      default: 30,
      advanced: true,
    }),
  },
  outputs: {
    monthly: f.number({ label: 'Data per month', unit: 'GB', decimals: 1 }),
    daily: f.number({ label: 'Average per day', unit: 'GB', decimals: 2 }),
    used: f.optional(f.percent({ label: 'Share of allowance', decimals: 0 })),
    left: f.optional(f.number({ label: 'Left over', unit: 'GB', decimals: 1 })),
    over: f.optional(f.number({ label: 'Over the allowance', unit: 'GB', decimals: 1 })),
    lasts: f.optional(
      f.number({
        label: 'Allowance lasts',
        unit: 'days',
        decimals: 1,
        help: 'At the average daily rate.',
      }),
    ),
    breakdown: f.table({
      label: 'Usage by activity',
      columns: {
        name: f.text({ label: 'Activity' }),
        gb: f.number({ label: 'Per month', unit: 'GB', decimals: 1 }),
        share: f.percent({ label: 'Share', decimals: 0 }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'breakdown',
    x: 'name',
    y: ['gb'],
    title: 'Data per month by activity',
  },
  compute: ({ activities, downloads, allowance, days }) => {
    const rows = activities.map((a, i) => ({
      name: a.name.trim() || `Activity ${i + 1}`,
      gb: a.hours * a.rate * days,
    }));
    if (downloads > 0) rows.push({ name: 'Downloads', gb: downloads });
    const monthly = rows.reduce((t, r) => t + r.gb, 0);
    const daily = monthly / days;
    const has = allowance !== null;
    return {
      monthly,
      daily,
      used: has ? (monthly / allowance) * 100 : null,
      left: has && monthly <= allowance ? allowance - monthly : null,
      over: has && monthly > allowance ? monthly - allowance : null,
      lasts: has && daily > 0 ? allowance / daily : null,
      breakdown: rows.map((r) => ({ ...r, share: monthly > 0 ? (r.gb / monthly) * 100 : 0 })),
    };
  },
  examples: [
    {
      title: 'Household broadband',
      inputs: {
        activities: [
          { name: 'HD video', hours: 3, rate: 3 },
          { name: '4K video', hours: 1, rate: 7 },
          { name: 'Video calls', hours: 2, rate: 1.5 },
          { name: 'Music', hours: 2, rate: 0.15 },
          { name: 'Browsing', hours: 3, rate: 0.1 },
        ],
        downloads: 100,
        allowance: 1200,
      },
      outputs: { monthly: 688, left: 512, over: null },
    },
    {
      title: 'Phone plan that runs out',
      inputs: {
        activities: [
          { name: 'SD video', hours: 1, rate: 1 },
          { name: 'Music', hours: 2, rate: 0.1 },
        ],
        allowance: 20,
      },
      outputs: { monthly: 36, daily: 1.2, used: 180, over: 16, lasts: 16.6666667 },
    },
    {
      title: 'Workdays only',
      inputs: { activities: [{ name: 'Video calls', hours: 4, rate: 1.25 }], days: 22 },
      outputs: { monthly: 110, daily: 5, used: null },
    },
  ],
});
