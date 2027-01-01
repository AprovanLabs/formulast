import { check, defineFormula, f, plural, refuse } from 'formulast';
import { canSitOut, perfectMatching } from './matching';

const MAX = 64;
const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');
const keyOf = (s: string) => tidy(s).toLowerCase();

type Colors = { seq: number[]; balance: number; must: number };

/** Reads a color history such as "WBW", oldest first. White is 1, black −1. */
function readColors(text: string, who: string): Colors {
  const seq: number[] = [];
  for (const ch of text.toUpperCase()) {
    if (ch === 'W') seq.push(1);
    else if (ch === 'B') seq.push(-1);
    else if (!' ,;-/'.includes(ch))
      refuse(`Write ${who}’s colors as W and B, oldest first, such as WBW.`, 'players');
  }
  const balance = seq.reduce((t, c) => t + c, 0);
  const k = seq.length;
  let must = 0;
  if (Math.abs(balance) >= 2) must = -Math.sign(balance);
  else if (k >= 2 && seq[k - 1] === seq[k - 2]) must = -seq[k - 1];
  return { seq, balance, must };
}

/** Whether the higher-ranked `a` takes white against `b`. */
function higherWhite(a: Colors, b: Colors, board: number, topWhite: boolean) {
  if (a.must !== b.must) return a.must > b.must;
  if (a.balance !== b.balance) return a.balance < b.balance;
  for (let i = 1; i <= Math.min(a.seq.length, b.seq.length); i++) {
    const x = a.seq[a.seq.length - i];
    if (x !== b.seq[b.seq.length - i]) return x < 0;
  }
  return (board % 2 === 1) === topWhite;
}

const crowd = (n: number, played: number, spread: number) =>
  Array.from({ length: n }, (_, i) => ({
    name: `P${i}`,
    score: ((i * 7) % spread) / 4 + ((i * 13) % 5),
    played: Array.from({ length: played }, (_, r) => `P${(i + r + 1) % n}`).join(','),
    history: i % 2 ? 'WBWB' : 'BWBW',
  }));

export default defineFormula({
  title: 'Swiss pairing',
  summary: 'Pairs the next round of a Swiss tournament without rematches, with byes and colors.',
  about:
    'A simplified Swiss system for club events in chess, cards, and other games. List players in seeding order with their current scores and past opponents; each past game needs to appear for only one of the two. No one meets the same opponent twice. With an odd number of players, the bye goes to the lowest-ranked player who has not had one and whose absence still lets everyone else pair. The pairing then minimizes the sum of squared score gaps, which spreads gaps out instead of leaving one large mismatch. Ties go to the chosen style: neighbors in the standings, or top half against bottom half. The latter sends a group’s lowest-ranked players down to the highest-ranked below and folds those left. Colors are assigned after pairing, favoring whoever has had fewer whites and then alternating. This does not apply the full FIDE Dutch rules on floats and color limits.',
  tags: [
    'swiss system',
    'swiss tournament',
    'chess pairings',
    'next round pairings',
    'who plays whom next round',
    'tournament pairing',
    'pair players by score',
    'dutch pairing',
  ],
  equation:
    'minimize Σ (score gap)² over all games\nthen minimize the distance from the ideal pairing in the chosen style\nfold: first Σ places from the bottom of the group for players moving down + Σ places from the top for players moving up, then Σ |distance − half| among the players left in each group\nneighbors: Σ players between the two in the standings\nbye = lowest-ranked player without a bye that leaves a full pairing',
  sources: [
    {
      title: 'J. Edmonds, Maximum matching and a polyhedron with 0,1-vertices (1965)',
      url: 'https://doi.org/10.6028/jres.069B.013',
    },
    {
      title: 'FIDE Handbook C.04.1, Basic rules for Swiss systems',
      url: 'https://handbook.fide.com/chapter/C0401',
    },
  ],
  inputs: {
    players: f.table({
      label: 'Players',
      min: 2,
      max: MAX,
      help: 'List in seeding order; earlier rows rank higher on equal scores. Separate past opponents with commas. Colors read oldest first, like WBW.',
      columns: {
        name: f.text({ label: 'Player', maxLength: 30 }),
        score: f.number({ label: 'Score', min: 0, max: 300, step: 0.5, default: 0 }),
        played: f.text({ label: 'Played', maxLength: 1000, default: '' }),
        hadBye: f.boolean({ label: 'Had bye', default: false }),
        history: f.text({ label: 'Colors', maxLength: 60, default: '' }),
      },
    }),
    style: f.choice({
      label: 'Within a score group',
      default: 'fold',
      options: { fold: 'Top half plays bottom half', adjacent: 'Neighbors play each other' },
    }),
    colors: f.boolean({ label: 'Assign white and black', default: false }),
    firstColor: f.choice({
      label: 'Top seed’s color on board 1',
      default: 'white',
      options: { white: 'White', black: 'Black' },
      when: { colors: true },
      help: 'Used when color history gives no preference. It alternates from board to board.',
    }),
    skipMissing: f.boolean({
      label: 'Ignore past opponents who have withdrawn',
      default: false,
      advanced: true,
      help: 'Skips names under Played that are no longer in the list.',
    }),
  },
  outputs: {
    round: f.text({ label: 'This round' }),
    games: f.hidden(f.integer({ label: 'Games this round' })),
    bye: f.optional(f.text({ label: 'Bye' })),
    largestGap: f.number({ label: 'Largest score gap' }),
    totalGap: f.number({ label: 'Total score gap' }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'No other pairing without rematches has a smaller sum of squared score gaps.',
    }),
    colorNote: f.optional(f.text({ label: 'Color clashes' })),
    pairings: f.table({
      label: 'Pairings',
      columns: {
        board: f.integer({ label: 'Board' }),
        first: f.text({ label: 'Player 1', follows: { colors: { true: { label: 'White' } } } }),
        firstScore: f.number({ label: 'Points' }),
        second: f.text({ label: 'Player 2', follows: { colors: { true: { label: 'Black' } } } }),
        secondScore: f.number({ label: 'Points' }),
      },
    }),
    squaredGap: f.hidden(f.number({ label: 'Sum of squared score gaps' })),
  },
  compute: ({ players, style, colors, firstColor, skipMissing }) => {
    const index = new Map<string, number>();
    const names = players.map((p, i) => {
      const name = tidy(p.name);
      check(name, `Row ${i + 1} needs a name.`, 'players');
      check(!name.includes(','), `Remove the comma from “${name}”.`, 'players');
      check(!index.has(keyOf(name)), `“${name}” is listed twice.`, 'players');
      index.set(keyOf(name), i);
      check(
        Number.isInteger(p.score * 4),
        `${name}’s score must be a multiple of 0.25.`,
        'players',
      );
      return name;
    });
    const n = names.length;
    const met = new Uint8Array(n * n);
    players.forEach((p, i) => {
      for (const raw of p.played.split(/[,;\n]/)) {
        const o = tidy(raw);
        if (!o) continue;
        const j = index.get(keyOf(o));
        if (j === undefined) {
          check(
            skipMissing,
            `${names[i]} played “${o.slice(0, 40)}”, who is not in the list. Fix the spelling, or ignore withdrawn players under More options.`,
            'players',
          );
          continue;
        }
        check(j !== i, `${names[i]} is listed as their own opponent.`, 'players');
        met[i * n + j] = met[j * n + i] = 1;
      }
    });
    const hist = players.map((p, i) => readColors(colors ? p.history : '', names[i]));

    // Everything below is in rank order.
    const rank = names
      .map((_, i) => i)
      .sort((a, b) => players[b].score - players[a].score || a - b);
    const free = (a: number, b: number) => !met[rank[a] * n + rank[b]];
    const stuck = 'No pairing without a rematch exists for these players.';

    let out = -1;
    if (n % 2) {
      check(
        players.some((p) => !p.hadBye),
        'Every player has already had a bye. Clear some byes or add a player.',
        'players',
      );
      const can = canSitOut(n, free);
      check(can.length, stuck, 'players');
      for (let r = n - 1; r >= 0 && out < 0; r--) if (can[r] && !players[rank[r]].hadBye) out = r;
      check(
        out >= 0,
        'Every pairing without a rematch would give someone a second bye.',
        'players',
      );
    }
    const field = rank.filter((_, r) => r !== out);
    const m = field.length;
    const pts = field.map((i) => players[i].score * 4);

    // Position inside each score group and the group's size.
    const pos: number[] = [];
    const size: number[] = [];
    for (let s = 0; s < m; ) {
      let e = s;
      while (e < m && pts[e] === pts[s]) e++;
      for (let i = s; i < e; i++) {
        pos.push(i - s);
        size.push(e - s);
      }
      s = e;
    }
    // Across groups, the lowest-ranked players move down and the highest-ranked move up.
    const shape = (i: number, j: number) => {
      if (style === 'adjacent') return j - i - 1;
      return pts[i] === pts[j] ? 0 : size[i] - 1 - pos[i] + pos[j];
    };
    const unit = (m / 2) * m + 1;
    const cost = new Float64Array(m * m).fill(-1);
    for (let i = 0; i < m; i++)
      for (let j = i + 1; j < m; j++) {
        if (met[field[i] * n + field[j]]) continue;
        const d = pts[i] - pts[j];
        cost[i * m + j] = cost[j * m + i] = d * d * unit + shape(i, j);
      }
    const mate = perfectMatching(m, cost);
    check(mate, stuck, 'players');
    if (style === 'fold')
      for (let s = 0; s < m; s += size[s]) {
        // Fold only over the players who stay in their group.
        const stay: number[] = [];
        for (let i = s; i < s + size[s]; i++) if (pts[mate[i]] === pts[i]) stay.push(i);
        const h = stay.length;
        if (h < 4) continue;
        const inner = new Float64Array(h * h).fill(-1);
        for (let a = 0; a < h; a++)
          for (let b = a + 1; b < h; b++)
            if (!met[field[stay[a]] * n + field[stay[b]]])
              inner[a * h + b] = inner[b * h + a] = Math.abs(b - a - h / 2);
        const pick = perfectMatching(h, inner)!;
        for (let a = 0; a < h; a++) mate[stay[a]] = stay[pick[a]];
      }

    const pairings = [];
    let largestGap = 0;
    let totalGap = 0;
    let squaredGap = 0;
    const clashes: string[] = [];
    for (let i = 0; i < m; i++) {
      const j = mate[i];
      if (j < i) continue;
      const board: number = pairings.length + 1;
      let a = field[i];
      let b = field[j];
      const gap = (pts[i] - pts[j]) / 4;
      largestGap = Math.max(largestGap, gap);
      totalGap += gap;
      squaredGap += gap * gap;
      if (colors) {
        if (hist[a].must && hist[a].must === hist[b].must) clashes.push(`board ${board}`);
        if (!higherWhite(hist[a], hist[b], board, firstColor === 'white')) [a, b] = [b, a];
      }
      pairings.push({
        board,
        first: names[a],
        firstScore: players[a].score,
        second: names[b],
        secondScore: players[b].score,
      });
    }
    const bye = out >= 0 ? names[rank[out]] : null;
    return {
      round: `${plural(pairings.length, 'game')}${bye ? ' and a bye' : ''}`,
      games: pairings.length,
      bye,
      largestGap,
      totalGap,
      optimal: true,
      colorNote: clashes.length
        ? `Both players are due the same color on ${clashes.slice(0, 6).join(', ')}${clashes.length > 6 ? ` and ${clashes.length - 6} more` : ''}.`
        : null,
      pairings,
      squaredGap,
    };
  },
  checks: {
    'Everyone appears exactly once': (o, i) => {
      const seen = o.pairings.flatMap((p) => [keyOf(p.first), keyOf(p.second)]);
      if (o.bye !== null) seen.push(keyOf(o.bye));
      return seen.length === i.players.length && new Set(seen).size === seen.length;
    },
    'No rematches': (o, i) => {
      const met = new Set<string>();
      for (const p of i.players)
        for (const x of p.played.split(/[,;\n]/)) met.add(`${keyOf(p.name)},${keyOf(x)}`);
      return o.pairings.every((p) => {
        const [a, b] = [keyOf(p.first), keyOf(p.second)];
        return !met.has(`${a},${b}`) && !met.has(`${b},${a}`);
      });
    },
    'A bye only for odd fields, never twice': (o, i) =>
      (o.bye !== null) === (i.players.length % 2 === 1) &&
      !i.players.some((p) => p.hadBye && o.bye !== null && keyOf(p.name) === keyOf(o.bye)),
  },
  probes: [
    { players: crowd(64, 0, 1), colors: true },
    { players: crowd(64, 12, 40), colors: true },
    { players: crowd(63, 20, 9), style: 'adjacent' },
    {
      players: Array.from({ length: 64 }, (_, i) => ({
        name: `P${i}`,
        score: ((i * 37) % 300) + 0.25 * (i % 4),
      })),
    },
  ],
  examples: [
    {
      title: 'Round 4 of a club chess night',
      inputs: {
        colors: true,
        players: [
          { name: 'Maya', score: 1.5, played: 'Priya, Ravi, June', history: 'WBB' },
          { name: 'Tomas', score: 1, played: 'Omar, June, Ravi', history: 'BWW' },
          { name: 'Lena', score: 1, played: 'Ines, Priya, Kofi', history: 'WBB' },
          { name: 'Kofi', score: 2, played: 'Ravi, Ines, Lena', history: 'BBW' },
          { name: 'Priya', score: 1, played: 'Maya, Lena', hadBye: true, history: 'BW' },
          { name: 'Omar', score: 2, played: 'Tomas, Ines', hadBye: true, history: 'WB' },
          { name: 'Ines', score: 1, played: 'Lena, Kofi, Omar', history: 'BWW' },
          { name: 'Ravi', score: 2.5, played: 'Kofi, Maya, Tomas', history: 'WWB' },
          { name: 'June', score: 3, played: 'Tomas, Maya', hadBye: true, history: 'BW' },
        ],
      },
      outputs: {
        games: 4,
        bye: 'Ines',
        largestGap: 0.5,
        totalGap: 1,
        squaredGap: 0.5,
        pairings: [
          { first: 'June', second: 'Ravi' },
          { first: 'Kofi', second: 'Omar' },
          { first: 'Maya', second: 'Lena' },
          { first: 'Priya', second: 'Tomas' },
        ],
      },
    },
    {
      title: 'First round, top half against bottom half',
      inputs: { players: ['Ava', 'Ben', 'Cleo', 'Dan', 'Eve', 'Finn'].map((name) => ({ name })) },
      outputs: {
        bye: null,
        pairings: [
          { first: 'Ava', second: 'Dan' },
          { first: 'Ben', second: 'Eve' },
          { first: 'Cleo', second: 'Finn' },
        ],
      },
    },
    {
      title: 'Neighbors play, top seed takes black',
      inputs: {
        players: ['Ava', 'Ben', 'Cleo', 'Dan'].map((name) => ({ name })),
        style: 'adjacent',
        colors: true,
        firstColor: 'black',
      },
      outputs: {
        pairings: [
          { first: 'Ben', second: 'Ava' },
          { first: 'Cleo', second: 'Dan' },
        ],
      },
    },
    {
      title: 'Bye skips a player who had one',
      inputs: {
        players: [
          { name: 'Ava', score: 2, played: 'Cleo' },
          { name: 'Ben', score: 2, played: 'Dan' },
          { name: 'Cleo', score: 1 },
          { name: 'Dan', score: 1 },
          { name: 'Eve', score: 1, hadBye: true },
        ],
      },
      outputs: {
        bye: 'Dan',
        pairings: [
          { first: 'Ava', second: 'Ben' },
          { first: 'Cleo', second: 'Eve' },
        ],
      },
    },
    {
      title: 'Bye moves up to avoid a rematch',
      inputs: {
        players: [
          { name: 'Ava', score: 3 },
          { name: 'Ben', score: 2, played: 'Ava, Cleo, Dan' },
          { name: 'Cleo', score: 1 },
          { name: 'Dan', score: 1 },
          { name: 'Eve', score: 0, played: 'Ben' },
        ],
      },
      outputs: {
        bye: 'Ben',
        totalGap: 3,
        pairings: [
          { first: 'Ava', second: 'Cleo' },
          { first: 'Dan', second: 'Eve' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { players: [{ name: 'Ava', played: 'Ben' }, { name: 'Ben' }] }, message: 'rematch' },
    {
      inputs: { players: ['Ava', 'Ben', 'Cleo'].map((name) => ({ name, hadBye: true })) },
      message: 'already had a bye',
    },
    { inputs: { players: [{ name: 'Ava', played: 'Zed' }, { name: 'Ben' }] }, message: 'Zed' },
  ],
});
