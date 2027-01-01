import { dayNumber, defineFormula, f, fromDayNumber } from 'formulast';
import { nthWeekday, ymd } from '../_shared/calendar';
import { dayName, dow } from '../_shared/clock';

type Place = 'us' | 'eng' | 'sct' | 'nir' | 'de' | 'fr';
type H = { name: string; day: number; seen: number };

const div = Math.floor;
/** Anonymous Gregorian algorithm (Meeus/Jones/Butcher). */
function easter(y: number) {
  const a = y % 19;
  const b = div(y / 100);
  const c = y % 100;
  const h = (19 * a + b - div(b / 4) - div((b - div((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * div(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * div((a + 11 * h + 22 * l) / 451) + 114;
  return dayNumber(ymd(y, div(n / 31), (n % 31) + 1));
}

const UK_EXTRA: Record<number, [number, number, string][]> = {
  2011: [[4, 29, 'Royal wedding']],
  2012: [[6, 5, 'Diamond Jubilee']],
  2022: [
    [6, 3, 'Platinum Jubilee'],
    [9, 19, 'State funeral of Queen Elizabeth II'],
  ],
  2023: [[5, 8, 'Coronation of King Charles III']],
};

function holidays(p: Place, y: number): H[] {
  const list: H[] = [];
  const on = (m: number, d: number) => dayNumber(ymd(y, m, d));
  const nth = (m: number, wd: number, n: number) => nthWeekday(y, m, wd, n)!;
  const add = (name: string, day: number) => list.push({ name, day, seen: day });
  const e = easter(y);

  if (p === 'us') {
    add('New Year’s Day', on(1, 1));
    add('Birthday of Martin Luther King, Jr.', nth(1, 0, 3));
    add('Washington’s Birthday', nth(2, 0, 3));
    add('Memorial Day', nth(5, 0, -1));
    if (y >= 2021) add('Juneteenth', on(6, 19));
    add('Independence Day', on(7, 4));
    add('Labor Day', nth(9, 0, 1));
    add('Columbus Day', nth(10, 0, 2));
    add('Veterans Day', on(11, 11));
    add('Thanksgiving Day', nth(11, 3, 4));
    add('Christmas Day', on(12, 25));
    add(`New Year’s Day ${y + 1}`, dayNumber(ymd(y + 1, 1, 1)));
    for (const h of list) h.seen = h.day + (dow(h.day) === 5 ? -1 : dow(h.day) === 6 ? 1 : 0);
    return list.filter((h) => h.seen >= on(1, 1) && h.seen <= on(12, 31));
  }

  if (p === 'de') {
    add('New Year’s Day', on(1, 1));
    add('Good Friday', e - 2);
    add('Easter Monday', e + 1);
    add('Labour Day', on(5, 1));
    add('Ascension Day', e + 39);
    add('Whit Monday', e + 50);
    add('German Unity Day', on(10, 3));
    if (y === 2017) add('Reformation Day (500th anniversary)', on(10, 31));
    add('Christmas Day', on(12, 25));
    add('Second Day of Christmas', on(12, 26));
  } else if (p === 'fr') {
    add('New Year’s Day', on(1, 1));
    add('Easter Monday', e + 1);
    add('Labour Day', on(5, 1));
    add('Victory in Europe Day', on(5, 8));
    add('Ascension Day', e + 39);
    add('Whit Monday', e + 50);
    add('Bastille Day', on(7, 14));
    add('Assumption Day', on(8, 15));
    add('All Saints’ Day', on(11, 1));
    add('Armistice Day', on(11, 11));
    add('Christmas Day', on(12, 25));
  } else {
    add('New Year’s Day', on(1, 1));
    if (p === 'sct') add('2nd January', on(1, 2));
    if (p === 'nir') add('St Patrick’s Day', on(3, 17));
    add('Good Friday', e - 2);
    if (p !== 'sct') add('Easter Monday', e + 1);
    add('Early May bank holiday', y === 2020 ? on(5, 8) : nth(5, 0, 1));
    add('Spring bank holiday', y === 2012 ? on(6, 4) : y === 2022 ? on(6, 2) : nth(5, 0, -1));
    if (p === 'sct' && y === 2026) add('World Cup bank holiday', on(6, 15));
    if (p === 'nir') add('Battle of the Boyne', on(7, 12));
    add('Summer bank holiday', nth(8, 0, p === 'sct' ? 1 : -1));
    if (p === 'sct') add('St Andrew’s Day', on(11, 30));
    add('Christmas Day', on(12, 25));
    add('Boxing Day', on(12, 26));
    for (const [m, d, name] of UK_EXTRA[y] ?? []) add(name, on(m, d));
    // A weekend holiday moves to the next weekday that is free.
    const taken = new Set(list.map((h) => h.day));
    for (const h of list) {
      if (dow(h.day) < 5) continue;
      let d = h.day + 1;
      while (dow(d) >= 5 || taken.has(d)) d++;
      taken.add(d);
      h.seen = d;
    }
  }
  return list.sort((a, b) => a.seen - b.seen);
}

export default defineFormula({
  title: 'Public holidays',
  summary: 'Lists the nationwide public holidays for a year and the days they are observed.',
  about:
    'Dates come from each country’s standing rules. In the US a Saturday holiday is observed on Friday and a Sunday one on Monday, so a Saturday New Year’s Day appears on December 31 of the year before. In the UK a weekend holiday moves to the next free weekday. Germany and France give no substitute day. Known one-off holidays and moved dates since 2010 are included. Regional holidays, such as those of individual German states or Alsace-Moselle, and Inauguration Day in Washington, DC are left out, and governments can change future dates.',
  tags: [
    'public holidays',
    'federal holidays',
    'bank holidays',
    'holiday calendar',
    'jours fériés',
    'feiertage',
    'observed holidays',
    'when is thanksgiving',
    'days off',
    'holidays',
  ],
  sources: [
    {
      title: 'US Office of Personnel Management, Federal holidays',
      url: 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/',
    },
    { title: 'GOV.UK, UK bank holidays', url: 'https://www.gov.uk/bank-holidays' },
    {
      title: 'Code du travail, article L3133-1',
      url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2405',
    },
    {
      title: 'German Federal Ministry of the Interior, Nationale Feiertage',
      url: 'https://www.bmi.bund.de/DE/themen/verfassung/staatliche-symbole/nationale-feiertage/nationale-feiertage-node.html',
    },
  ],
  inputs: {
    year: f.integer({ label: 'Year', min: 2010, max: 2100 }),
    place: f.choice<Place>({
      label: 'Country',
      default: 'us',
      options: {
        us: 'United States (federal)',
        eng: 'England and Wales',
        sct: 'Scotland',
        nir: 'Northern Ireland',
        de: 'Germany',
        fr: 'France',
      },
    }),
  },
  outputs: {
    weekdays: f.integer({ label: 'Holidays on weekdays', unit: 'days' }),
    count: f.integer({ label: 'Holidays listed' }),
    holidays: f.table({
      label: 'Holidays',
      columns: {
        observed: f.date({ label: 'Observed' }),
        weekday: f.text({ label: 'Day' }),
        name: f.text({ label: 'Holiday' }),
        actual: f.optional(f.date({ label: 'Actual date' })),
      },
    }),
  },
  compute: ({ year, place }) => {
    const list = holidays(place, year);
    return {
      weekdays: new Set(list.filter((h) => dow(h.seen) < 5).map((h) => h.seen)).size,
      count: list.length,
      holidays: list.map((h) => ({
        observed: fromDayNumber(h.seen),
        weekday: dayName(h.seen),
        name: h.name,
        actual: h.seen === h.day ? null : fromDayNumber(h.day),
      })),
    };
  },
  examples: [
    {
      title: 'US federal holidays in 2027',
      inputs: { year: 2027 },
      outputs: {
        count: 12,
        holidays: [
          { observed: '2027-01-01' },
          { observed: '2027-01-18' },
          { observed: '2027-02-15' },
          { observed: '2027-05-31' },
          { observed: '2027-06-18' },
          { observed: '2027-07-05' },
          { observed: '2027-09-06' },
          { observed: '2027-10-11' },
          { observed: '2027-11-11' },
          { observed: '2027-11-25' },
          { observed: '2027-12-24' },
          { observed: '2027-12-31' },
        ],
      },
    },
    {
      title: 'England and Wales in 2027',
      inputs: { year: 2027, place: 'eng' },
      outputs: {
        count: 8,
        holidays: [
          { observed: '2027-01-01' },
          { observed: '2027-03-26' },
          { observed: '2027-03-29' },
          { observed: '2027-05-03' },
          { observed: '2027-05-31' },
          { observed: '2027-08-30' },
          { observed: '2027-12-27' },
          { observed: '2027-12-28' },
        ],
      },
    },
    {
      title: 'Scotland in 2022, with one-off holidays',
      inputs: { year: 2022, place: 'sct' },
      outputs: {
        holidays: [
          { observed: '2022-01-03' },
          { observed: '2022-01-04' },
          { observed: '2022-04-15' },
          { observed: '2022-05-02' },
          { observed: '2022-06-02' },
          { observed: '2022-06-03' },
          { observed: '2022-08-01' },
          { observed: '2022-09-19' },
          { observed: '2022-11-30' },
          { observed: '2022-12-26' },
          { observed: '2022-12-27' },
        ],
      },
    },
    {
      title: 'Northern Ireland in 2028',
      inputs: { year: 2028, place: 'nir' },
      outputs: {
        count: 10,
        holidays: [
          { observed: '2028-01-03' },
          { observed: '2028-03-17' },
          { observed: '2028-04-14' },
          { observed: '2028-04-17' },
          { observed: '2028-05-01' },
          { observed: '2028-05-29' },
          { observed: '2028-07-12' },
          { observed: '2028-08-28' },
          { observed: '2028-12-25' },
          { observed: '2028-12-26' },
        ],
      },
    },
    {
      title: 'Germany in 2027',
      inputs: { year: 2027, place: 'de' },
      outputs: {
        count: 9,
        weekdays: 5,
        holidays: [
          { observed: '2027-01-01' },
          { observed: '2027-03-26' },
          { observed: '2027-03-29' },
          { observed: '2027-05-01' },
          { observed: '2027-05-06' },
          { observed: '2027-05-17' },
          { observed: '2027-10-03' },
          { observed: '2027-12-25' },
          { observed: '2027-12-26' },
        ],
      },
    },
    {
      title: 'France in 2027',
      inputs: { year: 2027, place: 'fr' },
      outputs: {
        count: 11,
        weekdays: 7,
        holidays: [
          { observed: '2027-01-01' },
          { observed: '2027-03-29' },
          { observed: '2027-05-01' },
          { observed: '2027-05-06' },
          { observed: '2027-05-08' },
          { observed: '2027-05-17' },
          { observed: '2027-07-14' },
          { observed: '2027-08-15' },
          { observed: '2027-11-01' },
          { observed: '2027-11-11' },
          { observed: '2027-12-25' },
        ],
      },
    },
    {
      title: 'US in 2022, New Year observed earlier',
      inputs: { year: 2022 },
      outputs: {
        count: 10,
        holidays: [
          { observed: '2022-01-17' },
          { observed: '2022-02-21' },
          { observed: '2022-05-30' },
          { observed: '2022-06-20' },
          { observed: '2022-07-04' },
          { observed: '2022-09-05' },
          { observed: '2022-10-10' },
          { observed: '2022-11-11' },
          { observed: '2022-11-24' },
          { observed: '2022-12-26' },
        ],
      },
    },
  ],
});
