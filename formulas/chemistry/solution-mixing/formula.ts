import { check, defineFormula, f, sum } from 'formulast';
import { asked, need, textbook } from '../_shared/reactions';

const target = { mode: 'target' };
const topUp = { mode: 'adjust' };

export default defineFormula({
  title: 'Solution mixing',
  summary:
    'Finds the concentration after mixing solutions, or the amounts of two solutions that reach a target.',
  about:
    'Mixing solutions of the same substance gives the average of their concentrations, weighted by amount. You can also work backward to the blend of a strong and a weak solution that hits a target, or find how much to add to a batch you already have. Use one concentration unit and one amount unit throughout, and enter 0 for pure solvent. Amounts are assumed to add up exactly and the solute not to react. For percent by mass, measure amounts by mass.',
  tags: [
    'mixing solutions',
    'alligation',
    'blending',
    'pearson square',
    'mixture concentration',
    'dilution',
    'how to mix two solutions',
    'concentration of mixture',
  ],
  equation:
    'C = Σ Cᵢ·Vᵢ ÷ Σ Vᵢ\nV strong = V·(C − C weak) ÷ (C strong − C weak)\nV add = V·(C − C₁) ÷ (C₂ − C)',
  sources: [textbook('3-3-molarity', 'Molarity')],
  headline: { mode: { target: 'strongAmount', adjust: 'added' } },
  inputs: {
    mode: f.choice({
      label: 'Find',
      default: 'mix',
      options: {
        mix: 'Concentration of a mixture',
        target: 'Blend for a target concentration',
        adjust: 'Amount to add to an existing batch',
      },
    }),
    solutions: f.table({
      label: 'Solutions',
      min: 0,
      max: 20,
      default: [],
      when: { mode: 'mix' },
      columns: {
        concentration: f.number({ label: 'Concentration', min: 0, max: 1e12 }),
        amount: f.number({ label: 'Amount', min: 0, max: 1e12 }),
      },
    }),
    strong: asked('Stronger concentration', undefined, 0, 1e12, target),
    weak: asked('Weaker concentration', undefined, 0, 1e12, target, 'Enter 0 for pure solvent.'),
    goal: asked('Target concentration', undefined, 0, 1e12, { mode: ['target', 'adjust'] }),
    volume: asked('Total amount wanted', undefined, 1e-9, 1e12, target),
    have: asked('Concentration of the batch', undefined, 0, 1e12, topUp),
    batch: asked('Amount in the batch', undefined, 1e-9, 1e12, topUp),
    extra: asked('Concentration of what you add', undefined, 0, 1e12, topUp),
  },
  outputs: {
    result: f.number({ label: 'Final concentration' }),
    strongAmount: f.optional(f.number({ label: 'Amount of stronger solution' })),
    weakAmount: f.optional(f.number({ label: 'Amount of weaker solution' })),
    ratio: f.optional(f.text({ label: 'Ratio, strong to weak' })),
    strongShare: f.optional(f.percent({ label: 'Share from the stronger solution', decimals: 1 })),
    added: f.optional(f.number({ label: 'Amount to add' })),
    total: f.number({ label: 'Total amount' }),
  },
  compute: (i) => {
    const none = {
      strongAmount: null,
      weakAmount: null,
      ratio: null,
      strongShare: null,
      added: null,
    };
    if (i.mode === 'mix') {
      check(i.solutions.length >= 2, 'List at least two solutions.', 'solutions');
      const total = sum(i.solutions.map((s) => s.amount));
      check(total > 0, 'The total amount must be above zero.', 'solutions');
      return {
        ...none,
        result: sum(i.solutions.map((s) => s.concentration * (s.amount / total))),
        total,
      };
    }
    const goal = need(i.goal, 'goal', 'the target concentration');
    if (i.mode === 'target') {
      const hi = need(i.strong, 'strong', 'the stronger concentration');
      const lo = need(i.weak, 'weak', 'the weaker concentration');
      const v = need(i.volume, 'volume', 'the total amount');
      check(hi > lo, 'The stronger concentration must exceed the weaker one.', 'strong');
      check(
        goal >= lo && goal <= hi,
        'The target must lie between the two concentrations.',
        'goal',
      );
      const s = (goal - lo) / (hi - lo);
      const r = (x: number) => String(Number(x.toPrecision(3)));
      return {
        ...none,
        result: goal,
        strongAmount: s * v,
        weakAmount: (1 - s) * v,
        strongShare: 100 * s,
        total: v,
        ratio:
          s === 0 || s === 1 ? null : s >= 0.5 ? `${r(s / (1 - s))} : 1` : `1 : ${r((1 - s) / s)}`,
      };
    }
    const c1 = need(i.have, 'have', 'the batch concentration');
    const v1 = need(i.batch, 'batch', 'the batch amount');
    const c2 = need(i.extra, 'extra', 'the concentration of what you add');
    check(c1 !== c2, 'Adding a solution of the same concentration changes nothing.', 'extra');
    check(
      (goal - c1) * (c2 - goal) > 0 || goal === c1,
      'The target must lie between the batch and what you add.',
      'goal',
    );
    const added = (v1 * (goal - c1)) / (c2 - goal);
    return { ...none, result: goal, added, total: v1 + added };
  },
  examples: [
    {
      title: 'Mixing two salt solutions',
      inputs: {
        solutions: [
          { concentration: 0.5, amount: 200 },
          { concentration: 2, amount: 300 },
        ],
      },
      outputs: { result: 1.4, total: 500 },
    },
    {
      title: 'Three solutions, one pure water',
      inputs: {
        solutions: [
          { concentration: 10, amount: 1 },
          { concentration: 4, amount: 2 },
          { concentration: 0, amount: 1 },
        ],
      },
      outputs: { result: 4.5 },
    },
    {
      title: 'Making 40% from 70% and 20%',
      inputs: { mode: 'target', strong: 70, weak: 20, goal: 40, volume: 500 },
      outputs: { strongAmount: 200, weakAmount: 300, ratio: '1 : 1.5' },
    },
    {
      title: 'Topping up a weak batch',
      inputs: { mode: 'adjust', have: 10, batch: 100, extra: 50, goal: 20 },
      outputs: { added: 33.3333333, total: 133.333333 },
    },
  ],
  refusals: [
    { inputs: { mode: 'target', strong: 10, weak: 5, goal: 12, volume: 1 }, message: 'between' },
  ],
});
