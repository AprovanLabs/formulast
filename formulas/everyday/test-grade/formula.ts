import { check, defineFormula, f, round } from 'formulast';
import { letterFor } from '../_shared/grades';

const plain = (p: number) =>
  p >= 90 - 1e-9 ? 'A' : p >= 80 - 1e-9 ? 'B' : p >= 70 - 1e-9 ? 'C' : p >= 60 - 1e-9 ? 'D' : 'F';

export default defineFormula({
  title: 'Test grade',
  summary: 'Turns the number of questions missed on a test into a percentage and a letter grade.',
  about:
    'Enter how many questions the test has and how many were missed, or how many were right. Half credit works, so 3.5 missed is fine. The chart lists the grade for every whole number missed, which helps when marking a stack of papers. Letter grades follow the common US scale with 90, 80, 70, and 60 as cutoffs, with or without plus and minus. Schools set their own cutoffs, so check yours. Every question counts the same.',
  tags: [
    'test grade',
    'grading chart',
    'easy grader',
    'ez grader',
    'quiz score',
    'letter grade',
    'percentage grade',
    'exam score',
    'what grade is 3 wrong',
    'what percent did i get',
  ],
  equation: 'score % = questions right ÷ total questions × 100\nquestions right = total − missed',
  inputs: {
    total: f.integer({ label: 'Questions on the test', min: 1, max: 500 }),
    basis: f.choice({
      label: 'I counted',
      default: 'missed',
      options: { missed: 'Questions missed', right: 'Questions right' },
    }),
    count: f.number({
      label: 'Questions missed',
      min: 0,
      max: 500,
      step: 0.5,
      follows: { basis: { right: { label: 'Questions right' } } },
    }),
    scale: f.choice({
      label: 'Grading scale',
      default: 'plain',
      options: { plain: 'A to F (90, 80, 70, 60)', plusMinus: 'A to F with plus and minus' },
    }),
    wholeNumbers: f.boolean({
      label: 'Round to a whole percent before grading',
      default: false,
      advanced: true,
      help: 'With this on, 89.5% rounds to 90% and earns an A.',
    }),
  },
  outputs: {
    score: f.percent({ label: 'Score', decimals: 1 }),
    letter: f.text({ label: 'Letter grade' }),
    right: f.number({ label: 'Correct answers' }),
    missed: f.number({ label: 'Missed answers' }),
    perQuestion: f.percent({ label: 'Each question is worth', decimals: 2 }),
    chart: f.table({
      label: 'Grading chart',
      max: 501,
      columns: {
        missed: f.integer({ label: 'Missed' }),
        right: f.integer({ label: 'Right' }),
        score: f.percent({ label: 'Score', decimals: 1 }),
        letter: f.text({ label: 'Grade' }),
      },
    }),
  },
  compute: ({ total, basis, count, scale, wholeNumbers }) => {
    check(count <= total, `The test has only ${total} questions.`, 'count');
    const missed = basis === 'missed' ? count : total - count;
    const pct = (m: number) => ((total - m) / total) * 100;
    const grade = (p: number) => {
      const v = wholeNumbers ? round(p) : p;
      return scale === 'plain' ? plain(v) : letterFor(v);
    };
    const score = pct(missed);
    return {
      score,
      letter: grade(score),
      right: total - missed,
      missed,
      perQuestion: 100 / total,
      chart: Array.from({ length: total + 1 }, (_, m) => ({
        missed: m,
        right: total - m,
        score: pct(m),
        letter: grade(pct(m)),
      })),
    };
  },
  examples: [
    {
      title: 'Three missed out of 25',
      inputs: { total: 25, count: 3 },
      outputs: { score: 88, letter: 'B', right: 22, perQuestion: 4 },
    },
    {
      title: 'Five-question quiz',
      inputs: { total: 5, count: 1 },
      outputs: {
        score: 80,
        chart: [
          { missed: 0, score: 100, letter: 'A' },
          { missed: 1, score: 80, letter: 'B' },
          { missed: 2, score: 60, letter: 'D' },
          { missed: 3, score: 40, letter: 'F' },
          { missed: 4, score: 20, letter: 'F' },
          { missed: 5, score: 0, letter: 'F' },
        ],
      },
    },
    {
      title: 'Counting correct answers',
      inputs: { total: 40, basis: 'right', count: 37, scale: 'plusMinus' },
      outputs: { score: 92.5, letter: 'A-', missed: 3 },
    },
    {
      title: 'Half credit with rounding',
      inputs: { total: 200, count: 21, wholeNumbers: true },
      outputs: { score: 89.5, letter: 'A' },
    },
    {
      title: 'Partial credit',
      inputs: { total: 30, count: 4.5, scale: 'plusMinus' },
      outputs: { score: 85, letter: 'B' },
    },
  ],
  refusals: [{ inputs: { total: 10, count: 11 }, message: 'only 10 questions' }],
});
