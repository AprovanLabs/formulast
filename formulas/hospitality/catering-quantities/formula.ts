import { check, defineFormula, f } from 'formulast';
import { up } from '../_shared/common';

const KG = 0.45359237;
const LITERS = 0.236588;
const MAIN = { boneless: 1 / 3, boneIn: 1 / 2, boney: 1, pasta: 0.25 };
const STARCH = { potatoes: 5, grain: 1.5, beans: 2 };
const MEAL = { style: 'meal' };

const w = (label: string, help?: string) =>
  f.optional(
    f.number({
      label,
      help,
      unit: 'lb',
      decimals: 1,
      follows: { units: { metric: { unit: 'kg' } } },
    }),
  );
const n = (label: string) => f.optional(f.integer({ label }));

export default defineFormula({
  title: 'Catering quantities',
  summary: 'Estimates how much of the main dish, sides, and appetizers to buy for a crowd.',
  about:
    'Portions follow university extension guidance for feeding a group. Per adult, that is a third of a pound of boneless meat, half a pound bone-in, or a pound of ribs or whole poultry, all as purchased. A pasta entrée takes a quarter pound (4 oz) of dry pasta and replaces the starch side. Otherwise sides are 5 oz of potatoes, 1.5 oz of dry grain, or 2 oz of beans, plus 4 oz of vegetables and a cup of salad. Appetizers run about 3 pieces per person per hour before a meal and 6 when they replace it. Children count as half an adult. Add a margin for buffets, big appetites, or leftovers.',
  tags: [
    'food for a crowd',
    'how much food per person',
    'party food',
    'appetizers per person',
    'meat per person',
    'catering',
    'event planning',
  ],
  equation:
    'servings = (adults + children ÷ 2) × (1 + margin)\nquantity = servings × portion\nappetizers = servings × pieces per hour × hours',
  sources: [
    {
      title: 'Iowa State University Extension, Tackling the Holiday Meat Puzzle',
      url: 'https://blogs.extension.iastate.edu/answerline/2025/12/09/tackling-the-holiday-meat-puzzle/',
    },
    {
      title: 'University of Virginia Student Affairs, Catering Guidelines',
      url: 'https://studentaffairs.virginia.edu/alcohol/event-guidelines',
    },
    {
      title: 'University of Wyoming Extension, A Twirl with Pasta',
      url: 'https://uwyoextension.org/uwnutrition/newsletters/a-twirl-with-pasta/',
    },
  ],
  headline: 'lead',
  inputs: {
    adults: f.integer({ label: 'Adults', min: 0, max: 100000 }),
    kids: f.integer({ label: 'Children', min: 0, max: 100000, default: 0 }),
    style: f.choice({
      label: 'Menu',
      options: { meal: 'Full meal', bites: 'Appetizers only' },
      default: 'meal',
    }),
    main: f.choice({
      label: 'Main dish',
      options: {
        boneless: 'Boneless meat or fish',
        boneIn: 'Bone-in roast or chops',
        boney: 'Ribs or whole poultry',
        pasta: 'Pasta entrée (dry weight)',
      },
      default: 'boneless',
      when: MEAL,
    }),
    mains: f.integer({ label: 'Number of main dishes', min: 1, max: 10, default: 1, when: MEAL }),
    starch: f.choice({
      label: 'Starch',
      options: { potatoes: 'Potatoes', grain: 'Rice or other grain (dry)', beans: 'Beans' },
      default: 'potatoes',
      when: { style: 'meal', main: ['boneless', 'boneIn', 'boney'] },
    }),
    appetizerHours: f.number({
      label: 'Time appetizers are served',
      unit: 'h',
      min: 0,
      max: 12,
      step: 0.5,
      default: 1,
      follows: { style: { bites: { default: 2 } } },
    }),
    margin: f.percent({ label: 'Extra margin', min: 0, max: 100, default: 10 }),
    units: f.choice({ label: 'Units', options: { us: 'US', metric: 'Metric' }, default: 'us' }),
  },
  outputs: {
    mainTotal: w('Main dish'),
    pasta: w('Dry pasta', 'Weight before cooking.'),
    appetizers: n('Appetizer pieces'),
    perMain: w('Each main dish'),
    starchTotal: w('Starch'),
    vegetables: w('Vegetables'),
    salad: f.optional(
      f.number({
        label: 'Salad',
        unit: 'cups',
        decimals: 0,
        follows: { units: { metric: { unit: 'L', decimals: 1 } } },
      }),
    ),
    rolls: n('Rolls'),
    desserts: n('Dessert pieces'),
    servings: f.number({ label: 'Adult servings planned', decimals: 1 }),
    lead: f.text({ label: 'Leading figure' }),
  },
  compute: (i) => {
    check(i.adults + i.kids > 0, 'Enter at least one guest.', 'adults');
    const meal = i.style === 'meal';
    check(
      meal || i.appetizerHours > 0,
      'Enter how long appetizers will be served.',
      'appetizerHours',
    );
    const s = (i.adults + i.kids / 2) * (1 + i.margin / 100);
    const metric = i.units === 'metric';
    const lb = (x: number) => (meal ? x * s * (metric ? KG : 1) : null);
    const mainTotal = lb(MAIN[i.main]);
    const pasta = meal && i.main === 'pasta';
    return {
      mainTotal: pasta ? null : mainTotal,
      pasta: pasta ? mainTotal : null,
      lead: pasta ? 'pasta' : meal ? 'mainTotal' : 'appetizers',
      appetizers: i.appetizerHours > 0 ? up(s * i.appetizerHours * (meal ? 3 : 6)) : null,
      perMain: mainTotal !== null && i.mains > 1 ? mainTotal / i.mains : null,
      starchTotal: pasta ? null : lb(STARCH[i.starch] / 16),
      vegetables: lb(0.25),
      salad: meal ? s * (metric ? LITERS : 1) : null,
      rolls: meal ? up(s * 1.5) : null,
      desserts: meal ? up(s * 1.5) : null,
      servings: s,
    };
  },
  examples: [
    {
      title: 'Dinner for 40 adults and 10 children',
      inputs: { adults: 40, kids: 10 },
      outputs: {
        servings: 49.5,
        mainTotal: 16.5,
        appetizers: 149,
        starchTotal: 15.46875,
        vegetables: 12.375,
        salad: 49.5,
        rolls: 75,
      },
    },
    {
      title: 'Two bone-in mains in kilograms',
      inputs: {
        adults: 100,
        main: 'boneIn',
        mains: 2,
        starch: 'grain',
        appetizerHours: 0,
        margin: 0,
        units: 'metric',
      },
      outputs: {
        mainTotal: 22.679619,
        perMain: 11.339809,
        starchTotal: 4.252428,
        salad: 23.6588,
        appetizers: null,
      },
    },
    {
      title: 'Pasta dinner for 20',
      inputs: { adults: 20, main: 'pasta', margin: 0 },
      // One pound of dry pasta serves four as a main course.
      outputs: { pasta: 5, mainTotal: null, starchTotal: null, vegetables: 5 },
    },
    {
      title: 'Cocktail party',
      inputs: { adults: 50, style: 'bites', margin: 0 },
      outputs: { appetizers: 600, mainTotal: null },
    },
  ],
  refusals: [{ inputs: { adults: 0 }, message: 'at least one guest' }],
});
