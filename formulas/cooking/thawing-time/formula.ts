import { addDays, defineFormula, f, formatNumber, round, WEEKDAYS, weekday } from 'formulast';
import { duration, KG_PER_LB, unitsField, us } from '../_shared/cooking-expansion';

const days = (d: number) => formatNumber(round(d, 1));
const minutes = (h: number) => Math.max(1, Math.round(h * 60));

/**
 * Hours in cold water. Up to 6 lb the range joins the USDA figures for small packages:
 * up to 1 hour for about 1 lb and 2 to 3 hours for 3 to 4 lb.
 */
function coldWaterRange(lb: number) {
  const rate = lb / 2;
  const fast = lb <= 1 ? rate : lb < 3 ? 0.5 + 0.75 * (lb - 1) : Math.max(2, rate);
  const slow = lb <= 1 ? 1 : lb < 3 ? lb : Math.max(3, rate);
  return [fast, slow];
}

export default defineFormula({
  title: 'Thawing time',
  summary: 'Estimates how long frozen meat or poultry takes to thaw and the day to start.',
  about:
    'US food safety guidance allows about 24 hours in the refrigerator for every 4 to 5 pounds (1.8 to 2.3 kg), and a full day even for a small package. The start date uses the slower end of that range, rounded up to whole days. In cold water, guidance allows up to an hour for about 1 lb, 2 to 3 hours for 3 to 4 lb, and 30 minutes per pound for whole turkeys. Below 6 lb (2.7 kg) the range is filled in between those figures, and water changes follow its slower end. For this method the food must sit in a leak-proof bag, the water must be changed every half hour, and cooking must follow right away. A colder refrigerator or a thick, compact cut takes longer. Weigh each separate package on its own.',
  tags: [
    'thawing',
    'defrost',
    'turkey thawing',
    'frozen meat',
    'food safety',
    'refrigerator thawing',
    'cold water thawing',
    'how long to thaw a turkey',
    'when to start thawing',
  ],
  equation:
    'refrigerator days = max(1, pounds ÷ 5) to max(1, pounds ÷ 4)\nstart date = cooking date − slower estimate rounded up to whole days\ncold water hours, faster = pounds ÷ 2, rising from 0.5 at 1 lb to 2 at 3 lb, then at least 2\ncold water hours, slower = 1 up to 1 lb, pounds from 1 to 3 lb, then max(3, pounds ÷ 2)',
  sources: [
    {
      title: 'USDA FSIS, The Big Thaw: Safe Defrosting Methods',
      url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/big-thaw-safe-defrosting-methods',
    },
    {
      title: 'USDA FSIS, Turkey Basics: Safe Thawing',
      url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/poultry/turkey-basics-safe-thawing',
    },
  ],
  caution:
    'Estimates only. Keep the refrigerator at 4 °C (40 °F) or below and never thaw on the counter or in hot water. Check that the thickest part is fully thawed.',
  inputs: {
    units: unitsField('kg', 'lb'),
    weight: f.number({
      label: 'Weight of one piece or package',
      unit: 'kg',
      min: 0.1,
      max: 20,
      follows: us('lb', { min: 0.25, max: 40 }),
    }),
    food: f.choice({
      label: 'Food',
      default: 'poultry',
      options: {
        poultry: 'Poultry, ground meat, stew meat, seafood',
        redMeat: 'Whole cuts of beef, pork, or lamb',
      },
    }),
    cookOn: f.optional(
      f.date({ label: 'Cooking date', help: 'Add a date to see when to move it to the fridge.' }),
    ),
  },
  outputs: {
    fridgeTime: f.text({ label: 'Time in the refrigerator' }),
    startOn: f.optional(f.date({ label: 'Move to the refrigerator on' })),
    startDay: f.optional(f.text({ label: 'Day to start' })),
    minDays: f.number({ label: 'Faster estimate', unit: 'days', decimals: 1 }),
    maxDays: f.number({ label: 'Slower estimate', unit: 'days', decimals: 1 }),
    keeps: f.text({ label: 'Keeps after fridge thawing' }),
    coldWater: f.text({ label: 'Or thaw in cold water for' }),
    coldWaterMinHours: f.number({ label: 'Faster cold water estimate', unit: 'h', decimals: 2 }),
    coldWaterHours: f.number({ label: 'Slower cold water estimate', unit: 'h', decimals: 2 }),
    waterChanges: f.integer({
      label: 'Water changes in cold water',
      help: 'Changes of water every 30 minutes during the thaw.',
    }),
  },
  compute: ({ units, weight, food, cookOn }) => {
    const lb = units === 'us' ? weight : weight / KG_PER_LB;
    const minDays = Math.max(1, lb / 5);
    const maxDays = Math.max(1, lb / 4);
    const [a, b] = [days(minDays), days(maxDays)];
    const [coldWaterMinHours, coldWaterHours] = coldWaterRange(lb);
    const [fast, slow] = [minutes(coldWaterMinHours), minutes(coldWaterHours)];
    const startOn = cookOn ? addDays(cookOn, -Math.ceil(maxDays - 1e-9)) : null;
    return {
      fridgeTime: a === b ? `${a} ${a === '1' ? 'day' : 'days'}` : `${a}–${b} days`,
      startOn,
      startDay: startOn ? WEEKDAYS[weekday(startOn)] : null,
      minDays,
      maxDays,
      keeps: food === 'redMeat' ? '3 to 5 days' : '1 to 2 days',
      coldWater:
        fast === slow ? duration(slow * 60) : `${duration(fast * 60)} to ${duration(slow * 60)}`,
      coldWaterMinHours,
      coldWaterHours,
      waterChanges: Math.max(0, Math.ceil(coldWaterHours * 2 - 1e-9) - 1),
    };
  },
  examples: [
    {
      title: 'Holiday turkey, 16 lb',
      inputs: { units: 'us', weight: 16, cookOn: '2027-11-25' },
      outputs: {
        fridgeTime: '3.2–4 days',
        startOn: '2027-11-21',
        startDay: 'Sunday',
        minDays: 3.2,
        maxDays: 4,
        coldWater: '8 h',
        coldWaterHours: 8,
        waterChanges: 15,
      },
    },
    {
      title: 'Chicken in kilograms',
      inputs: { weight: 2.26796185, cookOn: '2027-03-01' },
      outputs: {
        minDays: 1,
        maxDays: 1.25,
        startOn: '2027-02-27',
        coldWater: '2 h 30 min to 3 h',
        waterChanges: 5,
        keeps: '1 to 2 days',
      },
    },
    {
      title: 'Small pack of steaks',
      inputs: { units: 'us', weight: 1, food: 'redMeat' },
      outputs: {
        fridgeTime: '1 day',
        startOn: null,
        coldWater: '30 min to 1 h',
        waterChanges: 1,
        keeps: '3 to 5 days',
      },
    },
    {
      title: '3 lb roast',
      inputs: { units: 'us', weight: 3, food: 'redMeat' },
      outputs: {
        coldWater: '2 h to 3 h',
        coldWaterMinHours: 2,
        coldWaterHours: 3,
        waterChanges: 5,
      },
    },
    {
      title: '2 lb of ground beef',
      inputs: { units: 'us', weight: 2 },
      outputs: { coldWaterMinHours: 1.25, coldWaterHours: 2, coldWater: '1 h 15 min to 2 h' },
    },
    {
      title: 'Large turkey, 24 lb',
      inputs: { units: 'us', weight: 24, cookOn: '2027-12-25' },
      outputs: { minDays: 4.8, maxDays: 6, startOn: '2027-12-19', coldWaterHours: 12 },
    },
  ],
});
