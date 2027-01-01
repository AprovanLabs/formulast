import { check, defineFormula, f, sum } from 'formulast';
import { nameOf } from '../_shared/common';
import { SCALE } from '../_shared/grades';

const GRADES: Record<string, string> = {};
const POINTS: Record<string, number> = {};
for (const [g, p] of SCALE) {
  GRADES[g] = g;
  POINTS[g] = p;
}

export default defineFormula({
  title: 'What is my GPA?',
  summary:
    'Averages letter grades on the 4.0 scale, weighted by credits, and updates a cumulative GPA.',
  about:
    'Each letter grade becomes grade points, and courses with more credits count for more. This uses the widespread US scale where A and A+ are both 4.0, A− is 3.7, and B+ is 3.3. Add a bonus to a course for honors or advanced weighting. Enter your earlier GPA and credits to see the new cumulative figure. A failing grade earns no bonus. Schools vary, so check your own scale.',
  tags: [
    'gpa',
    'grade point average',
    'cumulative gpa',
    'weighted gpa',
    'college',
    'grades',
    'semester',
    'school',
  ],
  equation: 'GPA = Σ (grade points × credits) ÷ Σ credits',
  inputs: {
    courses: f.table({
      label: 'Courses',
      min: 1,
      max: 60,
      help: 'Bonus adds points for weighted courses, such as 1 for AP. Leave it at 0 otherwise.',
      columns: {
        name: f.text({ label: 'Course', maxLength: 60 }),
        grade: f.choice({ label: 'Grade', options: GRADES }),
        credits: f.number({ label: 'Credits', min: 0, max: 100 }),
        bonus: f.number({ label: 'Bonus', min: 0, max: 2 }),
      },
    }),
    priorGpa: f.optional(
      f.number({ label: 'Earlier GPA', min: 0, max: 6, help: 'Optional, for a cumulative GPA.' }),
    ),
    priorCredits: f.optional(f.number({ label: 'Earlier credits', min: 0, max: 1000 })),
  },
  outputs: {
    gpa: f.number({ label: 'GPA', decimals: 2, help: 'Cumulative when an earlier GPA is given.' }),
    termGpa: f.number({ label: 'GPA for these courses', decimals: 2 }),
    credits: f.number({ label: 'Credits counted' }),
    qualityPoints: f.number({ label: 'Quality points from these courses', decimals: 2 }),
    breakdown: f.table({
      label: 'By course',
      columns: {
        name: f.text({ label: 'Course' }),
        points: f.number({ label: 'Grade points', decimals: 2 }),
        quality: f.number({ label: 'Quality points', decimals: 2 }),
      },
    }),
  },
  compute: ({ courses, priorGpa, priorCredits }) => {
    const credits = sum(courses.map((c) => c.credits));
    check(credits > 0, 'Give at least one course some credits.', 'courses');
    check(
      (priorGpa === null) === (priorCredits === null),
      'Enter both the earlier GPA and the earlier credits, or neither.',
      priorGpa === null ? 'priorGpa' : 'priorCredits',
    );
    const breakdown = courses.map((c, i) => {
      const points = c.grade === 'F' ? 0 : POINTS[c.grade] + c.bonus;
      return { name: nameOf(c.name, i, 'Course'), points, quality: points * c.credits };
    });
    const qualityPoints = sum(breakdown.map((b) => b.quality));
    const termGpa = qualityPoints / credits;
    const before = priorCredits ?? 0;
    return {
      gpa: (qualityPoints + (priorGpa ?? 0) * before) / (credits + before),
      termGpa,
      credits: credits + before,
      qualityPoints,
      breakdown,
    };
  },
  examples: [
    {
      title: 'One semester',
      inputs: {
        courses: [
          { name: 'Calculus', grade: 'B+', credits: 4, bonus: 0 },
          { name: 'History', grade: 'A', credits: 3, bonus: 0 },
          { name: 'Chemistry', grade: 'B', credits: 4, bonus: 0 },
          { name: 'Writing', grade: 'A-', credits: 3, bonus: 0 },
        ],
      },
      // 13.2 + 12 + 12 + 11.1 = 48.3 over 14
      outputs: { gpa: 3.45, credits: 14, qualityPoints: 48.3 },
    },
    {
      title: 'Cumulative',
      inputs: {
        courses: [{ name: 'Biology', grade: 'A', credits: 10, bonus: 0 }],
        priorGpa: 3,
        priorCredits: 30,
      },
      outputs: { gpa: 3.25, termGpa: 4, credits: 40 },
    },
    {
      title: 'Weighted courses',
      inputs: {
        courses: [
          { name: 'AP Physics', grade: 'A', credits: 1, bonus: 1 },
          { name: 'Spanish', grade: 'B', credits: 1, bonus: 0 },
        ],
      },
      outputs: { gpa: 4 },
    },
  ],
  refusals: [
    {
      inputs: { courses: [{ name: 'X', grade: 'A', credits: 0, bonus: 0 }] },
      message: 'some credits',
    },
  ],
});
