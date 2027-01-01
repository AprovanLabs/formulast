import { addDays, check, daysBetween, defineFormula, f, parseDate } from 'formulast';

/** Average, earliest, and latest gestation and the heat cycle, in days. */
const SPECIES = {
  cattle: [283, 273, 296, 21],
  sheep: [147, 144, 152, 17],
  goat: [150, 145, 155, 21],
  pig: [114, 111, 117, 21],
  horse: [340, 315, 365, 21],
} as const;

export default defineFormula({
  title: 'Livestock gestation',
  summary: 'Finds the due date and likely birth window for cattle, sheep, goats, pigs, and horses.',
  about:
    'Counts forward from the breeding date by the usual length of pregnancy for the species, and shows the range in which most births fall. The next heat date is when to watch for an animal that did not conceive. Breed, litter size, season, and the individual all shift the timing, mares most of all, so enter your own figure when you know it for a breed or an animal. For a group exposed to a male over several weeks, run it once for the first day and once for the last.',
  caution:
    'An estimate for planning. Ask a veterinarian about a pregnancy that runs well past its window or a birth that seems difficult.',
  tags: [
    'gestation',
    'due date',
    'calving date',
    'lambing date',
    'kidding date',
    'farrowing date',
    'foaling date',
    'livestock',
    'when will my cow calve',
    'breeding',
  ],
  equation: 'due date = breeding date + gestation length',
  sources: [
    {
      title: 'NMSU Guide B-130: The Julian Date Calendar for Livestock Management',
      url: 'https://pubs.nmsu.edu/_b/B130/',
    },
    {
      title: 'NMSU: Reproduction in Sheep',
      url: 'https://aces-newmexicosheep.nmsu.edu/breeding/reproduction.html',
    },
    {
      title: 'Purdue Extension VA-27-W: Preparing for Calving Season',
      url: 'https://www.extension.purdue.edu/extmedia/VA/VA-27-W.pdf',
    },
    {
      title: 'Purdue Extension VA-26-W: Your Mare is Expecting',
      url: 'https://www.extension.purdue.edu/extmedia/VA/VA-26-W.pdf',
    },
    {
      title: 'Merck Veterinary Manual: Pregnancy in Goats',
      url: 'https://www.merckvetmanual.com/management-and-nutrition/management-of-reproduction-goats/pregnancy-in-goats',
    },
    {
      title: 'UNH Extension: 4-H Breeding Swine Project Reference Guide',
      url: 'https://extension.unh.edu/sites/default/files/migrated_unmanaged_files/Resource002336_Rep3431.pdf',
    },
  ],
  inputs: {
    species: f.choice({
      label: 'Animal',
      options: { cattle: 'Cattle', sheep: 'Sheep', goat: 'Goat', pig: 'Pig', horse: 'Horse' },
    }),
    bred: f.date({
      label: 'Breeding date',
      help: 'Use the last breeding date if there were several.',
    }),
    today: f.optional(
      f.date({ label: 'Today’s date', help: 'Optional. Shows how far along the pregnancy is.' }),
    ),
    custom: f.optional(
      f.integer({
        label: 'Your own gestation length',
        unit: 'days',
        min: 90,
        max: 400,
        advanced: true,
        help: 'Replaces the species average with a figure for your breed or animal.',
      }),
    ),
  },
  outputs: {
    due: f.date({ label: 'Expected due date' }),
    earliest: f.date({ label: 'Earliest likely birth' }),
    latest: f.date({ label: 'Latest likely birth' }),
    days: f.integer({ label: 'Gestation length', unit: 'days' }),
    nextHeat: f.date({ label: 'Next heat if not pregnant' }),
    elapsed: f.optional(f.integer({ label: 'Days since breeding', unit: 'days' })),
    remaining: f.optional(f.integer({ label: 'Days until due', unit: 'days' })),
  },
  compute: ({ species, bred, today, custom }) => {
    const year = parseDate(bred).year;
    check(
      year >= 1000 && year <= 9000,
      'Enter a breeding date between the years 1000 and 9000.',
      'bred',
    );
    const [avg, lo, hi, cycle] = SPECIES[species];
    const days = custom ?? avg;
    const elapsed = today === null ? null : daysBetween(bred, today);
    check(
      elapsed === null || elapsed >= 0,
      'Today’s date must be on or after the breeding date.',
      'today',
    );
    return {
      due: addDays(bred, days),
      earliest: addDays(bred, lo),
      latest: addDays(bred, hi),
      days,
      nextHeat: addDays(bred, cycle),
      elapsed,
      remaining: elapsed === null ? null : days - elapsed,
    };
  },
  examples: [
    {
      title: 'Cow bred in June',
      inputs: { species: 'cattle', bred: '2026-06-05' },
      outputs: {
        due: '2027-03-15',
        earliest: '2027-03-05',
        latest: '2027-03-28',
        nextHeat: '2026-06-26',
      },
    },
    {
      title: 'Mare bred in April',
      inputs: { species: 'horse', bred: '2026-04-16' },
      outputs: { due: '2027-03-22', days: 340 },
    },
    {
      title: 'Ewe bred in autumn',
      inputs: { species: 'sheep', bred: '2026-10-20', today: '2027-01-01' },
      outputs: {
        due: '2027-03-16',
        earliest: '2027-03-13',
        latest: '2027-03-21',
        days: 147,
        nextHeat: '2026-11-06',
        elapsed: 73,
        remaining: 74,
      },
    },
    {
      title: 'Doe across a leap day',
      inputs: { species: 'goat', bred: '2027-11-01' },
      outputs: {
        due: '2028-03-30',
        earliest: '2028-03-25',
        latest: '2028-04-04',
        days: 150,
        nextHeat: '2027-11-22',
      },
    },
    {
      title: 'Sow with a known herd average',
      inputs: { species: 'pig', bred: '2027-02-10', custom: 115 },
      outputs: {
        due: '2027-06-05',
        earliest: '2027-06-01',
        latest: '2027-06-07',
        days: 115,
        nextHeat: '2027-03-03',
      },
    },
  ],
  refusals: [
    {
      inputs: { species: 'cattle', bred: '2026-06-05', today: '2026-06-01' },
      message: 'on or after',
    },
  ],
});
