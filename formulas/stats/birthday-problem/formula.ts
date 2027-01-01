import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Birthday problem',
  summary: 'Finds the chance that at least two people in a group share a birthday.',
  about:
    'Shared birthdays are likelier than intuition suggests because every pair counts: 23 people form 253 pairs. The calculation assumes all days are equally likely and independent. Real birthdays cluster a little, which raises the chance slightly. Change the number of possible days to apply the same math to hash collisions or random codes. Results are exact for ordinary group sizes, and a close series approximation takes over for very large ones.',
  tags: [
    'birthday paradox',
    'collision probability',
    'hash collision',
    'shared birthday',
    'probability',
    'paradox',
    'odds of sharing a birthday',
  ],
  equation:
    'P(shared) = 1 − d! ÷ ((d − n)! dⁿ)\npairs = n(n − 1) ÷ 2\nP(someone matches you) = 1 − (1 − 1/d)ⁿ⁻¹',
  inputs: {
    people: f.integer({ label: 'Number of people', min: 1, max: 100000 }),
    days: f.integer({ label: 'Possible birthdays', min: 2, max: 1e15, default: 365 }),
    target: f.percent({
      label: 'Find the group size for',
      min: 1,
      max: 99.9,
      default: 50,
      advanced: true,
    }),
  },
  outputs: {
    shared: f.percent({ label: 'Chance of a shared birthday', decimals: 2 }),
    matchesYou: f.percent({ label: 'Chance someone shares yours', decimals: 2 }),
    pairs: f.integer({ label: 'Pairs in the group' }),
    expectedPairs: f.number({ label: 'Expected matching pairs' }),
    needed: f.integer({ label: 'Group size for the target chance' }),
    curve: f.table({
      label: 'Chance by group size',
      columns: {
        size: f.integer({ label: 'People' }),
        chance: f.percent({ label: 'Chance of a match', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'size',
    y: ['chance'],
    title: 'Chance of a match by group size',
  },
  compute: ({ people, days, target }) => {
    // ln P(no match) among n people, from the series of Σ ln(1 − i/d).
    const approx = (n: number) => {
      const m = n - 1;
      const s1 = (m * n) / 2;
      const s2 = (s1 * (2 * m + 1)) / 3;
      return -(s1 / days + s2 / (2 * days * days) + (s1 * s1) / (3 * days ** 3));
    };
    const logNone = (n: number) => {
      if (n > days) return -Infinity;
      if (n > 20000) return approx(n);
      let s = 0;
      for (let i = 1; i < n; i++) s += Math.log1p(-i / days);
      return s;
    };
    check(
      people <= 20000 || people > days || people / days < 1e-3,
      'For groups over 20,000, use at least 1,000 times as many possible values.',
      'people',
    );
    const goal = Math.log1p(-target / 100);
    let needed = 1;
    if (days <= 2e7) {
      let s = 0;
      while (s > goal) s += Math.log1p(-needed++ / days);
    } else {
      needed = Math.ceil(0.5 + Math.sqrt(0.25 - 2 * goal * days));
      while (approx(needed) > goal) needed++;
      while (needed > 2 && approx(needed - 1) <= goal) needed--;
    }
    const pairs = (people * (people - 1)) / 2;
    // Draw the curve out to where a match is nearly certain.
    const end = Math.max(2, Math.min(days + 1, Math.ceil(Math.sqrt(14 * days)) + 1));
    const count = Math.min(60, end);
    const curve = [];
    let s = 0;
    let at = 1;
    for (let i = 0; i < count; i++) {
      const size = Math.round(1 + ((end - 1) * i) / (count - 1));
      if (end <= 20000) for (; at < size; at++) s += at < days ? Math.log1p(-at / days) : -Infinity;
      else s = approx(size);
      curve.push({ size, chance: -100 * Math.expm1(s) });
    }
    return {
      shared: -100 * Math.expm1(logNone(people)),
      matchesYou: -100 * Math.expm1((people - 1) * Math.log1p(-1 / days)),
      pairs,
      expectedPairs: pairs / days,
      needed,
      curve,
    };
  },
  examples: [
    {
      title: 'A class of 23',
      inputs: { people: 23 },
      outputs: {
        shared: 50.72972343,
        pairs: 253,
        needed: 23,
        matchesYou: 5.857132526,
      },
    },
    {
      title: 'A party of 50',
      inputs: { people: 50, target: 99 },
      outputs: { shared: 97.03735796, needed: 57, expectedPairs: 3.356164384 },
    },
    {
      title: 'Collisions in 32-bit hashes',
      inputs: { people: 10000, days: 4294967296 },
      outputs: { shared: 1.157288999, needed: 77164 },
    },
    {
      title: 'More people than days',
      inputs: { people: 8, days: 7 },
      outputs: { shared: 100 },
    },
    {
      title: 'A hundred 32-bit hashes',
      inputs: { people: 100, days: 4294967296 },
      outputs: { shared: 0.0001152511031 },
    },
  ],
});
