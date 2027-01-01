import { check, defineFormula, f } from 'formulast';
import { oddsAgainst } from '../_shared/odds';

function hit(outs: number, unseen: number, cards: number) {
  let miss = 1;
  for (let i = 0; i < cards; i++) miss *= Math.max(0, unseen - outs - i) / (unseen - i);
  return 1 - miss;
}

export default defineFormula({
  title: 'Poker outs and pot odds',
  summary:
    'Works out the chance of hitting a draw in Texas hold’em and compares it with the pot odds.',
  about:
    'Outs are the unseen cards that would complete your hand: 9 for a flush draw, 8 for an open-ended straight draw, 4 for a gutshot. The exact chance assumes every unseen card is equally likely and that hitting an out wins. Add the pot and the amount to call to see the equity a call needs to break even. Counting both remaining cards on the flop only applies when you are sure to see the river without paying more. Future betting is ignored.',
  tags: [
    'poker',
    'pot odds',
    'outs',
    'texas holdem',
    'equity',
    'flush draw',
    'rule of 2 and 4',
    'cards',
    'odds of hitting my draw',
  ],
  equation:
    'next card = outs ÷ unseen\nboth cards = 1 − ((unseen − outs) ÷ unseen) × ((unseen − outs − 1) ÷ (unseen − 1))\nequity needed = call ÷ (pot + call)\nexpected value = chance × pot − (1 − chance) × call',
  inputs: {
    outs: f.integer({ label: 'Outs', min: 0, max: 46 }),
    street: f.choice({
      label: 'Street',
      default: 'flop',
      options: { flop: 'Flop (47 unseen cards)', turn: 'Turn (46 unseen cards)' },
    }),
    pot: f.optional(f.number({ label: 'Pot, including the bet faced', min: 0, max: 1e9 })),
    call: f.optional(f.number({ label: 'Amount to call', min: 0.01, max: 1e9 })),
    seeBoth: f.boolean({
      label: 'Will see both cards for this price',
      default: false,
      when: { street: 'flop' },
      help: 'For example when the call puts you all in on the flop.',
    }),
  },
  outputs: {
    chance: f.percent({
      label: 'Chance on the next card',
      follows: { seeBoth: { true: { label: 'Chance by the river' } } },
      decimals: 1,
    }),
    odds: f.text({ label: 'Odds against' }),
    nextCard: f.percent({ label: 'On the next card', decimals: 1 }),
    byRiver: f.percent({ label: 'By the river', decimals: 1 }),
    ruleOfThumb: f.percent({ label: 'Rule of 2 and 4', decimals: 0 }),
    needed: f.optional(f.percent({ label: 'Equity needed to call', decimals: 1 })),
    potOdds: f.optional(f.text({ label: 'Pot odds' })),
    expectedValue: f.optional(f.number({ label: 'Expected value of calling', decimals: 2 })),
    verdict: f.optional(f.text({ label: 'On these odds alone' })),
  },
  compute: ({ outs, street, pot, call, seeBoth }) => {
    check(
      (pot === null) === (call === null),
      'Enter both the pot and the amount to call, or neither.',
      pot === null ? 'pot' : 'call',
    );
    const unseen = street === 'flop' ? 47 : 46;
    const left = street === 'flop' ? 2 : 1;
    const next = hit(outs, unseen, 1);
    const river = hit(outs, unseen, left);
    const both = seeBoth;
    const p = both ? river : next;
    const need = pot !== null && call !== null ? call / (pot + call) : null;
    return {
      chance: p * 100,
      odds: oddsAgainst(p),
      nextCard: next * 100,
      byRiver: river * 100,
      ruleOfThumb: Math.min(100, outs * (both ? 4 : 2)),
      needed: need === null ? null : need * 100,
      potOdds: need === null ? null : `${Math.round((pot! / call!) * 100) / 100} : 1`,
      expectedValue: need === null ? null : p * pot! - (1 - p) * call!,
      verdict:
        need === null
          ? null
          : p >= need
            ? 'The call breaks even or better'
            : 'The price is too high',
    };
  },
  examples: [
    {
      title: 'Flush draw, all in on the flop',
      inputs: { outs: 9, pot: 150, call: 50, seeBoth: true },
      outputs: {
        chance: 34.968,
        nextCard: 19.149,
        needed: 25,
        potOdds: '3 : 1',
        expectedValue: 19.935,
        ruleOfThumb: 36,
      },
      tolerance: 0.001,
    },
    {
      title: 'Open-ended straight draw on the turn',
      inputs: { outs: 8, street: 'turn', pot: 100, call: 50 },
      outputs: { chance: 17.391, needed: 33.333, verdict: 'The price is too high' },
      tolerance: 0.001,
    },
    {
      title: 'Combo draw with 15 outs',
      inputs: { outs: 15, seeBoth: true },
      outputs: { chance: 54.117, needed: null },
      tolerance: 0.001,
    },
    {
      title: 'Gutshot on the flop',
      inputs: { outs: 4 },
      outputs: { byRiver: 16.466, chance: 8.511 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { outs: 9, pot: 100 }, message: 'both the pot' }],
});
