import { check, defineFormula, f } from 'formulast';
import { amount, money, num, OPENSTAX } from '../_shared/fields';

export default defineFormula({
  title: 'Money multiplier',
  summary: 'Estimates how far new reserves can expand deposits and the money supply.',
  about:
    'Banks lend out reserves they do not keep, and the loans return as new deposits. The simple multiplier is one over the reserve ratio. Holding cash outside banks and keeping excess reserves both reduce it. Currency drain and excess reserves are shares of deposits. The model describes a system where reserves limit lending. Many central banks now hold ample reserves or set no requirement, so actual money creation depends more on loan demand and capital rules.',
  tags: [
    'deposit multiplier',
    'reserve ratio',
    'reserve requirement',
    'money creation',
    'fractional reserve banking',
    'currency drain',
    'monetary base',
    'how do banks create money',
  ],
  equation:
    'simple multiplier = 1 ÷ r\nmoney multiplier m = (1 + c) ÷ (r + e + c)\ndeposit multiplier = 1 ÷ (r + e + c)\nΔmoney = m × Δmonetary base',
  sources: [
    OPENSTAX,
    {
      title: 'Federal Reserve, Reserve Requirements',
      url: 'https://www.federalreserve.gov/monetarypolicy/reservereq.htm',
    },
  ],
  inputs: {
    reserves: amount(
      'New reserves',
      'Increase in the monetary base, such as a central bank purchase.',
    ),
    required: f.percent({ label: 'Required reserve ratio', min: 0, max: 100 }),
    excess: f.percent({
      label: 'Excess reserves',
      help: 'Reserves banks choose to hold beyond the requirement, as a share of deposits.',
      min: 0,
      max: 100,
      default: 0,
    }),
    currency: f.percent({
      label: 'Currency-to-deposit ratio',
      help: 'Cash the public holds per unit of deposits.',
      min: 0,
      max: 500,
      default: 0,
    }),
  },
  outputs: {
    multiplier: num('Money multiplier'),
    money: money('Increase in money supply'),
    deposits: money('Increase in deposits'),
    cash: money('Increase in currency held'),
    held: money('Increase in bank reserves'),
    loans: money('New lending', 'Deposits created beyond the reserves banks keep.'),
    simple: f.optional(num('Simple deposit multiplier')),
    rounds: f.table({
      label: 'Rounds of deposits',
      columns: {
        round: f.integer({ label: 'Round' }),
        deposit: money('New deposit'),
        total: money('Cumulative deposits'),
      },
    }),
  },
  chart: { type: 'line', table: 'rounds', x: 'round', y: ['total'], title: 'Cumulative deposits' },
  compute: ({ reserves, required, excess, currency }) => {
    const r = (required + excess) / 100;
    const c = currency / 100;
    check(
      r + c >= 0.001,
      'With almost no reserves or cash held back, expansion has no limit. Enter a reserve ratio or currency ratio.',
      'required',
    );
    check(
      r <= 1,
      'Required and excess reserves together cannot exceed 100% of deposits.',
      'excess',
    );
    const m = (1 + c) / (r + c);
    const d = reserves / (r + c);
    const rounds = [];
    let dep = reserves / (1 + c);
    let total = 0;
    for (let round = 1; round <= 15; round++) {
      total += dep;
      rounds.push({ round, deposit: dep, total });
      dep *= (1 - r) / (1 + c);
    }
    return {
      multiplier: m,
      money: m * reserves,
      deposits: d,
      cash: c * d,
      held: r * d,
      loans: d * (1 - r),
      simple: required > 0 ? 100 / required : null,
      rounds,
    };
  },
  examples: [
    {
      title: 'Reserves and cash drain',
      inputs: { reserves: 1000, required: 10, excess: 5, currency: 25 },
      outputs: {
        multiplier: 3.125,
        money: 3125,
        deposits: 2500,
        cash: 625,
        held: 375,
        loans: 2125,
        simple: 10,
      },
    },
    {
      title: 'Textbook 10% reserve ratio',
      inputs: { reserves: 1000, required: 10 },
      outputs: { multiplier: 10, money: 10000, loans: 9000 },
    },
    {
      title: 'No reserve requirement',
      inputs: { reserves: 500, required: 0, excess: 20 },
      outputs: { multiplier: 5, money: 2500, simple: null },
    },
  ],
  refusals: [{ inputs: { reserves: 100, required: 0 }, message: 'no limit' }],
});
