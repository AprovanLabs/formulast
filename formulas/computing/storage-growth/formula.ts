import { check, defineFormula, f } from 'formulast';
import { ceilSafe } from '../_shared/units';

export default defineFormula({
  title: 'Storage growth',
  summary: 'Projects how much storage you will need and when the space you have runs out.',
  about:
    'Start from the data stored today and how fast it grows each month, either by a percentage that compounds or by a fixed amount. The copies factor covers replication and backups, and the compression ratio shrinks what is actually written. Give the installed capacity to see how many months remain before usage crosses your fill limit. Sizes are in TB, though the arithmetic holds for any one unit.',
  tags: [
    'storage',
    'capacity planning',
    'data growth',
    'disk space',
    'forecast',
    'retention',
    'infrastructure',
    'when will my disk be full',
  ],
  equation:
    'compound: data(m) = data₀ × (1 + g)^m\nlinear: data(m) = data₀ + a × m\nstored = data × copies ÷ compression',
  inputs: {
    current: f.number({ label: 'Data stored now', unit: 'TB', min: 0, max: 1e9 }),
    model: f.choice({
      label: 'Growth pattern',
      default: 'compound',
      options: { compound: 'Percentage per month', linear: 'Fixed amount per month' },
    }),
    rate: f.percent({
      label: 'Monthly growth',
      min: 0,
      max: 100,
      default: 5,
      step: 0.5,
      help: 'Used for percentage growth.',
    }),
    added: f.number({
      label: 'Added each month',
      unit: 'TB',
      min: 0,
      max: 1e9,
      default: 1,
      help: 'Used for fixed growth.',
    }),
    months: f.integer({ label: 'Forecast horizon', unit: 'months', min: 1, max: 120, default: 24 }),
    capacity: f.optional(
      f.number({ label: 'Installed capacity', unit: 'TB', min: 0.001, max: 1e12 }),
    ),
    fillLimit: f.percent({
      label: 'Fill limit',
      min: 1,
      max: 100,
      default: 80,
      advanced: true,
      help: 'Plan to expand before usage passes this share.',
    }),
    copies: f.number({
      label: 'Copies kept',
      min: 1,
      max: 20,
      default: 1,
      step: 0.5,
      advanced: true,
      help: 'Replication factor, including backups.',
    }),
    compression: f.number({
      label: 'Compression ratio',
      unit: '×',
      min: 1,
      max: 100,
      default: 1,
      step: 0.1,
      advanced: true,
      help: '2 means data takes half the space.',
    }),
  },
  outputs: {
    projected: f.number({ label: 'Storage needed at horizon', unit: 'TB', decimals: 2 }),
    now: f.number({ label: 'Storage used now', unit: 'TB', decimals: 2 }),
    growth: f.number({ label: 'Growth over horizon', unit: 'TB', decimals: 2 }),
    monthsLeft: f.optional(
      f.number({
        label: 'Time until fill limit',
        unit: 'months',
        decimals: 1,
        help: 'Blank without a capacity or without growth.',
      }),
    ),
    toBuy: f.optional(f.number({ label: 'Capacity to add by horizon', unit: 'TB', decimals: 2 })),
    recommended: f.number({
      label: 'Capacity for the horizon',
      unit: 'TB',
      decimals: 2,
      help: 'Keeps usage at the fill limit.',
    }),
    timeline: f.table({
      label: 'Monthly forecast',
      columns: {
        month: f.integer({ label: 'Month' }),
        used: f.number({ label: 'Used', unit: 'TB', decimals: 2 }),
        limit: f.optional(f.number({ label: 'Fill limit', unit: 'TB', decimals: 2 })),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'timeline',
    x: 'month',
    y: ['used', 'limit'],
    title: 'Storage over time',
  },
  compute: ({ current, model, rate, added, months, capacity, fillLimit, copies, compression }) => {
    const k = copies / compression;
    const g = rate / 100;
    check(
      model === 'linear' || current > 0,
      'Percentage growth needs some data to start from.',
      'current',
    );
    const at = (m: number) =>
      (model === 'compound' ? current * (1 + g) ** m : current + added * m) * k;
    const now = at(0);
    const projected = at(months);
    check(
      projected < 1e15,
      'That growth is too steep to forecast. Lower the rate or shorten the horizon.',
      'rate',
    );
    const limit = capacity === null ? null : (capacity * fillLimit) / 100;
    let monthsLeft: number | null = null;
    if (limit !== null) {
      if (now >= limit) monthsLeft = 0;
      else if (model === 'compound' && g > 0) monthsLeft = Math.log(limit / now) / Math.log1p(g);
      else if (model === 'linear' && added > 0) monthsLeft = (limit - now) / (added * k);
    }
    const recommended = projected / (fillLimit / 100);
    const every = ceilSafe(months / 60);
    const timeline = [];
    for (let m = 0; ; m = Math.min(months, m + every)) {
      timeline.push({ month: m, used: at(m), limit });
      if (m === months) break;
    }
    return {
      projected,
      now,
      growth: projected - now,
      monthsLeft,
      toBuy: capacity === null ? null : Math.max(0, recommended - capacity),
      recommended,
      timeline,
    };
  },
  examples: [
    {
      title: 'Compounding 4% a month',
      inputs: { current: 40, rate: 4, months: 24, capacity: 100 },
      outputs: {
        projected: 102.5321666,
        monthsLeft: 17.67298769,
        recommended: 128.1652082,
        toBuy: 28.16520824,
      },
    },
    {
      title: 'Fixed 5 TB a month',
      inputs: { current: 100, model: 'linear', added: 5, months: 12, capacity: 200, fillLimit: 90 },
      outputs: { projected: 160, monthsLeft: 16, toBuy: 0 },
    },
    {
      title: 'Three replicas, compressed',
      inputs: { current: 10, model: 'linear', added: 2, months: 3, copies: 3, compression: 2 },
      outputs: {
        now: 15,
        projected: 24,
        monthsLeft: null,
        timeline: [{ used: 15 }, { used: 18 }, { used: 21 }, { used: 24, limit: null }],
      },
    },
    {
      title: 'Already past the limit',
      inputs: { current: 90, capacity: 100 },
      outputs: { monthsLeft: 0 },
    },
  ],
  refusals: [{ inputs: { current: 0 }, message: 'needs some data' }],
});
