import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

// RFC 5545 section 3.8.5.3 examples (UNTIL moved to New York local time), then cases
// computed with python-dateutil. [start, rule, count, dates, open-ended]
const CASES: [string, string, number, string, boolean][] = [
  [
    '19970902',
    'FREQ=DAILY;COUNT=10',
    10,
    '1997-09-02 1997-09-03 1997-09-04 1997-09-05 1997-09-06 1997-09-07 1997-09-08 1997-09-09 1997-09-10 1997-09-11',
    false,
  ],
  ['19970902', 'FREQ=DAILY;UNTIL=19971223T190000', 113, '1997-09-02..1997-12-23', false],
  ['19970902', 'FREQ=DAILY;INTERVAL=2', 4, '1997-09-02 1997-09-04 1997-09-06 1997-09-08', true],
  [
    '19970902',
    'FREQ=DAILY;INTERVAL=10;COUNT=5',
    5,
    '1997-09-02 1997-09-12 1997-09-22 1997-10-02 1997-10-12',
    false,
  ],
  [
    '19980101',
    'FREQ=YEARLY;UNTIL=20000131T090000;BYMONTH=1;BYDAY=SU,MO,TU,WE,TH,FR,SA',
    93,
    '1998-01-01..2000-01-31',
    false,
  ],
  ['19980101', 'FREQ=DAILY;UNTIL=20000131T090000;BYMONTH=1', 93, '1998-01-01..2000-01-31', false],
  [
    '19970902',
    'FREQ=WEEKLY;COUNT=10',
    10,
    '1997-09-02 1997-09-09 1997-09-16 1997-09-23 1997-09-30 1997-10-07 1997-10-14 1997-10-21 1997-10-28 1997-11-04',
    false,
  ],
  [
    '19970902',
    'FREQ=WEEKLY;UNTIL=19971223T190000',
    17,
    '1997-09-02 1997-09-09 1997-09-16 1997-09-23 1997-09-30 1997-10-07 1997-10-14 1997-10-21 1997-10-28 1997-11-04 1997-11-11 1997-11-18 1997-11-25 1997-12-02 1997-12-09 1997-12-16 1997-12-23',
    false,
  ],
  [
    '19970902',
    'FREQ=WEEKLY;INTERVAL=2;WKST=SU',
    13,
    '1997-09-02 1997-09-16 1997-09-30 1997-10-14 1997-10-28 1997-11-11 1997-11-25 1997-12-09 1997-12-23 1998-01-06 1998-01-20 1998-02-03 1998-02-17',
    true,
  ],
  [
    '19970902',
    'FREQ=WEEKLY;UNTIL=19971006T200000;WKST=SU;BYDAY=TU,TH',
    10,
    '1997-09-02 1997-09-04 1997-09-09 1997-09-11 1997-09-16 1997-09-18 1997-09-23 1997-09-25 1997-09-30 1997-10-02',
    false,
  ],
  [
    '19970902',
    'FREQ=WEEKLY;COUNT=10;WKST=SU;BYDAY=TU,TH',
    10,
    '1997-09-02 1997-09-04 1997-09-09 1997-09-11 1997-09-16 1997-09-18 1997-09-23 1997-09-25 1997-09-30 1997-10-02',
    false,
  ],
  [
    '19970901',
    'FREQ=WEEKLY;INTERVAL=2;UNTIL=19971223T190000;WKST=SU;BYDAY=MO,WE,FR',
    25,
    '1997-09-01..1997-12-22',
    false,
  ],
  [
    '19970902',
    'FREQ=WEEKLY;INTERVAL=2;COUNT=8;WKST=SU;BYDAY=TU,TH',
    8,
    '1997-09-02 1997-09-04 1997-09-16 1997-09-18 1997-09-30 1997-10-02 1997-10-14 1997-10-16',
    false,
  ],
  [
    '19970905',
    'FREQ=MONTHLY;COUNT=10;BYDAY=1FR',
    10,
    '1997-09-05 1997-10-03 1997-11-07 1997-12-05 1998-01-02 1998-02-06 1998-03-06 1998-04-03 1998-05-01 1998-06-05',
    false,
  ],
  [
    '19970905',
    'FREQ=MONTHLY;UNTIL=19971223T190000;BYDAY=1FR',
    4,
    '1997-09-05 1997-10-03 1997-11-07 1997-12-05',
    false,
  ],
  [
    '19970907',
    'FREQ=MONTHLY;INTERVAL=2;COUNT=10;BYDAY=1SU,-1SU',
    10,
    '1997-09-07 1997-09-28 1997-11-02 1997-11-30 1998-01-04 1998-01-25 1998-03-01 1998-03-29 1998-05-03 1998-05-31',
    false,
  ],
  [
    '19970922',
    'FREQ=MONTHLY;COUNT=6;BYDAY=-2MO',
    6,
    '1997-09-22 1997-10-20 1997-11-17 1997-12-22 1998-01-19 1998-02-16',
    false,
  ],
  [
    '19970928',
    'FREQ=MONTHLY;BYMONTHDAY=-3',
    6,
    '1997-09-28 1997-10-29 1997-11-28 1997-12-29 1998-01-29 1998-02-26',
    true,
  ],
  [
    '19970902',
    'FREQ=MONTHLY;COUNT=10;BYMONTHDAY=2,15',
    10,
    '1997-09-02 1997-09-15 1997-10-02 1997-10-15 1997-11-02 1997-11-15 1997-12-02 1997-12-15 1998-01-02 1998-01-15',
    false,
  ],
  [
    '19970930',
    'FREQ=MONTHLY;COUNT=10;BYMONTHDAY=1,-1',
    10,
    '1997-09-30 1997-10-01 1997-10-31 1997-11-01 1997-11-30 1997-12-01 1997-12-31 1998-01-01 1998-01-31 1998-02-01',
    false,
  ],
  [
    '19970910',
    'FREQ=MONTHLY;INTERVAL=18;COUNT=10;BYMONTHDAY=10,11,12,13,14,15',
    10,
    '1997-09-10 1997-09-11 1997-09-12 1997-09-13 1997-09-14 1997-09-15 1999-03-10 1999-03-11 1999-03-12 1999-03-13',
    false,
  ],
  [
    '19970902',
    'FREQ=MONTHLY;INTERVAL=2;BYDAY=TU',
    18,
    '1997-09-02 1997-09-09 1997-09-16 1997-09-23 1997-09-30 1997-11-04 1997-11-11 1997-11-18 1997-11-25 1998-01-06 1998-01-13 1998-01-20 1998-01-27 1998-03-03 1998-03-10 1998-03-17 1998-03-24 1998-03-31',
    true,
  ],
  [
    '19970610',
    'FREQ=YEARLY;COUNT=10;BYMONTH=6,7',
    10,
    '1997-06-10 1997-07-10 1998-06-10 1998-07-10 1999-06-10 1999-07-10 2000-06-10 2000-07-10 2001-06-10 2001-07-10',
    false,
  ],
  [
    '19970310',
    'FREQ=YEARLY;INTERVAL=2;COUNT=10;BYMONTH=1,2,3',
    10,
    '1997-03-10 1999-01-10 1999-02-10 1999-03-10 2001-01-10 2001-02-10 2001-03-10 2003-01-10 2003-02-10 2003-03-10',
    false,
  ],
  [
    '19970101',
    'FREQ=YEARLY;INTERVAL=3;COUNT=10;BYYEARDAY=1,100,200',
    10,
    '1997-01-01 1997-04-10 1997-07-19 2000-01-01 2000-04-09 2000-07-18 2003-01-01 2003-04-10 2003-07-19 2006-01-01',
    false,
  ],
  ['19970519', 'FREQ=YEARLY;BYDAY=20MO', 3, '1997-05-19 1998-05-18 1999-05-17', true],
  [
    '19970313',
    'FREQ=YEARLY;BYMONTH=3;BYDAY=TH',
    11,
    '1997-03-13 1997-03-20 1997-03-27 1998-03-05 1998-03-12 1998-03-19 1998-03-26 1999-03-04 1999-03-11 1999-03-18 1999-03-25',
    true,
  ],
  ['19970605', 'FREQ=YEARLY;BYDAY=TH;BYMONTH=6,7,8', 39, '1997-06-05..1999-08-26', true],
  [
    '19970902',
    'FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13',
    5,
    '1998-02-13 1998-03-13 1998-11-13 1999-08-13 2000-10-13',
    true,
  ],
  [
    '19970913',
    'FREQ=MONTHLY;BYDAY=SA;BYMONTHDAY=7,8,9,10,11,12,13',
    10,
    '1997-09-13 1997-10-11 1997-11-08 1997-12-13 1998-01-10 1998-02-07 1998-03-07 1998-04-11 1998-05-09 1998-06-13',
    true,
  ],
  [
    '19961105',
    'FREQ=YEARLY;INTERVAL=4;BYMONTH=11;BYDAY=TU;BYMONTHDAY=2,3,4,5,6,7,8',
    3,
    '1996-11-05 2000-11-07 2004-11-02',
    true,
  ],
  [
    '19970904',
    'FREQ=MONTHLY;COUNT=3;BYDAY=TU,WE,TH;BYSETPOS=3',
    3,
    '1997-09-04 1997-10-07 1997-11-06',
    false,
  ],
  [
    '19970929',
    'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-2',
    7,
    '1997-09-29 1997-10-30 1997-11-27 1997-12-30 1998-01-29 1998-02-26 1998-03-30',
    true,
  ],
  [
    '19970805',
    'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO',
    4,
    '1997-08-05 1997-08-10 1997-08-19 1997-08-24',
    false,
  ],
  [
    '19970805',
    'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU',
    4,
    '1997-08-05 1997-08-17 1997-08-19 1997-08-31',
    false,
  ],
  [
    '20070115',
    'FREQ=MONTHLY;BYMONTHDAY=15,30;COUNT=5',
    5,
    '2007-01-15 2007-01-30 2007-02-15 2007-03-15 2007-03-30',
    false,
  ],
  [
    '2024-01-31',
    'FREQ=MONTHLY;COUNT=6',
    6,
    '2024-01-31 2024-03-31 2024-05-31 2024-07-31 2024-08-31 2024-10-31',
    false,
  ],
  ['2024-02-29', 'FREQ=YEARLY;COUNT=4', 4, '2024-02-29 2028-02-29 2032-02-29 2036-02-29', false],
  [
    '2025-01-01',
    'FREQ=YEARLY;BYYEARDAY=-1,-100,60;COUNT=7',
    7,
    '2025-03-01 2025-09-23 2025-12-31 2026-03-01 2026-09-23 2026-12-31 2027-03-01',
    false,
  ],
  [
    '2025-03-01',
    'FREQ=YEARLY;BYDAY=-1FR,10MO;COUNT=6',
    6,
    '2025-03-10 2025-12-26 2026-03-09 2026-12-25 2027-03-08 2027-12-31',
    false,
  ],
  [
    '2025-01-06',
    'FREQ=WEEKLY;INTERVAL=3;WKST=TH;BYDAY=MO,FR,SU;COUNT=9',
    9,
    '2025-01-06 2025-01-24 2025-01-26 2025-01-27 2025-02-14 2025-02-16 2025-02-17 2025-03-07 2025-03-09',
    false,
  ],
  [
    '2025-01-01',
    'FREQ=DAILY;INTERVAL=3;BYMONTH=2,3;BYDAY=MO,WE;COUNT=8',
    8,
    '2025-02-03 2025-02-12 2025-02-24 2025-03-05 2025-03-17 2025-03-26 2026-02-04 2026-02-16',
    false,
  ],
  [
    '2025-01-01',
    'FREQ=YEARLY;BYMONTH=3,9;BYDAY=MO,TU;BYSETPOS=2,-1;COUNT=8',
    8,
    '2025-03-04 2025-09-30 2026-03-03 2026-09-29 2027-03-02 2027-09-28 2028-03-07 2028-09-26',
    false,
  ],
  [
    '2025-01-01',
    'FREQ=MONTHLY;BYMONTHDAY=-1,-2,1;BYDAY=SA,SU;COUNT=8',
    8,
    '2025-02-01 2025-03-01 2025-03-30 2025-05-31 2025-06-01 2025-06-29 2025-08-30 2025-08-31',
    false,
  ],
  [
    '2025-01-06',
    'FREQ=WEEKLY;BYDAY=MO,WE,FR;BYSETPOS=2;COUNT=5',
    5,
    '2025-01-08 2025-01-15 2025-01-22 2025-01-29 2025-02-05',
    false,
  ],
  [
    '2025-01-01',
    'FREQ=DAILY;BYMONTHDAY=-1,15;COUNT=6',
    6,
    '2025-01-15 2025-01-31 2025-02-15 2025-02-28 2025-03-15 2025-03-31',
    false,
  ],
  [
    '2025-01-01',
    'FREQ=YEARLY;BYYEARDAY=100,101,102,103,104,105,106;BYDAY=TU;COUNT=4',
    4,
    '2025-04-15 2026-04-14 2027-04-13 2028-04-11',
    false,
  ],
];

it.each(CASES)('%s %s', (start, rule, n, dates, more) => {
  const got: string[] = run(formula, { start, rule, limit: more ? n : 500 }).occurrences.map(
    (o: any) => o.date,
  );
  expect(got).toHaveLength(n);
  expect(dates.includes('..') ? `${got[0]}..${got[n - 1]}` : got.join(' ')).toBe(dates);
});

const go = (rule: string, start: string | null = '2027-01-04', more = {}) =>
  run(formula, { rule, start, ...more });

it('applies exclusions after COUNT', () => {
  const r = go(
    'DTSTART:20270104\nRRULE:FREQ=DAILY;COUNT=4\nEXDATE;VALUE=DATE:20270105,20270106',
    null,
  );
  expect(r.list).toBe('2027-01-04\n2027-01-07');
  expect(
    go('FREQ=DAILY;COUNT=2', '2027-01-04T09:00', { exclude: '2027-01-05 10:00' }).notes,
  ).toContain('matches no');
});

it('treats UNTIL as inclusive', () => {
  expect(go('FREQ=DAILY;UNTIL=20270106').total).toBe(3);
  expect(go('FREQ=DAILY;UNTIL=20270106T090000', '2027-01-04T09:00').total).toBe(3);
  expect(go('FREQ=DAILY;UNTIL=20270106T085959', '2027-01-04T09:00').total).toBe(2);
});

it('converts a UTC UNTIL for zoned starts', () => {
  const z = 'DTSTART;TZID=America/New_York:20270104T090000\nRRULE:FREQ=DAILY;UNTIL=';
  expect(go(`${z}20270106T140000Z`, null).total).toBe(3);
  expect(go(`${z}20270106T135959Z`, null).total).toBe(2);
  expect(
    go(
      'DTSTART;TZID=America/New_York:19970902T090000\nRRULE:FREQ=MONTHLY;UNTIL=19971224T000000Z;BYDAY=1FR',
      null,
    ).total,
  ).toBe(4);
  expect(
    refusal(formula, {
      rule: 'DTSTART;TZID=America/New_York:19970902T090000\nRRULE:FREQ=DAILY;UNTIL=19970910T140000Z',
    }),
  ).toContain('local time');
});

it('unfolds lines and skips ahead with "from"', () => {
  expect(go('RRULE:FREQ=WEEKLY;\r\n COUNT=3', '2027-01-04').total).toBe(3);
  expect(go('FREQ=DAILY;COUNT=10', '2027-01-01', { from: '2027-01-09' }).list).toBe(
    '2027-01-09\n2027-01-10',
  );
  for (const rule of [
    'FREQ=DAILY;INTERVAL=3',
    'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU',
    'FREQ=MONTHLY;INTERVAL=2',
    'FREQ=YEARLY;INTERVAL=2',
  ]) {
    const all = go(rule, '2027-01-04', { limit: 500 })
      .list.split('\n')
      .filter((d: string) => d >= '2029-05-05');
    expect(go(rule, '2027-01-04', { from: '2029-05-05', limit: 3 }).list).toBe(
      all.slice(0, 3).join('\n'),
    );
  }
});

it('reports unmatched starts and impossible rules', () => {
  expect(go('FREQ=WEEKLY;BYDAY=FR;COUNT=1').notes).toContain('does not match');
  expect(go('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30').total).toBe(0);
  expect(go('FREQ=WEEKLY;BYDAY=MO;BYSETPOS=2').total).toBe(0);
});

it('describes rules', () => {
  expect(go('FREQ=MONTHLY;BYDAY=-1FR').description).toBe('Every month on the last Friday');
  expect(go('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5').description).toBe(
    'Every 2 weeks on Monday and Wednesday, 5 times',
  );
});

it('refuses unsupported or invalid rules', () => {
  for (const rule of [
    '',
    'COUNT=3',
    'FREQ=MINUTELY',
    'FREQ=DAILY;BYHOUR=9',
    'FREQ=YEARLY;BYWEEKNO=20',
    'FREQ=DAILY;COUNT=2;UNTIL=20270101',
    'FREQ=DAILY;FREQ=WEEKLY',
    'FREQ=DAILY;INTERVAL=0',
    'FREQ=WEEKLY;BYDAY=2MO',
    'FREQ=MONTHLY;BYYEARDAY=3',
    'FREQ=MONTHLY;BYSETPOS=1',
    'FREQ=MONTHLY;BYMONTHDAY=32',
    'FREQ=DAILY;constructor=1',
    'RDATE:20270101',
    'FREQ=DAILY;UNTIL=20270110T000000Z',
    'garbage',
  ])
    expect(refusal(formula, { rule, start: '2027-01-04T09:00' }), rule).toBeTruthy();
  expect(refusal(formula, { rule: 'FREQ=DAILY;COUNT=5', start: '9999-12-30' })).toContain('9999');
  expect(go('FREQ=DAILY;UNTIL=99991231', '9999-12-30').total).toBe(2);
});

it('says when a time zone is not known', () => {
  const z = 'DTSTART;TZID=Eastern Standard Time:20270101T090000\nRRULE:FREQ=DAILY;';
  const why = refusal(formula, { rule: `${z}UNTIL=20270110T140000Z` });
  expect(why).toContain(`"Eastern Standard Time" isn't known here`);
  expect(why).not.toContain('2025');
  expect(refusal(formula, { rule: `${z}COUNT=3\nEXDATE:20270102T140000Z` })).toContain(
    "isn't known here",
  );
  expect(
    refusal(formula, {
      rule: 'DTSTART;TZID=America/New_York:19970101T090000\nRRULE:FREQ=DAILY;COUNT=3\nEXDATE:19970102T140000Z',
    }),
  ).toContain('2025 to 2035');
});
