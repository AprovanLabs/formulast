import { check, defineFormula, f, sum } from 'formulast';
import { nameOf } from '../_shared/common';
import { letterFor } from '../_shared/grades';

export default defineFormula({
  title: 'What is my grade in this class?',
  summary:
    'Combines assignment or category scores with their weights into an overall course grade.',
  about:
    'Enter each graded category from your syllabus with your score and its weight. Partway through a term, list only what has been graded: the weights are rescaled so they add up to 100%. Weights can be percentages or plain points. The letter grade follows a common US scale with A− from 90% and B− from 80%.',
  tags: [
    'weighted grade',
    'grade average',
    'course grade',
    'grades',
    'weighted average',
    'syllabus',
    'school',
    'letter grade',
  ],
  equation: 'grade = Σ (score × weight) ÷ Σ weight',
  inputs: {
    items: f.table({
      label: 'Graded work',
      min: 1,
      max: 60,
      columns: {
        name: f.text({ label: 'Category', maxLength: 60 }),
        score: f.percent({ label: 'Score', min: 0, max: 200 }),
        weight: f.number({ label: 'Weight', min: 0, max: 10000 }),
      },
    }),
  },
  outputs: {
    grade: f.percent({ label: 'Overall grade', decimals: 2 }),
    letter: f.text({ label: 'Typical letter grade' }),
    totalWeight: f.number({ label: 'Total weight entered' }),
    breakdown: f.table({
      label: 'Contribution of each category',
      columns: {
        name: f.text({ label: 'Category' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        earned: f.number({ label: 'Points earned', decimals: 2 }),
        lost: f.number({ label: 'Points lost', decimals: 2 }),
      },
    }),
  },
  compute: ({ items }) => {
    const totalWeight = sum(items.map((i) => i.weight));
    check(totalWeight > 0, 'Give at least one category a weight above zero.', 'items');
    const breakdown = items.map((it, i) => {
      const share = (it.weight / totalWeight) * 100;
      const earned = (it.score * share) / 100;
      return { name: nameOf(it.name, i, 'Category'), share, earned, lost: share - earned };
    });
    const grade = sum(breakdown.map((b) => b.earned));
    return { grade, letter: letterFor(grade), totalWeight, breakdown };
  },
  examples: [
    {
      title: 'Full syllabus',
      inputs: {
        items: [
          { name: 'Homework', score: 95, weight: 20 },
          { name: 'Quizzes', score: 84, weight: 20 },
          { name: 'Midterm', score: 78, weight: 25 },
          { name: 'Final', score: 88, weight: 35 },
        ],
      },
      // 19 + 16.8 + 19.5 + 30.8
      outputs: { grade: 86.1, letter: 'B', totalWeight: 100 },
    },
    {
      title: 'Midway through the term',
      inputs: {
        items: [
          { name: 'Essays', score: 90, weight: 30 },
          { name: 'Labs', score: 80, weight: 20 },
        ],
      },
      outputs: {
        grade: 86,
        breakdown: [
          { share: 60, earned: 54, lost: 6 },
          { share: 40, earned: 32, lost: 8 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { items: [{ name: 'X', score: 90, weight: 0 }] }, message: 'weight above zero' },
  ],
});
