import { defineFormula } from 'formulast';
import { chance, out, spread, value } from '../_shared/common';
import { normCdf, normSf } from '../_shared/dist';

export default defineFormula({
  title: 'Z-score',
  summary: 'Measures how many standard deviations a value sits from the mean, with its percentile.',
  about:
    'A z-score puts values from different scales on common ground, such as comparing a score on one exam with a score on another. The z-score itself needs no assumption about the shape of the data. The percentile and tail probabilities assume the data follow a normal distribution, so treat them loosely for skewed data.',
  tags: [
    'z score',
    'standard score',
    'percentile',
    'standard deviation',
    'normal distribution',
    'standardize',
    'how unusual is this value',
  ],
  equation: 'z = (x − μ) ÷ σ\npercentile = Φ(z) × 100',
  inputs: {
    x: value('Value (x)'),
    mean: value('Mean (μ)'),
    sd: spread('Standard deviation (σ)'),
  },
  outputs: {
    z: out('Z-score'),
    percentile: out('Percentile'),
    below: chance('Probability below'),
    above: chance('Probability above'),
    extreme: chance('Probability this far from the mean', 'In either direction.'),
  },
  compute: ({ x, mean, sd }) => {
    const z = (x - mean) / sd;
    const below = normCdf(z);
    return {
      z,
      percentile: below * 100,
      below,
      above: normSf(z),
      extreme: Math.min(1, 2 * normSf(Math.abs(z))),
    };
  },
  examples: [
    {
      title: 'Exam score',
      inputs: { x: 82, mean: 70, sd: 8 },
      outputs: {
        z: 1.5,
        percentile: 93.31927987,
        above: 0.06680720127,
        extreme: 0.1336144025,
      },
    },
    {
      title: 'Below average',
      inputs: { x: 160, mean: 170, sd: 10 },
      outputs: { z: -1, below: 0.1586552539, extreme: 0.3173105079 },
    },
    { title: 'At the mean', inputs: { x: 5, mean: 5, sd: 2 }, outputs: { z: 0, percentile: 50 } },
  ],
});
