import { addDays, check, defineFormula, f, WEEKDAYS, weekday } from 'formulast';
import { num } from '../_shared/common';

const FIXED = 'DDOODDDOODDOOO';
const PATTERNS = {
  twoTwoThree: { seq: FIXED, crews: 2, hours: 12 },
  panama: { seq: FIXED + FIXED.replace(/D/g, 'N'), crews: 4, hours: 12 },
  dupont: { seq: 'NNNNOOODDDONNNOOODDDDOOOOOOO', crews: 4, hours: 12 },
  fourOn: { seq: 'DDDDOOOO', crews: 2, hours: 12 },
  fourOnRotating: { seq: 'DDDDOOOONNNNOOOO', crews: 4, hours: 12 },
  continental: { seq: 'DDAANNNOODDAAANNOODDDAANNOOO', crews: 4, hours: 8 },
};
const SHIFT: Record<string, string> = { D: 'Day', A: 'Afternoon', N: 'Night', O: 'Off' };

/** Longest run of days matching `test` in a repeating cycle. */
function longest(seq: string, test: (c: string) => boolean) {
  let best = 0;
  let run = 0;
  for (let i = 0; i < seq.length * 2; i++) {
    run = test(seq[i % seq.length]) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return Math.min(best, seq.length);
}

export default defineFormula({
  title: 'Shift rotation',
  summary: 'Lays out a calendar of working and off days for a rotating shift pattern.',
  about:
    'Pick a pattern and the date crew A starts its cycle. Crews are spaced evenly through the cycle so that together they cover every shift. The 2-2-3 pattern, also called Pitman, alternates two- and three-day blocks over 14 days; Panama adds a swap between days and nights. DuPont runs 28 days with a full week off. The continental pattern covers three 8-hour shifts. All of these average 42 hours a week. For a custom pattern, write one letter per day. Employers vary the order of blocks, so match the start date to your own roster.',
  tags: [
    '2-2-3 schedule',
    'dupont schedule',
    'panama schedule',
    'pitman schedule',
    '4 on 4 off',
    'shift work',
    'rota',
    'staffing',
    'when do i work',
  ],
  equation: 'average weekly hours = shifts per cycle × hours per shift × 7 ÷ days per cycle',
  caution:
    'Check rest periods, weekly hour limits, and overtime rules that apply where the shifts are worked.',
  inputs: {
    pattern: f.choice({
      label: 'Pattern',
      options: {
        twoTwoThree: '2-2-3 fixed (Pitman)',
        panama: '2-2-3 rotating (Panama)',
        dupont: 'DuPont',
        fourOn: '4 on, 4 off fixed',
        fourOnRotating: '4 on, 4 off rotating',
        continental: 'Continental, 8-hour shifts',
        custom: 'Custom',
      },
      default: 'twoTwoThree',
    }),
    custom: f.text({
      label: 'Custom pattern',
      help: 'One letter per day: D day, A afternoon, N night, O off.',
      maxLength: 200,
      default: 'DDDDOOO',
      when: { pattern: 'custom' },
    }),
    customHours: f.number({
      label: 'Hours per shift',
      unit: 'h',
      min: 1,
      max: 24,
      default: 10,
      when: { pattern: 'custom' },
    }),
    start: f.date({ label: 'First day of the cycle' }),
    crew: f.integer({
      label: 'Crew',
      help: '1 for crew A, 2 for crew B, and so on.',
      min: 1,
      max: 4,
      default: 1,
    }),
    length: f.integer({ label: 'Days to show', unit: 'days', min: 7, max: 182, default: 28 }),
  },
  outputs: {
    weekly: num('Average hours per week', 1, 'h'),
    cycle: f.integer({ label: 'Cycle length', unit: 'days' }),
    crews: f.optional(f.integer({ label: 'Crews in the pattern' })),
    shiftHours: num('Shift length', 1, 'h'),
    shifts: f.integer({ label: 'Shifts in the period shown' }),
    nights: f.optional(f.integer({ label: 'Night shifts shown' })),
    total: num('Hours in the period shown', 1, 'h'),
    longestOn: f.integer({ label: 'Most shifts in a row' }),
    longestOff: f.integer({ label: 'Longest break', unit: 'days' }),
    weekends: f.integer({ label: 'Full weekends off shown' }),
    calendar: f.table({
      label: 'Calendar',
      columns: {
        date: f.date({ label: 'Date' }),
        day: f.text({ label: 'Day' }),
        shift: f.text({ label: 'Shift' }),
      },
    }),
  },
  compute: ({ pattern, custom, customHours, start, crew, length }) => {
    let seq: string;
    let hours: number;
    let crews: number | null = null;
    let offset = 0;
    if (pattern === 'custom') {
      seq = custom.toUpperCase().replace(/[\s,.-]/g, '');
      check(/^[DANO]+$/.test(seq), 'Use only the letters D, A, N, and O.', 'custom');
      check(crew === 1, 'Custom patterns have a single crew. Set the crew to 1.', 'crew');
      hours = customHours;
    } else {
      ({ seq, crews, hours } = PATTERNS[pattern]);
      check(crew <= crews, `This pattern has ${crews} crews.`, 'crew');
      offset = ((crew - 1) * seq.length) / crews;
    }
    const on = (c: string) => c !== 'O';
    const days = Array.from({ length }, (_, i) => seq[(i + offset) % seq.length]);
    const calendar = days.map((c, i) => {
      const date = addDays(start, i);
      return { date, day: WEEKDAYS[weekday(date)], shift: SHIFT[c] };
    });
    let weekends = 0;
    for (let i = 0; i + 1 < length; i++)
      if (weekday(calendar[i].date) === 5 && !on(days[i]) && !on(days[i + 1])) weekends++;
    const shifts = days.filter(on).length;
    const perCycle = [...seq].filter(on).length;
    return {
      weekly: (perCycle * hours * 7) / seq.length,
      cycle: seq.length,
      crews,
      shiftHours: hours,
      shifts,
      nights: seq.includes('N') ? days.filter((c) => c === 'N').length : null,
      total: shifts * hours,
      longestOn: longest(seq, on),
      longestOff: longest(seq, (c) => !on(c)),
      weekends,
      calendar,
    };
  },
  examples: [
    {
      title: '2-2-3 starting on a Monday',
      inputs: { start: '2027-01-04' },
      // Week 1 ends D O O, week 2 ends O O O.
      outputs: {
        weekly: 42,
        cycle: 14,
        crews: 2,
        shifts: 14,
        longestOn: 3,
        longestOff: 3,
        weekends: 2,
      },
    },
    {
      title: 'DuPont, crew B',
      inputs: { pattern: 'dupont', start: '2027-01-04', crew: 2 },
      outputs: {
        weekly: 42,
        cycle: 28,
        crews: 4,
        shifts: 14,
        nights: 7,
        longestOn: 4,
        longestOff: 7,
      },
    },
    {
      title: 'Panama over eight weeks',
      inputs: { pattern: 'panama', start: '2027-03-01', length: 56 },
      outputs: { weekly: 42, shifts: 28, nights: 14, total: 336 },
    },
    {
      title: 'Continental rotation',
      inputs: { pattern: 'continental', start: '2027-01-04' },
      outputs: { weekly: 42, shifts: 21, nights: 7, longestOn: 7, longestOff: 3 },
    },
    {
      title: 'Custom four-day week',
      inputs: { pattern: 'custom', custom: 'DDDD OOO', start: '2027-01-04', length: 7 },
      outputs: {
        weekly: 40,
        crews: null,
        weekends: 1,
        calendar: [
          { date: '2027-01-04', day: 'Monday', shift: 'Day' },
          { shift: 'Day' },
          { shift: 'Day' },
          { shift: 'Day' },
          { shift: 'Off' },
          { shift: 'Off' },
          { date: '2027-01-10', day: 'Sunday', shift: 'Off' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { start: '2027-01-04', crew: 3 }, message: '2 crews' },
    { inputs: { pattern: 'custom', custom: 'DDX', start: '2027-01-04' }, message: 'letters' },
  ],
});
