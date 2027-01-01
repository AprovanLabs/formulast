import { defineFormula, f } from 'formulast';
import { letterFor } from '../_shared/grades';

export default defineFormula({
  title: 'Final grade needed',
  summary: 'Finds the score needed on a final exam to reach a target grade in the course.',
  about:
    'Enter your grade so far, the grade you want overall, and how much of the course the final exam is worth. The same arithmetic works for any remaining chunk of coursework. A required score above 100% means the target is out of reach without extra credit, and one at or below 0% means you have already secured it.',
  tags: [
    'final exam',
    'final grade',
    'grade needed',
    'grades',
    'exam score',
    'school',
    'college',
    'target grade',
    'what do i need on my final',
  ],
  equation:
    'needed = (target − current × (1 − w)) ÷ w\ncourse grade = current × (1 − w) + exam × w\nw = weight of the final',
  inputs: {
    current: f.percent({ label: 'Current grade', min: 0, max: 200 }),
    target: f.percent({ label: 'Target grade', min: 0, max: 200 }),
    weight: f.percent({ label: 'Weight of the final', min: 0.1, max: 100 }),
  },
  outputs: {
    needed: f.percent({ label: 'Score needed on the final', decimals: 1 }),
    outlook: f.text({ label: 'Outlook' }),
    best: f.percent({ label: 'Course grade with 100% on the final', decimals: 1 }),
    worst: f.percent({ label: 'Course grade with 0% on the final', decimals: 1 }),
    outcomes: f.table({
      label: 'Possible outcomes',
      columns: {
        exam: f.percent({ label: 'Final exam' }),
        course: f.percent({ label: 'Course grade', decimals: 1 }),
        letter: f.text({ label: 'Typical letter' }),
      },
    }),
  },
  compute: ({ current, target, weight }) => {
    const w = weight / 100;
    const banked = current * (1 - w);
    const needed = (target - banked) / w;
    return {
      needed,
      outlook:
        needed <= 1e-9
          ? 'Already secured, whatever you score.'
          : needed > 100 + 1e-9
            ? 'Out of reach unless extra credit is available.'
            : needed > current
              ? 'Reachable with a score above your current grade.'
              : 'Reachable with a score at or below your current grade.',
      best: banked + 100 * w,
      worst: banked,
      outcomes: [50, 60, 70, 80, 90, 100].map((exam) => {
        const course = banked + exam * w;
        return { exam, course, letter: letterFor(course) };
      }),
    };
  },
  examples: [
    {
      title: 'Holding on to a B+',
      inputs: { current: 88, target: 87, weight: 25 },
      outputs: { needed: 84, best: 91, worst: 66 },
    },
    {
      title: 'Out of reach',
      inputs: { current: 80, target: 90, weight: 20 },
      outputs: { needed: 130, best: 84, outlook: 'Out of reach unless extra credit is available.' },
    },
    {
      title: 'Already passed',
      inputs: { current: 90, target: 60, weight: 20 },
      outputs: { needed: -60, outlook: 'Already secured, whatever you score.' },
    },
    {
      title: 'The final is everything',
      inputs: { current: 70, target: 85, weight: 100 },
      outputs: { needed: 85 },
    },
  ],
});
