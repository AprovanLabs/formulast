import { defineFormula, f } from 'formulast';
import { amount, extra, money, rate } from '../_shared/money';

const hours = (o: string) =>
  f.number({ label: `${o}: hours worked per week`, unit: 'hours', min: 1, max: 120, default: 40 });
const off = (o: string) =>
  f.number({
    label: `${o}: paid days off per year`,
    unit: 'days',
    min: 0,
    max: 200,
    default: 20,
    advanced: true,
  });
const trips = (o: string) =>
  f.number({
    label: `${o}: office days per week`,
    unit: 'days',
    min: 0,
    max: 7,
    default: 5,
    advanced: true,
  });
const mins = (o: string) =>
  f.number({ label: `${o}: round-trip commute`, unit: 'min', min: 0, max: 600, default: 0 });
const cost = (o: string) => extra(`${o}: commute cost per office day`, { max: 1e5 });
const perks = (o: string, help?: string) => extra(`${o}: benefits per year`, { help });

export default defineFormula({
  title: 'Job offer comparison',
  summary:
    'Compares two job offers by yearly value after benefits, tax, commuting costs, and time spent.',
  about:
    'Salary alone hides much of what a job is worth. This takes tax off salary and bonus at one effective rate, adds the value of employer benefits such as a retirement match, and subtracts commuting costs, which come out of taxed pay. Value per hour counts working time and commuting time over the weeks actually worked. Growth prospects, stability, and enjoyment matter too and are not priced here.',
  tags: [
    'job offer comparison',
    'compare job offers',
    'total compensation',
    'salary comparison',
    'benefits',
    'commute',
    'compensation package',
    'career',
    'which job offer is worth more',
  ],
  equation:
    'weeks worked = 52 − days off ÷ 5\nvalue = (salary + bonus) × (1 − tax rate) + benefits − commute cost × office days\nvalue per hour = value ÷ (hours worked + commute hours)',
  inputs: {
    salaryA: amount('A: salary'),
    salaryB: amount('B: salary'),
    bonusA: extra('A: bonus per year'),
    bonusB: extra('B: bonus per year'),
    benefitsA: perks('A', 'Retirement match and the value of health cover and other perks.'),
    benefitsB: perks('B'),
    hoursA: hours('A'),
    hoursB: hours('B'),
    commuteA: mins('A'),
    commuteB: mins('B'),
    costA: cost('A'),
    costB: cost('B'),
    taxRate: rate('Effective tax rate on cash pay', { max: 80, step: 1, default: 25 }),
    daysOffA: off('A'),
    daysOffB: off('B'),
    officeA: trips('A'),
    officeB: trips('B'),
  },
  outputs: {
    best: f.text({ label: 'Higher yearly value' }),
    lead: money('Difference per year'),
    bestHourly: f.text({ label: 'Better value per hour' }),
    valueA: money('A: yearly value'),
    valueB: money('B: yearly value'),
    hourlyA: money('A: value per hour'),
    hourlyB: money('B: value per hour'),
    comparison: f.table({
      label: 'Side by side',
      columns: { item: f.text({ label: 'Item' }), a: money('Offer A'), b: money('Offer B') },
    }),
  },
  compute: (i) => {
    const keep = 1 - i.taxRate / 100;
    const weigh = (
      salary: number,
      bonus: number,
      benefits: number,
      h: number,
      m: number,
      c: number,
      d: number,
      o: number,
    ) => {
      const weeks = 52 - d / 5;
      const cash = salary + bonus;
      const commute = c * o * weeks;
      const time = h * weeks + (m / 60) * o * weeks;
      const value = cash * keep + benefits - commute;
      return {
        cash,
        tax: cash * (1 - keep),
        benefits,
        commute,
        value,
        total: cash + benefits,
        hourly: value / time,
      };
    };
    const a = weigh(
      i.salaryA,
      i.bonusA,
      i.benefitsA,
      i.hoursA,
      i.commuteA,
      i.costA,
      i.daysOffA,
      i.officeA,
    );
    const b = weigh(
      i.salaryB,
      i.bonusB,
      i.benefitsB,
      i.hoursB,
      i.commuteB,
      i.costB,
      i.daysOffB,
      i.officeB,
    );
    const pick = (x: number, y: number) =>
      Math.abs(x - y) < 0.005 ? 'Both equal' : x > y ? 'Offer A' : 'Offer B';
    const row = (item: string, k: keyof typeof a) => ({ item, a: a[k], b: b[k] });
    return {
      best: pick(a.value, b.value),
      lead: Math.abs(a.value - b.value),
      bestHourly: pick(a.hourly, b.hourly),
      valueA: a.value,
      valueB: b.value,
      hourlyA: a.hourly,
      hourlyB: b.hourly,
      comparison: [
        row('Total package before tax', 'total'),
        row('Salary and bonus', 'cash'),
        row('Tax', 'tax'),
        row('Benefits', 'benefits'),
        row('Commute cost', 'commute'),
        row('Yearly value', 'value'),
        row('Value per hour', 'hourly'),
      ],
    };
  },
  examples: [
    {
      title: 'Higher pay downtown or remote work',
      inputs: {
        salaryA: 110000,
        bonusA: 10000,
        benefitsA: 12400,
        hoursA: 45,
        commuteA: 90,
        costA: 20,
        salaryB: 105000,
        bonusB: 5000,
        benefitsB: 12250,
        daysOffB: 25,
      },
      outputs: {
        best: 'Offer A',
        lead: 2850,
        bestHourly: 'Offer B',
        valueA: 97600,
        valueB: 94750,
        hourlyA: 38.7302,
        hourlyB: 50.3989,
      },
      tolerance: 0.001,
    },
    {
      title: 'Salary only, before tax',
      inputs: { salaryA: 52000, salaryB: 62400, taxRate: 0, daysOffA: 0, daysOffB: 0 },
      outputs: { best: 'Offer B', lead: 10400, hourlyA: 25, hourlyB: 30 },
    },
    {
      title: 'Identical offers',
      inputs: { salaryA: 60000, salaryB: 60000 },
      outputs: { best: 'Both equal', lead: 0 },
    },
  ],
});
