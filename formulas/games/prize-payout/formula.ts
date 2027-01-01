import { check, defineFormula, f, plural, sum } from 'formulast';
import { currencyInput, inCurrency, moneyText } from 'formulast/lib/money';

const MAX_PLACES = 200;
const MAX_TIED = 100;
const money = (label: string, min: number, max: number, extra: object = {}) =>
  f.money({ label, min, max, follows: inCurrency(), ...extra });
const out = (label: string, help?: string) => f.money({ label, help, follows: inCurrency() });

const cents = (v: number) => Math.round(v * 100);
const wholeCents = (v: number) => Math.abs(v * 100 - cents(v)) < 1e-4;

/** Whole units proportional to `targets`, leftover units to the largest remainders. */
function apportion(total: number, targets: number[]): number[] {
  // Remainders are compared coarsely so that equal shares favor the earlier place.
  const snapped = targets.map((t) => Math.round(t * 1e4) / 1e4);
  const parts = snapped.map((t) => Math.floor(t));
  let left = total - sum(parts);
  const rest = snapped.map((t, i) => Math.round((t - parts[i]) * 1e4));
  const order = parts.map((_, i) => i).sort((a, b) => rest[b] - rest[a] || a - b);
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) parts[order[i]]++;
  for (let i = order.length - 1; left < 0; i = (i - 1 + order.length) % order.length)
    if (parts[order[i]] > 0) {
      parts[order[i]]--;
      left++;
    }
  return parts;
}

/** Shares in proportion to `w`, none below `floor`. `w` never rises. */
function withFloor(total: number, w: number[], floor: number): number[] {
  const n = w.length;
  const mass: number[] = [];
  w.forEach((x, i) => {
    mass.push((i ? mass[i - 1] : 0) + x);
  });
  for (let k = n; k >= 1; k--) {
    const scale = (total - floor * (n - k)) / mass[k - 1];
    if (k === 1 || w[k - 1] * scale >= floor)
      return w.map((x, i) => (i < k ? Math.max(floor, x * scale) : floor));
  }
  return w.map(() => floor);
}

const ordinal = (n: number) => {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
};

export default defineFormula({
  title: 'Prize payout',
  summary: 'Splits a prize pool across finishing places on a chosen curve, with rounding and ties.',
  about:
    'Plans payouts for a tournament, league, or contest. Pick how steeply prizes fall from first place down. Every prize is a whole number of rounding steps, and the leftover steps go to the prizes that lost the most in rounding, so the prizes add up exactly to the pool. A minimum payout either lifts the lowest prizes to that amount and scales the others down, or drops the lowest places until the curve clears it. Finishers who tie share the combined prizes of the places they cover; places past the last paid one count as zero. When a tied amount does not divide evenly, the first finishers listed in the tie get one extra step.',
  tags: [
    'prize pool',
    'payout structure',
    'how to split prize money',
    'tournament payouts',
    'poker payouts',
    'prize money split',
    'split prize for a tie',
    'winnings',
  ],
  equation:
    'weight of place i of n:\nlinear w = n − i + 1\nfixed ratio w = r^(i − 1)\npower w = 1 ÷ i^p\nequal w = 1\nprize i = max(minimum, λ × w_i), with λ set so the prizes sum to the pool\ntied prize = sum of prizes for the covered places ÷ finishers tied',
  sources: [
    {
      title: 'Largest remainder method (Hamilton method of apportionment)',
      url: 'https://en.wikipedia.org/wiki/Largest_remainder_method',
    },
  ],
  inputs: {
    pool: money('Prize pool', 0.01, 1e9),
    places: f.integer({
      label: 'Places paid',
      min: 1,
      max: MAX_PLACES,
      default: 3,
      when: { curve: ['ratio', 'linear', 'power', 'equal'] },
    }),
    curve: f.choice({
      label: 'Payout curve',
      default: 'ratio',
      options: {
        ratio: 'Fixed ratio',
        linear: 'Even steps',
        power: 'Power curve',
        equal: 'Equal prizes',
        custom: 'My own weights',
      },
    }),
    ratio: f.percent({
      label: 'Each prize as a share of the one above',
      min: 10,
      max: 100,
      default: 65,
      when: { curve: 'ratio' },
      help: 'Lower values favor the top places.',
    }),
    exponent: f.number({
      label: 'Steepness',
      min: 0,
      max: 5,
      step: 0.1,
      default: 1,
      when: { curve: 'power' },
      help: 'At 1, second place gets half of first and third gets a third. Higher values favor the top.',
    }),
    weights: f.list({
      label: 'Weights, first place first',
      of: f.number({ label: 'Weight', min: 0.0001, max: 1e6 }),
      max: MAX_PLACES,
      default: [50, 30, 20],
      when: { curve: 'custom' },
      help: 'One weight per paid place, such as 50, 30, 20. They need not add up to 100.',
    }),
    minimum: money('Minimum payout', 0, 1e9, {
      default: 0,
      help: 'Often the entry fee. 0 means no minimum. Rounded up to a whole rounding step.',
    }),
    increment: f.money({
      label: 'Round prizes to',
      min: 0.01,
      max: 1e6,
      default: 0.01,
      follows: {
        currency: { ...inCurrency().currency, JPY: { currency: 'JPY', min: 1, default: 1 } },
      },
      help: 'Every prize is a multiple of this amount.',
    }),
    ties: f.table({
      label: 'Ties',
      max: 50,
      default: [],
      help: 'Two finishers tied for 2nd share the prizes for 2nd and 3rd.',
      columns: {
        place: f.integer({ label: 'Tied for place', min: 1, max: MAX_PLACES }),
        finishers: f.integer({ label: 'Finishers tied', min: 2, max: MAX_TIED, default: 2 }),
      },
    }),
    belowMinimum: f.choice({
      label: 'When a prize falls below the minimum',
      default: 'lift',
      advanced: true,
      options: { lift: 'Lift it to the minimum', drop: 'Pay fewer places' },
    }),
    currency: currencyInput(),
  },
  outputs: {
    first: out('First prize'),
    last: out('Smallest prize'),
    paid: f.integer({ label: 'Finishers paid' }),
    total: out('Total paid out'),
    note: f.optional(f.text({ label: 'Note' })),
    payouts: f.table({
      label: 'Payouts',
      max: MAX_PLACES + MAX_TIED,
      columns: {
        place: f.text({ label: 'Place' }),
        payout: out('Payout'),
        share: f.percent({ label: 'Share of pool' }),
      },
    }),
    splits: f.table({
      label: 'Tied places',
      columns: {
        covered: f.text({ label: 'Places covered' }),
        finishers: f.integer({ label: 'Finishers' }),
        combined: out('Combined prize'),
        each: out('Each gets'),
      },
    }),
    schedule: f.hidden(
      f.table({
        label: 'Prize for each place before ties',
        max: MAX_PLACES,
        columns: { place: f.text({ label: 'Place' }), prize: out('Prize') },
      }),
    ),
  },
  chart: { type: 'bar', table: 'schedule', x: 'place', y: ['prize'], title: 'Prize by place' },
  compute: ({
    pool,
    places,
    curve,
    ratio,
    exponent,
    weights,
    minimum,
    increment,
    ties,
    belowMinimum,
    currency,
  }) => {
    const say = (c: number) => moneyText(c / 100, currency);
    const grain = currency === 'JPY' ? 100 : 1;
    const grainText = grain === 100 ? 'a whole number of yen' : 'in whole cents';
    for (const [v, k] of [
      [pool, 'pool'],
      [increment, 'increment'],
      [minimum, 'minimum'],
    ] as const)
      check(wholeCents(v) && cents(v) % grain === 0, `Enter an amount ${grainText}.`, k);
    const step = cents(increment);
    const all = cents(pool);
    check(all >= step, 'The rounding step is larger than the prize pool.', 'increment');
    if (all % step) {
      const lo = all - (all % step);
      check(
        false,
        `The pool is not a multiple of ${say(step)}. Use ${say(lo)} or ${say(lo + step)}, or a smaller rounding step.`,
        'pool',
      );
    }
    const units = all / step;
    const floor = Math.ceil(cents(minimum) / step);
    check(floor <= units, 'The minimum payout is larger than the prize pool.', 'minimum');

    if (curve === 'custom') {
      check(weights.length > 0, 'Give at least one weight.', 'weights');
      check(
        weights.every((w, i) => !i || w <= weights[i - 1]),
        'List weights from largest to smallest, so no place pays more than the one above it.',
        'weights',
      );
    }
    const weigh = (n: number) =>
      Array.from({ length: n }, (_, i) => {
        if (curve === 'linear') return n - i;
        if (curve === 'ratio') return (ratio / 100) ** i;
        if (curve === 'power') return (i + 1) ** -exponent;
        if (curve === 'custom') return weights[i];
        return 1;
      });

    if (curve === 'custom') places = weights.length;
    let n = places;
    if (belowMinimum === 'drop') {
      while (n > 1) {
        const w = weigh(n);
        if ((units * w[n - 1]) / sum(w) >= floor - 1e-9) break;
        n--;
      }
    } else
      check(
        floor * n <= units,
        `The pool covers at most ${plural(Math.floor(units / floor), 'prize')} of ${say(floor * step)}. Pay fewer places or lower the minimum.`,
        'minimum',
      );
    const prizes = apportion(units, withFloor(units, weigh(n), floor));

    const tied = new Map<number, number>();
    const sorted = ties.slice().sort((a, b) => a.place - b.place);
    sorted.forEach((t, i) => {
      const prev = sorted[i - 1];
      check(
        !prev || prev.place + prev.finishers <= t.place,
        `The ties for ${ordinal(prev?.place ?? 1)} and ${ordinal(t.place)} overlap. After ${prev?.finishers} finishers tie for ${ordinal(prev?.place ?? 1)}, the next place is ${ordinal((prev?.place ?? 0) + (prev?.finishers ?? 0))}.`,
        'ties',
      );
      tied.set(t.place, t.finishers);
    });

    const cash = (u: number) => (u * step) / 100;
    const payouts: { place: string; payout: number; share: number }[] = [];
    const splits: { covered: string; finishers: number; combined: number; each: number }[] = [];
    const notes: string[] = [];
    if (n < places)
      notes.push(`Only ${plural(n, 'place')} can be paid at or above the minimum on this curve.`);
    let uneven = false;
    let count = 0;
    let smallest = 0;
    for (let p = 1; p <= n; ) {
      const size = tied.get(p) ?? 1;
      const combined = sum(prizes.slice(p - 1, p - 1 + size));
      const each = Math.floor(combined / size);
      const extra = combined - each * size;
      if (size > 1 && combined > 0) {
        splits.push({
          covered: `${ordinal(p)}–${ordinal(p + size - 1)}`,
          finishers: size,
          combined: cash(combined),
          each: cash(each),
        });
        if (extra) uneven = true;
      }
      for (let j = 0; j < size; j++) {
        const u = each + (j < extra ? 1 : 0);
        if (u <= 0) continue;
        payouts.push({
          place: size > 1 ? `T${p}` : ordinal(p),
          payout: cash(u),
          share: (100 * u) / units,
        });
        count++;
        smallest = u;
      }
      p += size;
    }
    if (sorted.some((t) => t.place > n))
      notes.push('Ties below the last paid place share nothing.');
    const empty = prizes.filter((u) => u === 0).length;
    if (empty)
      notes.push(
        `${plural(empty, 'place')} round${empty === 1 ? 's' : ''} down to nothing. Set a minimum payout or a smaller rounding step to pay ${empty === 1 ? 'it' : 'them'}.`,
      );
    if (uneven)
      notes.push(
        `A tied prize does not divide evenly, so some tied finishers get ${say(step)} more.`,
      );
    return {
      first: payouts[0].payout,
      last: cash(smallest),
      paid: count,
      total: cash(sum(prizes)),
      note: notes.length ? notes.join(' ') : null,
      payouts,
      splits,
      schedule: prizes.map((u, i) => ({ place: ordinal(i + 1), prize: cash(u) })),
    };
  },
  checks: {
    'Payouts add up to the pool': (o, i) =>
      sum(o.payouts.map((p) => cents(p.payout))) === cents(i.pool) &&
      cents(o.total) === cents(i.pool),
    'Every payout is a multiple of the step': (o, i) =>
      o.payouts.every((p) => cents(p.payout) % cents(i.increment) === 0),
    'No place pays more than the one above': (o) =>
      o.schedule.every((v, k) => !k || v.prize <= o.schedule[k - 1].prize),
    'Prizes before ties meet the minimum': (o, i) =>
      o.schedule.every((v) => cents(v.prize) >= cents(i.minimum)),
  },
  probes: [
    { pool: 1e9, places: 200, increment: 0.01, curve: 'power', exponent: 5, ties: [] },
    { pool: 1e9, places: 200, increment: 0.01, ratio: 10, minimum: 1000, ties: [] },
    {
      pool: 999999.99,
      places: 200,
      increment: 0.01,
      minimum: 4000,
      belowMinimum: 'drop',
      ties: [{ place: 1, finishers: 100 }],
    },
    {
      pool: 1e9,
      places: 200,
      increment: 0.01,
      curve: 'linear',
      minimum: 0,
      ties: [{ place: 200, finishers: 100 }],
    },
    {
      pool: 1e8,
      curve: 'custom',
      weights: Array.from({ length: 200 }, (_, i) => 1e6 - i * 4999),
      minimum: 300000,
      belowMinimum: 'drop',
    },
  ],
  examples: [
    {
      title: 'Club poker night, eight paid',
      inputs: {
        pool: 5000,
        places: 8,
        curve: 'ratio',
        ratio: 65,
        minimum: 200,
        increment: 5,
        ties: [{ place: 4, finishers: 2 }],
      },
      outputs: {
        first: 1740,
        last: 200,
        paid: 8,
        total: 5000,
        schedule: [
          { prize: 1740 },
          { prize: 1130 },
          { prize: 735 },
          { prize: 480 },
          { prize: 310 },
          { prize: 205 },
          { prize: 200 },
          { prize: 200 },
        ],
        splits: [{ covered: '4th–5th', finishers: 2, combined: 790, each: 395 }],
      },
    },
    {
      title: 'Even steps to the cent',
      inputs: { pool: 100, places: 3, curve: 'linear' },
      outputs: { schedule: [{ prize: 50 }, { prize: 33.33 }, { prize: 16.67 }] },
    },
    {
      title: 'Power curve in whole dollars',
      inputs: { pool: 1000, places: 5, curve: 'power', exponent: 1.5, increment: 1 },
      outputs: {
        schedule: [{ prize: 568 }, { prize: 201 }, { prize: 109 }, { prize: 71 }, { prize: 51 }],
      },
    },
    {
      title: 'Three-way equal split',
      inputs: { pool: 100, places: 3, curve: 'equal' },
      outputs: { schedule: [{ prize: 33.34 }, { prize: 33.33 }, { prize: 33.33 }] },
    },
    {
      title: 'Own percentages with a tie on the bubble',
      inputs: {
        pool: 2000,
        curve: 'custom',
        weights: [50, 25, 15, 10],
        increment: 1,
        currency: 'EUR',
        ties: [{ place: 4, finishers: 2 }],
      },
      outputs: {
        first: 1000,
        last: 100,
        paid: 5,
        schedule: [{ prize: 1000 }, { prize: 500 }, { prize: 300 }, { prize: 200 }],
      },
    },
    {
      title: 'Fewer places to keep a minimum',
      inputs: {
        pool: 600,
        places: 6,
        curve: 'linear',
        minimum: 60,
        increment: 10,
        belowMinimum: 'drop',
      },
      outputs: {
        paid: 4,
        schedule: [{ prize: 240 }, { prize: 180 }, { prize: 120 }, { prize: 60 }],
      },
    },
    {
      title: 'Yen in steps of 100',
      inputs: { pool: 10000, places: 3, curve: 'linear', increment: 100, currency: 'JPY' },
      outputs: { schedule: [{ prize: 5000 }, { prize: 3300 }, { prize: 1700 }] },
    },
  ],
  refusals: [
    { inputs: { pool: 100, places: 3, minimum: 40 }, message: 'at most 2 prizes' },
    { inputs: { pool: 101, places: 3, increment: 5 }, message: 'not a multiple' },
    { inputs: { pool: 100, curve: 'custom', weights: [] }, message: 'at least one weight' },
    {
      inputs: {
        pool: 100,
        places: 4,
        ties: [
          { place: 1, finishers: 3 },
          { place: 3, finishers: 2 },
        ],
      },
      message: 'overlap',
    },
  ],
});
