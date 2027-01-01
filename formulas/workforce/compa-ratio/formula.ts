import { check, defineFormula, f } from 'formulast';
import { amount, EMPLOYMENT, money, num, pct } from '../_shared/common';

const pay = (label: string, help?: string) => amount(label, { min: 0.01, max: 1e9, help });
const QUARTERS = ['First quartile', 'Second quartile', 'Third quartile', 'Fourth quartile'];

export default defineFormula({
  title: 'Compa ratio',
  summary:
    'Compares pay with the midpoint of a salary range and shows how far through the range it sits.',
  about:
    'The compa ratio divides pay by the range midpoint, so 100% is right on the midpoint. Range penetration places pay between the minimum at 0% and the maximum at 100%, and falls outside those bounds when pay is outside the range. Use the same period for every figure, whether hourly or annual, and full-time rates for part-time staff. The midpoint is halfway between minimum and maximum unless you give the one your pay structure uses. Neither measure says whether pay is fair on its own; experience, performance, and location matter too.',
  tags: [
    'compa-ratio',
    'comparative ratio',
    'range penetration',
    'salary range',
    'pay band',
    'compensation',
    'where am i in my pay band',
  ],
  equation:
    'compa ratio = pay ÷ midpoint\nrange penetration = (pay − minimum) ÷ (maximum − minimum)\nrange spread = (maximum − minimum) ÷ minimum',
  sources: [
    {
      title: 'HR Source, Compa-Ratio & Position in Range',
      url: 'https://www.hrsource.org/MAIMIS/HRS/Articles/2024/10/29/Compa-Ratio__Position-in-Range.aspx',
    },
  ],
  caution: EMPLOYMENT,
  inputs: {
    pay: pay('Current pay'),
    low: pay('Range minimum'),
    high: pay('Range maximum'),
    mid: f.optional(pay('Range midpoint', 'Leave blank to use the halfway point.')),
    goal: f.optional(f.percent({ label: 'Target compa ratio', min: 1, max: 300, advanced: true })),
  },
  outputs: {
    ratio: pct('Compa ratio', 2),
    penetration: pct('Range penetration', 2),
    position: f.text({ label: 'Position in range' }),
    decimal: num('Compa ratio as a decimal', 3),
    midpoint: money('Midpoint'),
    gap: money('Difference from midpoint'),
    toMid: f.optional(pct('Raise needed to reach midpoint', 2)),
    spread: pct('Range spread'),
    goalPay: f.optional(money('Pay at target compa ratio')),
    goalChange: f.optional(money('Change needed to reach target')),
  },
  compute: ({ pay, low, high, mid, goal }) => {
    check(high > low, 'The range maximum must be above the minimum.', 'high');
    const midpoint = mid ?? (low + high) / 2;
    check(midpoint >= low && midpoint <= high, 'The midpoint must lie inside the range.', 'mid');
    const pen = (pay - low) / (high - low);
    const goalPay = goal === null ? null : (midpoint * goal) / 100;
    return {
      ratio: (pay / midpoint) * 100,
      penetration: pen * 100,
      position:
        pay < low
          ? 'Below range'
          : pay > high
            ? 'Above range'
            : QUARTERS[Math.min(3, Math.floor(pen * 4))],
      decimal: pay / midpoint,
      midpoint,
      gap: pay - midpoint,
      toMid: pay < midpoint ? (midpoint / pay - 1) * 100 : null,
      spread: ((high - low) / low) * 100,
      goalPay,
      goalChange: goalPay === null ? null : goalPay - pay,
    };
  },
  examples: [
    {
      title: '$75,000 in a $64,000–$96,000 range',
      inputs: { pay: 75000, low: 64000, high: 96000 },
      outputs: {
        ratio: 93.75,
        penetration: 34.375,
        position: 'Second quartile',
        midpoint: 80000,
        spread: 50,
        toMid: 6.666667,
      },
    },
    {
      title: 'Hourly pay with a set midpoint',
      inputs: { pay: 27, low: 20, high: 30, mid: 24, goal: 120 },
      outputs: {
        ratio: 112.5,
        penetration: 70,
        position: 'Third quartile',
        goalPay: 28.8,
        goalChange: 1.8,
        toMid: null,
      },
    },
    {
      title: 'Below the range',
      inputs: { pay: 48000, low: 50000, high: 70000 },
      outputs: { ratio: 80, penetration: -10, position: 'Below range' },
    },
  ],
  refusals: [{ inputs: { pay: 50, low: 60, high: 40 }, message: 'above the minimum' }],
});
