import { check, defineFormula, f } from 'formulast';
import { int, num, pct, text } from '../_shared/fields';

const votes = (label: string, help?: string) => f.integer({ label, help, min: 0, max: 1e10 });
const prev = (label: string) =>
  f.optional(f.integer({ label, min: 0, max: 1e10, when: { mode: 'swing' } }));
const pts = (label: string, help?: string) => f.optional(num(label, 2, help));

export default defineFormula({
  title: 'Election swing',
  summary:
    'Finds the margin in a race, the votes needed to overturn it, and the swing between two elections.',
  about:
    'The margin, called the majority in the UK, is the winner’s lead over the runner-up. The swing needed to take the seat is half that margin as a share of all votes, because each voter who switches sides counts twice. Between two elections, Butler swing averages one party’s gain in vote share with the other’s loss, counting all votes cast. Steed swing looks only at the two parties’ combined vote. A positive swing is toward party A. Enter the same party as A in both elections.',
  tags: [
    'electoral swing',
    'butler swing',
    'steed swing',
    'two party swing',
    'swing needed to win',
    'what swing is needed to win',
    'margin of victory',
    'majority',
    'votes needed to flip a seat',
    'election',
  ],
  equation:
    'swing needed = (winner − runner-up) ÷ (2 × total votes)\nvoters to switch = floor(margin ÷ 2) + 1\nButler swing = ½ [(A₂ − A₁) − (B₂ − B₁)]\nSteed swing = A₂ ÷ (A₂ + B₂) − A₁ ÷ (A₁ + B₁)',
  sources: [
    {
      title:
        'Butler, appendix III in McCallum and Readman, The British General Election of 1945 (1947)',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Calculate',
      default: 'swing',
      options: { swing: 'Swing between two elections', margin: 'Margin in one election' },
    }),
    a: votes('Party A votes now'),
    b: votes('Party B votes now'),
    other: f.integer({ label: 'Votes for others now', min: 0, max: 1e10, default: 0 }),
    aBefore: prev('Party A votes before'),
    bBefore: prev('Party B votes before'),
    otherBefore: f.integer({
      label: 'Votes for others before',
      min: 0,
      max: 1e10,
      default: 0,
      when: { mode: 'swing' },
    }),
  },
  outputs: {
    butler: pts('Butler swing toward A (points)'),
    steed: pts('Steed swing toward A (points)'),
    changeA: pts('Change in A’s share (points)'),
    changeB: pts('Change in B’s share (points)'),
    leader: text('Leader'),
    margin: int('Margin (votes)'),
    marginShare: pct('Margin as share of all votes', 2),
    needed: num('Swing needed to overturn (points)'),
    switchers: int('Voters switching sides to overturn'),
    newcomers: int('New voters needed to overturn'),
    shareA: pct('A’s vote share', 2),
    shareB: pct('B’s vote share', 2),
  },
  headline: { mode: { margin: 'margin' } },
  compute: (i) => {
    const total = i.a + i.b + i.other;
    check(i.a + i.b > 0, 'Parties A and B need some votes between them.', 'a');
    const sa = (i.a / total) * 100;
    const sb = (i.b / total) * 100;
    const margin = Math.abs(i.a - i.b);
    let swing = {
      butler: null as number | null,
      steed: null as number | null,
      changeA: null as number | null,
      changeB: null as number | null,
    };
    if (i.mode === 'swing') {
      check(i.aBefore !== null, 'Enter party A’s votes in the earlier election.', 'aBefore');
      check(i.bBefore !== null, 'Enter party B’s votes in the earlier election.', 'bBefore');
      const two = i.aBefore + i.bBefore;
      check(two > 0, 'Parties A and B need some earlier votes between them.', 'aBefore');
      const t0 = two + i.otherBefore;
      const changeA = sa - (i.aBefore / t0) * 100;
      const changeB = sb - (i.bBefore / t0) * 100;
      swing = {
        butler: (changeA - changeB) / 2,
        steed: (i.a / (i.a + i.b) - i.aBefore / two) * 100,
        changeA,
        changeB,
      };
    }
    return {
      ...swing,
      leader: i.a === i.b ? 'Tied' : i.a > i.b ? 'Party A' : 'Party B',
      margin,
      marginShare: (margin / total) * 100,
      needed: (margin / total) * 50,
      switchers: Math.floor(margin / 2) + 1,
      newcomers: margin + 1,
      shareA: sa,
      shareB: sb,
    };
  },
  examples: [
    {
      title: 'Swing in a three-party race',
      inputs: { a: 4500, b: 4000, other: 1500, aBefore: 3500, bBefore: 4500, otherBefore: 2000 },
      outputs: {
        butler: 7.5,
        steed: 9.191,
        changeA: 10,
        changeB: -5,
        margin: 500,
        needed: 2.5,
        switchers: 251,
      },
      tolerance: 0.001,
    },
    {
      title: 'Swing needed to take a seat',
      inputs: { mode: 'margin', a: 24000, b: 20000, other: 6000 },
      outputs: {
        butler: null,
        margin: 4000,
        marginShare: 8,
        needed: 4,
        switchers: 2001,
        newcomers: 4001,
      },
    },
    {
      title: 'Two candidates only',
      inputs: { a: 900, b: 1100, aBefore: 1000, bBefore: 1000 },
      outputs: { butler: -5, steed: -5, leader: 'Party B' },
    },
    {
      title: 'Odd margin',
      inputs: { mode: 'margin', a: 1001, b: 1000 },
      outputs: { switchers: 1, newcomers: 2 },
    },
  ],
  refusals: [{ inputs: { a: 10, b: 5 }, message: 'earlier election' }],
});
