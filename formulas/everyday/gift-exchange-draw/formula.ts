import { check, defineFormula, f, refuse } from 'formulast';
import { random } from 'formulast/lib/random';
import { keyOf, maybeName, nameField, roster, someOf, tidy } from '../_shared/w2-groups-roster';
import {
  bottleneck,
  connected,
  fallbackDraw,
  type Graph,
  guidedDraw,
  loopsOf,
  matchAll,
  uniformDraw,
} from './draw';

const MAX = 60;
const TRIES = 16000;
const STEPS = 60000;

const groupsOf = (s: string) => s.split(',').map(keyOf).filter(Boolean);

const people = (names: string) => names.split(' ').map((name) => ({ name }));
const crowd = (n: number, size: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `P${i}`, group: `G${Math.floor(i / size)}` }));

export default defineFormula({
  title: 'Gift exchange draw',
  summary: 'Draws names for a Secret Santa so that everyone gives and receives one gift.',
  about:
    'Draws who gives to whom in a Secret Santa or other gift exchange. People who share a household or group never draw each other, and you can rule out any other pairing in one direction or both, such as last year’s draw. You can also forbid two people drawing each other, or ask for a single loop through everyone. The draw picks evenly among all valid outcomes. When the rules are very tight it falls back to a random search, which still obeys every rule but can favor some outcomes. If no draw is possible, it says which people are boxed in. Whoever runs the draw sees every pairing, and anyone with the same inputs and seed can reproduce it.',
  tags: [
    'secret santa',
    'secret santa generator',
    'draw names for gifts',
    'kris kringle',
    'who buys for whom',
    'gift exchange with exclusions',
    'secret santa with couples',
    'how to draw secret santa names',
    'name draw',
  ],
  caution:
    'Everyone’s pairing is visible to whoever runs this draw. Send each person only their own, and keep the seed and link private.',
  sources: [
    {
      title: 'P. Hall, On representatives of subsets (1935)',
      url: 'https://doi.org/10.1112/jlms/s1-10.37.26',
    },
  ],
  inputs: {
    people: f.table({
      label: 'Participants',
      min: 2,
      max: MAX,
      help: 'Optional: people in the same household or group won’t draw each other. Separate several groups with commas.',
      columns: { name: nameField('Name'), group: maybeName('Household or group') },
    }),
    exclusions: f.table({
      label: 'Exclusions',
      max: 200,
      default: [],
      help: 'One way stops only the giver drawing the recipient, as for last year’s pairings.',
      columns: {
        giver: nameField('Giver'),
        recipient: nameField('Can’t give to'),
        direction: f.choice({
          label: 'Applies',
          default: 'both',
          options: { both: 'Both ways', oneWay: 'One way' },
        }),
      },
    }),
    pattern: f.choice({
      label: 'Shape of the draw',
      default: 'noSwaps',
      options: {
        noSwaps: 'No two people swap gifts',
        oneLoop: 'One loop through everyone',
        any: 'Any, swaps allowed',
      },
    }),
    seed: f.seed(),
  },
  outputs: {
    gifts: f.integer({ label: 'Gifts to give' }),
    loops: f.integer({ label: 'Separate loops' }),
    swaps: f.optional(f.integer({ label: 'Pairs swapping gifts' })),
    draw: f.table({
      label: 'Draw',
      columns: { giver: f.text({ label: 'Giver' }), recipient: f.text({ label: 'Gives to' }) },
    }),
    chain: f.code({ label: 'Loops' }),
    evenOdds: f.hidden(f.boolean({ label: 'Every valid draw equally likely' })),
  },
  compute: ({ people, exclusions, pattern, seed }) => {
    const { names, find } = roster(
      people.map((p) => p.name),
      'people',
    );
    const n = names.length;
    check(
      n > 2 || pattern === 'any',
      'Two people can only swap gifts. Add someone or allow swaps.',
      'pattern',
    );
    const banned = new Uint8Array(n * n);
    const ban = (a: number, b: number) => {
      banned[a * n + b] = 1;
    };
    const groups = new Map<string, { label: string; members: number[] }>();
    people.forEach((p, i) => {
      ban(i, i);
      for (const raw of p.group.split(',')) {
        const k = keyOf(raw);
        if (!k) continue;
        const g = groups.get(k) ?? { label: tidy(raw), members: [] };
        groups.set(k, g);
        if (g.members.includes(i)) continue;
        for (const j of g.members) {
          ban(i, j);
          ban(j, i);
        }
        g.members.push(i);
      }
    });
    for (const g of groups.values())
      check(
        g.members.length * 2 <= n,
        `No draw is possible: ${g.members.length} of the ${n} people are in “${g.label}”, so some of them would have to draw each other.`,
        'people',
      );
    exclusions.forEach((e, i) => {
      const a = find(e.giver, 'exclusions', i + 1);
      const b = find(e.recipient, 'exclusions', i + 1);
      ban(a, b);
      if (e.direction === 'both') ban(b, a);
    });
    const allowed = (g: number, r: number) => !banned[g * n + r];
    const ids = names.map((_, i) => i);
    const to: Graph = ids.map((g) => ids.filter((r) => allowed(g, r)));
    for (const i of ids) {
      check(to[i].length, `No draw is possible: ${names[i]} has nobody left to give to.`);
      check(
        ids.some((g) => allowed(g, i)),
        `No draw is possible: nobody is allowed to give to ${names[i]}.`,
      );
    }
    const { giver, missing } = matchAll(to);
    if (missing >= 0) {
      const b = bottleneck(to, giver, missing);
      refuse(
        `No draw is possible: ${someOf(b.givers.map((i) => names[i]))} can only give to ${someOf(b.receivers.map((i) => names[i]))}, which is too few. ${exclusions.length ? 'Loosen an exclusion' : 'Split up a group'} for one of them.`,
      );
    }

    const loosen = exclusions.length ? 'Loosen an exclusion' : 'Split up a group';
    check(
      pattern !== 'oneLoop' || connected(to),
      `No draw is possible that links everyone in one loop: the rules split people into separate circles. ${loosen} or choose another shape.`,
      'pattern',
    );
    const rnd = random(seed);
    let give = uniformDraw(to, allowed, pattern, rnd, TRIES);
    const evenOdds = give !== null;
    if (!give && pattern === 'any') give = guidedDraw(to, allowed, rnd);
    if (!give) {
      const res = fallbackDraw(to, allowed, giver, pattern, rnd, STEPS);
      if (!res.give) {
        const what =
          pattern === 'oneLoop' ? 'links everyone in one loop' : 'avoids two people swapping gifts';
        const fix = `${loosen} or ${pattern === 'oneLoop' ? 'choose another shape' : 'allow swaps'}.`;
        refuse(
          res.exhausted
            ? `No draw is possible that ${what}. ${fix}`
            : `No draw that ${what} turned up within the search limit. ${fix}`,
          'pattern',
        );
      }
      give = res.give;
    }
    const result = give;
    const loops = loopsOf(result);
    return {
      gifts: n,
      loops: loops.length,
      swaps: pattern === 'any' ? loops.filter((l) => l.length === 2).length : null,
      draw: names.map((name, i) => ({ giver: name, recipient: names[result[i]] })),
      chain: loops.map((l) => [...l, l[0]].map((i) => names[i]).join(' → ')).join('\n'),
      evenOdds,
    };
  },
  checks: {
    'Everyone gives once and receives once': (o, i) =>
      o.draw.length === i.people.length &&
      new Set(o.draw.map((d) => d.giver)).size === i.people.length &&
      new Set(o.draw.map((d) => d.recipient)).size === i.people.length,
    'Nobody draws themselves or their group': (o, i) => {
      const g = new Map(i.people.map((p) => [keyOf(p.name), groupsOf(p.group)]));
      return o.draw.every((d) => {
        const [a, b] = [keyOf(d.giver), keyOf(d.recipient)];
        return a !== b && !g.get(a)!.some((x) => g.get(b)!.includes(x));
      });
    },
    'Exclusions hold': (o, i) => {
      const pairs = new Set(o.draw.map((d) => `${keyOf(d.giver)}\n${keyOf(d.recipient)}`));
      return i.exclusions.every((e) => {
        const [a, b] = [keyOf(e.giver), keyOf(e.recipient)];
        return !pairs.has(`${a}\n${b}`) && (e.direction === 'oneWay' || !pairs.has(`${b}\n${a}`));
      });
    },
    'The shape is respected': (o, i) => {
      const to = new Map(o.draw.map((d) => [d.giver, d.recipient]));
      if (i.pattern !== 'any' && o.draw.some((d) => to.get(d.recipient) === d.giver))
        return 'two people swap';
      if (i.pattern !== 'oneLoop') return true;
      let at = o.draw[0].giver;
      let k = 0;
      do {
        at = to.get(at)!;
        k++;
      } while (at !== o.draw[0].giver && k <= o.draw.length);
      return k === o.draw.length;
    },
  },
  probes: [
    {
      // Heavily overlapping groups can use up the whole search.
      people:
        'e,a,h,g e,h b,d d,a,f g,c,d g,e,d,a a,g d,g,a c,f,d g,e e,f,g c,e,h g,b,a,d c,f,e f,c,b,d c,b,f c,d g,e,c f,b,e,a d,e,f h,d h,b h,f,a,g d,b,f,a b,d,c,a f,a,c,b h,f,d e,b,c,f c,g,a,b c,g g,c,f,b d,f,h,c a,f,e b,h,d e,d,f e,d,g b,a b,f,a e,h,g,a a,e,d,c h,a,d a,e,h,c a,g,b,f d,h,e b,g d,f,h b,g,d b,a,h d,e,f c,h f,e,g,h g,a,d,e f,e,g b,a,f h,a,d,e c,f,g,a d,a'
          .split(' ')
          .map((group, i) => ({ name: `P${i}`, group })),
      exclusions: [],
      pattern: 'oneLoop',
    },
    { people: crowd(60, 1), exclusions: [] },
    { people: crowd(60, 6), exclusions: [], pattern: 'any' },
    { people: crowd(60, 20), exclusions: [], pattern: 'oneLoop' },
    { people: crowd(60, 30), exclusions: [], pattern: 'noSwaps' },
    {
      people: [26, 20, 14].flatMap((k, g) =>
        Array.from({ length: k }, (_, i) => ({ name: `G${g}P${i}`, group: `G${g}` })),
      ),
      exclusions: [],
      pattern: 'oneLoop',
    },
    {
      people: crowd(60, 1),
      exclusions: Array.from({ length: 200 }, (_, i) => ({
        giver: `P${i % 60}`,
        recipient: `P${(i * 7 + 1 + Math.floor(i / 60)) % 60}`,
      })),
      pattern: 'oneLoop',
    },
    {
      // Two separate triangles of allowed givers: no single loop exists.
      people: crowd(8, 1),
      exclusions: Array.from({ length: 16 }, (_, i) => ({
        giver: `P${i % 4}`,
        recipient: `P${4 + Math.floor(i / 4)}`,
      })),
      pattern: 'oneLoop',
    },
  ],
  examples: [
    {
      title: 'Family exchange across households',
      inputs: {
        people: [
          { name: 'Rosa', group: 'Garcia' },
          { name: 'Luis', group: 'Garcia' },
          { name: 'Mateo', group: 'Garcia' },
          { name: 'Hannah', group: 'Brooks' },
          { name: 'Theo', group: 'Brooks' },
          { name: 'Grace', group: 'Chen' },
          { name: 'Wei', group: 'Chen' },
          { name: 'Nora' },
        ],
        exclusions: [
          { giver: 'Nora', recipient: 'Rosa', direction: 'oneWay' },
          { giver: 'Mateo', recipient: 'Theo', direction: 'both' },
        ],
      },
      outputs: { gifts: 8 },
    },
    {
      title: 'Office team in one loop',
      inputs: { people: people('Amara Jonas Mei Kofi Elif Sam'), pattern: 'oneLoop', seed: 42 },
      outputs: { gifts: 6, loops: 1 },
    },
    {
      title: 'Only one draw fits',
      inputs: {
        people: people('Ana Ben Cy Dee'),
        exclusions: [
          { giver: 'Ana', recipient: 'Cy', direction: 'oneWay' },
          { giver: 'Ana', recipient: 'Dee', direction: 'oneWay' },
          { giver: 'Ben', recipient: 'Dee', direction: 'oneWay' },
          { giver: 'Ben', recipient: 'Ana', direction: 'oneWay' },
          { giver: 'Cy', recipient: 'Ana', direction: 'oneWay' },
        ],
      },
      outputs: {
        loops: 1,
        draw: [
          { giver: 'Ana', recipient: 'Ben' },
          { giver: 'Ben', recipient: 'Cy' },
          { giver: 'Cy', recipient: 'Dee' },
          { giver: 'Dee', recipient: 'Ana' },
        ],
        chain: 'Ana → Ben → Cy → Dee → Ana',
      },
    },
    {
      title: 'Two couples swapping across',
      inputs: {
        people: [
          { name: 'Ana', group: 'North' },
          { name: 'Ben', group: 'North' },
          { name: 'Cy', group: 'South' },
          { name: 'Dee', group: 'South' },
        ],
        exclusions: [
          { giver: 'Ana', recipient: 'Dee' },
          { giver: 'Ben', recipient: 'Cy' },
        ],
        pattern: 'any',
      },
      outputs: {
        loops: 2,
        swaps: 2,
        draw: [
          { recipient: 'Cy' },
          { recipient: 'Dee' },
          { recipient: 'Ana' },
          { recipient: 'Ben' },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        people: [{ name: 'Ana', group: 'Home' }, { name: 'Ben', group: 'Home' }, { name: 'Cy' }],
      },
      message: 'No draw is possible',
    },
    {
      inputs: {
        people: people('Ana Ben Cy Dee'),
        exclusions: [
          { giver: 'Ana', recipient: 'Dee' },
          { giver: 'Ben', recipient: 'Cy' },
          { giver: 'Ana', recipient: 'Ben' },
          { giver: 'Cy', recipient: 'Dee' },
        ],
      },
      message: 'avoids two people swapping',
    },
    {
      inputs: {
        people: people('Ana Ben Cy Dee'),
        exclusions: ['Ana', 'Ben'].flatMap((giver) =>
          ['Ana', 'Ben', 'Cy', 'Dee']
            .filter((r) => r !== giver && r !== 'Dee')
            .map((recipient) => ({ giver, recipient, direction: 'oneWay' as const })),
        ),
      },
      message: 'can only give to Dee',
    },
  ],
});
