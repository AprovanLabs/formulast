import { defineFormula, f } from 'formulast';
import { maybe, num, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Bearing life',
  summary: 'Estimates the L10 rating life of a ball or roller bearing in revolutions and hours.',
  about:
    'Basic rating life L10 is the life that 90% of a large group of identical bearings reach or pass before fatigue damage appears. Take the dynamic load rating C from the maker’s catalog and combine radial and axial loads into the equivalent load P with the maker’s factors. Life falls steeply with load: doubling P cuts a ball bearing’s life to one eighth. The optional modification factor scales life for higher reliability, lubrication, or contamination, using values from ISO 281 or the maker. Wear, corrosion, and static overload are outside this model.',
  tags: [
    'bearing life',
    'l10',
    'l10h',
    'ball bearing',
    'roller bearing',
    'iso 281',
    'rating life',
    'machine design',
    'how long will a bearing last',
  ],
  equation:
    'L10 (million rev) = (C ÷ P)^p, p = 3 for ball and 10/3 for roller bearings\nL10h = 10⁶ × L10 ÷ (60 × rpm)\nmodified life = factor × L10\nC needed = P × (60 × rpm × hours ÷ 10⁶)^(1/p)',
  sources: [
    { title: 'ISO 281, Rolling bearings: dynamic load ratings and rating life' },
    {
      title: 'SKF, Bearing rating life',
      url: 'https://www.skf.com/group/products/rolling-bearings/principles-of-rolling-bearing-selection/bearing-selection-process/bearing-size/size-selection-based-on-rating-life/bearing-rating-life',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Bearing type',
      options: { ball: 'Ball bearing', roller: 'Roller bearing' },
      default: 'ball',
    }),
    rating: num('Basic dynamic load rating C', 'kN', 0.01, 1e5),
    load: num('Equivalent dynamic load P', 'kN', 0.001, 1e5),
    speed: num('Rotational speed', 'rpm', 0.1, 1e6),
    target: opt('Required life', 'h', 1, 1e7, {
      help: 'Optional. Adds the load rating needed to reach this life.',
    }),
    factor: num('Life modification factor', '', 0.01, 100, {
      default: 1,
      advanced: true,
      help: 'Product of a1 and aISO from ISO 281 or the maker. 1 leaves basic life unchanged.',
    }),
  },
  outputs: {
    hours: out('Basic rating life L10h', 'h', { decimals: 0 }),
    revolutions: out('Basic rating life L10', 'million rev'),
    years: out('Continuous running', 'years', { decimals: 2 }),
    loadRatio: out('Load ratio C/P', '', { decimals: 2 }),
    modified: maybe('Modified rating life', 'h', { decimals: 0 }),
    needed: maybe('Load rating C needed', 'kN'),
    warning: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ kind, rating, load, speed, target, factor }) => {
    const p = kind === 'ball' ? 3 : 10 / 3;
    const loadRatio = rating / load;
    const revolutions = loadRatio ** p;
    const hours = (revolutions * 1e6) / (60 * speed);
    return {
      hours,
      revolutions,
      years: hours / 8766,
      loadRatio,
      modified: factor === 1 ? null : hours * factor,
      needed:
        target === null ? null : load * ((60 * speed * target) / 1e6 / factor) ** (1 / p),
      warning:
        load > rating / 2
          ? 'The load is above half the rating. ISO 281 advises checking heavy loads with the bearing maker.'
          : null,
    };
  },
  examples: [
    {
      title: 'Deep groove ball bearing',
      inputs: { rating: 20.3, load: 2.5, speed: 1500 },
      outputs: { revolutions: 535.387328, hours: 5948.74809 },
    },
    {
      title: 'Cylindrical roller bearing',
      inputs: { kind: 'roller', rating: 100, load: 20, speed: 600 },
      outputs: { revolutions: 213.746993, hours: 5937.41648 },
    },
    {
      title: 'Rating needed for 20,000 h',
      inputs: { rating: 30, load: 4, speed: 1000, target: 20000 },
      outputs: { needed: 42.5063428 },
    },
    {
      title: 'With a modification factor',
      inputs: { rating: 10, load: 1, speed: 1000, factor: 0.5 },
      outputs: { revolutions: 1000, modified: 8333.33333 },
    },
  ],
});
