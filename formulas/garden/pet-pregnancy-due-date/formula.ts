import { addDays, check, daysBetween, defineFormula, f, WEEKDAYS, weekday } from 'formulast';

type Term = { due: number; early: number; late: number; shift?: number; note: string };

const DOG: Record<string, Term> = {
  breeding: {
    due: 63,
    early: 58,
    late: 72,
    note: 'Counted from the first breeding, birth can fall anywhere in a two-week span.',
  },
  ovulation: { due: 63, early: 62, late: 64, note: 'Counted from ovulation.' },
  lh: {
    due: 65,
    early: 64,
    late: 66,
    shift: 2,
    note: 'Counted from the LH surge, about two days before ovulation.',
  },
  diestrus: {
    due: 57,
    early: 56,
    late: 58,
    shift: -6,
    note: 'Counted from the first day of diestrus.',
  },
};
const OTHER: Record<string, Term> = {
  cat: {
    due: 65,
    early: 61,
    late: 70,
    note: 'About 95% of cats give birth 61 to 70 days after mating.',
  },
  rabbit: {
    due: 31,
    early: 30,
    late: 32,
    note: 'Most rabbits give birth around day 31. Call a vet if she has not given birth by day 32.',
  },
};

export default defineFormula({
  title: 'Pet pregnancy due date',
  summary: 'Estimates the due date and likely birth window for a pregnant dog, cat, or rabbit.',
  about:
    'Dogs carry for about 63 days from ovulation, but mating can happen days before or after it, so a date counted from the first breeding is uncertain. If a veterinarian timed ovulation, choose that starting point for a much narrower window. Cats average 65 days from mating and rabbits about 31. The timeline marks when a vet can usually confirm pregnancy and, for dogs and cats, count the litter on an X-ray, or when to give a rabbit her nest box. Those checks follow the estimated due date, so they move with the starting point you choose.',
  tags: [
    'dog pregnancy',
    'cat pregnancy',
    'rabbit gestation',
    'whelping date',
    'kindling date',
    'queening',
    'gestation period',
    'when is my dog due',
    'how long are cats pregnant',
  ],
  equation:
    'dog: 63 days from first breeding (58–72), 63 from ovulation (62–64), 65 from LH surge (64–66), 57 from first day of diestrus (56–58)\ncat: 65 days from mating (61–70)\nrabbit: 31 days from mating (30–32)\ndue date = start date + days',
  sources: [
    {
      title: 'Merck Veterinary Manual, Whelping and Queening in Bitches and Queens',
      url: 'https://www.merckvetmanual.com/management-and-nutrition/management-of-reproduction-dogs-and-cats/whelping-and-queening-in-bitches-and-queens',
    },
    {
      title: 'Merck Veterinary Manual, Approximate Gestation Periods',
      url: 'https://www.merckvetmanual.com/multimedia/table/approximate-gestation-periods',
    },
    {
      title: 'Merck Veterinary Manual, Pregnancy Determination in Bitches and Queens',
      url: 'https://www.merckvetmanual.com/management-and-nutrition/management-of-reproduction-dogs-and-cats/pregnancy-determination-in-bitches-and-queens',
    },
    {
      title: 'American Kennel Club, How Long Are Dogs Pregnant?',
      url: 'https://www.akc.org/expert-advice/dog-breeding/dog-reproductive-cycle/',
    },
    {
      title:
        'Ström Holst (2022), Feline breeding and pregnancy management, J Feline Med Surg 24:221–231',
      url: 'https://doi.org/10.1177/1098612X221079708',
    },
    {
      title: 'Harcourt-Brown, Textbook of Rabbit Medicine, The rabbit consultation',
      url: 'https://doi.org/10.1016/B978-075064002-2.50006-0',
    },
    {
      title: 'Merck Veterinary Manual, Management of Rabbits',
      url: 'https://www.merckvetmanual.com/exotic-and-laboratory-animals/rabbits/management-of-rabbits',
    },
  ],
  caution:
    'These dates are estimates. Have a veterinarian confirm the pregnancy, and call one promptly if birth seems overdue or labor is difficult.',
  inputs: {
    animal: f.choice({
      label: 'Animal',
      options: { dog: 'Dog', cat: 'Cat', rabbit: 'Rabbit' },
      default: 'dog',
    }),
    basis: f.choice({
      label: 'Count from',
      default: 'breeding',
      when: { animal: 'dog' },
      options: {
        breeding: 'First breeding',
        ovulation: 'Ovulation (timed by a vet)',
        lh: 'LH surge or first progesterone rise',
        diestrus: 'First day of diestrus',
      },
    }),
    start: f.date({ label: 'Start date', help: 'The day of the event you are counting from.' }),
    today: f.optional(
      f.date({ label: 'Today’s date', help: 'Shows how far along the pregnancy is.' }),
    ),
  },
  outputs: {
    due: f.date({ label: 'Estimated due date' }),
    dueDay: f.text({ label: 'Day of the week' }),
    earliest: f.date({ label: 'Earliest likely birth' }),
    latest: f.date({ label: 'Latest likely birth' }),
    length: f.integer({ label: 'Days from start to due date', unit: 'days' }),
    elapsed: f.optional(f.integer({ label: 'Days since start date', unit: 'days' })),
    remaining: f.optional(
      f.integer({
        label: 'Days until due date',
        unit: 'days',
        help: 'Negative once the due date has passed.',
      }),
    ),
    note: f.text({ label: 'About this estimate' }),
    timeline: f.table({
      label: 'Timeline',
      columns: {
        day: f.integer({ label: 'Day' }),
        on: f.date({ label: 'Date' }),
        event: f.text({ label: 'Milestone' }),
      },
    }),
  },
  compute: ({ animal, basis, start, today }) => {
    check(start < '9999', 'Enter a date before the year 9999.', 'start');
    const t = animal === 'dog' ? DOG[basis] : OTHER[animal];
    const shift = t.shift ?? 0;
    const marks: [number, string][] =
      animal === 'rabbit'
        ? [
            [12, 'Vet can usually feel the litter'],
            [28, 'Put in the nest box'],
          ]
        : [
            [25 + shift, 'Ultrasound check from about now'],
            [55 + shift, 'X-ray to count the litter after this'],
          ];
    marks.push([t.early, 'Likely birth window opens'], [t.due, 'Estimated due date']);
    marks.push([t.late, 'Likely birth window closes']);
    marks.sort((a, b) => a[0] - b[0]);
    const elapsed = today === null ? null : daysBetween(start, today);
    check(elapsed === null || elapsed >= 0, 'Today’s date is before the start date.', 'today');
    const due = addDays(start, t.due);
    return {
      due,
      dueDay: WEEKDAYS[weekday(due)],
      earliest: addDays(start, t.early),
      latest: addDays(start, t.late),
      length: t.due,
      elapsed,
      remaining: elapsed === null ? null : t.due - elapsed,
      note: t.note,
      timeline: marks.map(([day, event]) => ({ day, on: addDays(start, day), event })),
    };
  },
  examples: [
    {
      title: 'Dog, from first breeding',
      inputs: { start: '2027-03-01', today: '2027-04-01' },
      outputs: {
        due: '2027-05-03',
        dueDay: 'Monday',
        earliest: '2027-04-28',
        latest: '2027-05-12',
        elapsed: 31,
        remaining: 32,
      },
    },
    {
      title: 'Dog, from LH surge',
      inputs: { basis: 'lh', start: '2027-06-01' },
      outputs: {
        due: '2027-08-05',
        earliest: '2027-08-04',
        latest: '2027-08-06',
        timeline: [
          { on: '2027-06-28' },
          { on: '2027-07-28' },
          { on: '2027-08-04' },
          { on: '2027-08-05' },
          { on: '2027-08-06' },
        ],
      },
    },
    {
      title: 'Cat, across the new year',
      inputs: { animal: 'cat', start: '2027-12-20' },
      outputs: {
        due: '2028-02-23',
        dueDay: 'Wednesday',
        earliest: '2028-02-19',
        latest: '2028-02-28',
      },
    },
    {
      title: 'Rabbit, over a leap day',
      inputs: { animal: 'rabbit', start: '2028-02-10' },
      outputs: {
        due: '2028-03-12',
        dueDay: 'Sunday',
        earliest: '2028-03-11',
        latest: '2028-03-13',
        timeline: [
          { on: '2028-02-22' },
          { on: '2028-03-09' },
          { on: '2028-03-11' },
          { on: '2028-03-12' },
          { on: '2028-03-13' },
        ],
      },
    },
  ],
  refusals: [{ inputs: { start: '2027-03-01', today: '2027-02-01' }, message: 'before' }],
});
