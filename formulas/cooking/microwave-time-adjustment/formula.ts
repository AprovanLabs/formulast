import { check, defineFormula, f } from 'formulast';
import { duration } from '../_shared/cooking-expansion';

export default defineFormula({
  title: 'Microwave time adjustment',
  summary: 'Rescales a microwave cooking time for an oven with a different wattage.',
  about:
    'Package directions are written for one oven power, often 1,000 or 1,100 W. A weaker oven delivers the same energy more slowly, so the time stretches in proportion: a 700 W oven needs about 43% longer than a 1,000 W one. Use the cooking or output wattage, usually printed inside the door or in the manual, which is lower than the input power drawn from the outlet. The estimate assumes the same amount of food and the same power level. Treat it as a starting point and check the food early.',
  tags: [
    'microwave',
    'wattage',
    'microwave conversion',
    'cooking time',
    'reheating',
    'power level',
    'how long to microwave',
  ],
  equation: 'new time = original time × original watts ÷ your watts',
  sources: [
    {
      title: 'USDA FSIS, Cooking with Microwave Ovens',
      url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/cooking-microwave-ovens',
    },
    {
      title: 'Haier, Microwave Wattage to Cooking Time: Formula & Chart',
      url: 'https://www.haierindia.com/blog/microwave/microwave-wattage-cooking-time-conversion/',
    },
  ],
  caution:
    'An estimate. Stir or turn the food, let it stand at least 3 minutes, and check with a thermometer that reheated food reaches 74 °C (165 °F).',
  inputs: {
    minutes: f.number({ label: 'Minutes in the directions', unit: 'min', min: 0, max: 180 }),
    seconds: f.number({ label: 'Plus seconds', unit: 's', min: 0, max: 3600, default: 0 }),
    fromWatts: f.number({
      label: 'Wattage in the directions',
      unit: 'W',
      min: 300,
      max: 3000,
      step: 50,
      default: 1000,
    }),
    toWatts: f.number({
      label: 'Your microwave’s wattage',
      unit: 'W',
      min: 300,
      max: 3000,
      step: 50,
    }),
  },
  outputs: {
    time: f.text({ label: 'Adjusted time' }),
    totalSeconds: f.number({ label: 'Adjusted time in seconds', unit: 's', decimals: 0 }),
    change: f.text({ label: 'Difference' }),
    factor: f.number({ label: 'Time multiplier', unit: '×', decimals: 2 }),
    chart: f.table({
      label: 'At other wattages',
      columns: {
        watts: f.integer({ label: 'Wattage', unit: 'W' }),
        at: f.text({ label: 'Time' }),
      },
    }),
  },
  compute: ({ minutes, seconds, fromWatts, toWatts }) => {
    const t = minutes * 60 + seconds;
    check(t > 0, 'Enter the cooking time from the directions.', 'minutes');
    const factor = fromWatts / toWatts;
    const totalSeconds = t * factor;
    const diff = Math.round(totalSeconds - t);
    return {
      time: duration(totalSeconds),
      totalSeconds,
      change:
        diff === 0 ? 'No change' : `${duration(Math.abs(diff))} ${diff > 0 ? 'longer' : 'shorter'}`,
      factor,
      chart: [600, 700, 800, 900, 1000, 1100, 1200].map((w) => ({
        watts: w,
        at: duration((t * fromWatts) / w),
      })),
    };
  },
  examples: [
    {
      title: '1,000 W directions in a 700 W oven',
      inputs: { minutes: 4, toWatts: 700 },
      outputs: { time: '5 min 43 s', totalSeconds: 342.857, change: '1 min 43 s longer' },
      tolerance: 0.001,
    },
    {
      title: 'Moving to a stronger oven',
      inputs: { minutes: 4, fromWatts: 1000, toWatts: 1200 },
      outputs: { time: '3 min 20 s', change: '40 s shorter' },
    },
    {
      title: 'Minutes and seconds',
      inputs: { minutes: 3, seconds: 30, fromWatts: 1000, toWatts: 800 },
      outputs: { totalSeconds: 262.5, factor: 1.25 },
    },
    {
      title: 'Same wattage',
      inputs: { minutes: 0, seconds: 45, fromWatts: 900, toWatts: 900 },
      outputs: { time: '45 s', change: 'No change' },
    },
  ],
  refusals: [{ inputs: { minutes: 0, toWatts: 800 }, message: 'cooking time' }],
});
