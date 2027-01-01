import { check, defineFormula, f, sum } from 'formulast';
import { amount, money, name, named, num, pct } from '../_shared/common';

export default defineFormula({
  title: 'Absence rate',
  summary:
    'Measures the share of working days lost to absence and scores each person’s pattern with the Bradford factor.',
  about:
    'The absence rate is days lost divided by days available. The Bradford factor multiplies the square of the number of separate absences by the total days lost, usually over a rolling 52 weeks, so frequent short absences score far higher than one long one. Ten single days score 1,000 while one ten-day absence scores 10. There is no official trigger point; employers choose their own. Include everyone on the team, even those with no absences, or the rate will be overstated. Leave out planned vacation and holidays.',
  tags: [
    'absenteeism',
    'bradford factor',
    'sickness absence',
    'lost time rate',
    'attendance',
    'how to calculate absence rate',
  ],
  equation:
    'absence rate = days lost ÷ (employees × working days)\nBradford factor = spells² × days lost',
  sources: [
    {
      title: 'University and College Union, Sickness absence: the Bradford Factor',
      url: 'https://www.ucu.org.uk/media/5329/Sickness-absence-the-Bradford-Factor---UCU-factsheet/pdf/ucufactsheet_sicknessabsence_theBradfordFactor_jul12.pdf',
    },
    { title: 'CIPD, Absence measurement and management', url: 'https://www.cipd.org/uk/knowledge/factsheets/absence-factsheet/' },
  ],
  caution:
    'Disability-related, pregnancy-related, and other protected leave may need to be excluded. Check local law and policy before acting on a score.',
  inputs: {
    staff: f.table({
      label: 'Staff',
      min: 1,
      max: 200,
      columns: {
        person: name('Person'),
        spells: f.integer({ label: 'Separate absences', min: 0, max: 366, default: 0 }),
        days: f.number({ label: 'Days lost', unit: 'days', min: 0, max: 366, default: 0 }),
      },
    }),
    others: f.integer({
      label: 'Other staff with no absences',
      help: 'People not listed above.',
      min: 0,
      max: 1e6,
      default: 0,
    }),
    available: f.number({ label: 'Working days per person', unit: 'days', min: 1, max: 366, default: 230 }),
    trigger: f.optional(f.number({ label: 'Bradford review trigger', min: 1, max: 1e8 })),
    dailyCost: f.optional(amount('Cost per day lost', { max: 1e6, advanced: true })),
  },
  outputs: {
    rate: pct('Absence rate', 2),
    lost: num('Total days lost', 1, 'days'),
    perPerson: num('Days lost per person', 2, 'days'),
    highest: num('Highest Bradford factor', 0),
    spellLength: f.optional(num('Average length of an absence', 1, 'days')),
    flagged: f.optional(f.integer({ label: 'People at or above the trigger' })),
    cost: f.optional(money('Cost of absence')),
    scores: f.table({
      label: 'Bradford scores',
      columns: {
        person: f.text({ label: 'Person' }),
        score: num('Bradford factor', 0),
        rate: pct('Absence rate'),
        status: f.optional(f.text({ label: 'Status' })),
      },
    }),
  },
  compute: ({ staff, others, available, trigger, dailyCost }) => {
    const scores = staff.map((s, i) => {
      const person = named(s.person, i, 'Person');
      check(s.days <= available, `${person} lost more days than were available.`, 'staff');
      check(
        (s.spells === 0) === (s.days === 0),
        `${person}: enter both the number of absences and the days lost, or neither.`,
        'staff',
      );
      const score = s.spells ** 2 * s.days;
      return {
        person,
        score,
        rate: (s.days / available) * 100,
        status: trigger === null ? null : score >= trigger ? 'Review' : 'Below trigger',
      };
    });
    scores.sort((a, b) => b.score - a.score);
    const people = staff.length + others;
    const lost = sum(staff.map((s) => s.days));
    const spells = sum(staff.map((s) => s.spells));
    return {
      rate: (lost / (people * available)) * 100,
      lost,
      perPerson: lost / people,
      highest: scores[0].score,
      spellLength: spells ? lost / spells : null,
      flagged: trigger === null ? null : scores.filter((s) => s.score >= trigger).length,
      cost: dailyCost === null ? null : lost * dailyCost,
      scores,
    };
  },
  examples: [
    {
      title: 'Same ten days, four patterns',
      inputs: {
        staff: [
          { person: 'Alex', spells: 1, days: 10 },
          { person: 'Bo', spells: 2, days: 10 },
          { person: 'Cleo', spells: 5, days: 10 },
          { person: 'Dev', spells: 10, days: 10 },
        ],
        others: 6,
        available: 200,
        trigger: 200,
      },
      outputs: {
        rate: 2,
        lost: 40,
        perPerson: 4,
        highest: 1000,
        flagged: 2,
        scores: [{ score: 1000 }, { score: 250 }, { score: 40 }, { score: 10 }],
      },
    },
    {
      title: 'One month for a small team',
      inputs: {
        staff: [
          { person: 'Eli', spells: 2, days: 3 },
          { person: 'Fay', spells: 1, days: 1.5 },
          { person: 'Gus' },
        ],
        available: 20,
        dailyCost: 200,
      },
      outputs: { rate: 7.5, highest: 12, spellLength: 1.5, cost: 900 },
    },
  ],
  refusals: [{ inputs: { staff: [{ person: 'Eli', spells: 2 }] }, message: 'or neither' }],
});
