import { check, defineFormula, f } from 'formulast';
import { utf8 } from '../_shared/bytes';

const START = 0x811c9dc5 | 0;

function feed(h: number, b: number[]) {
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  return h;
}
function finish(h: number) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
const hash = (s: string) => finish(feed(START, utf8(s)));
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Method = 'ring' | 'rendezvous' | 'modulo';

/** Owner of each key before and after the change. `extra` is the node that joins or leaves. */
function assign(
  method: Method,
  names: string[],
  extra: number,
  joins: boolean,
  keys: string[],
  v: number,
): [number[], number[]] {
  const all = names.map((_, j) => j);
  const fewer = all.filter((j) => j !== extra);
  const [before, after] = joins ? [fewer, all] : [all, fewer];
  const hashes = keys.map(hash);
  if (method === 'modulo') {
    const pick = (ms: number[]) => hashes.map((x) => ms[x % ms.length]);
    return [pick(before), pick(after)];
  }
  const withIt: number[] = [];
  const without: number[] = [];
  if (method === 'rendezvous') {
    const seeds = names.map((n) => hash(n) | 0);
    for (const x of hashes) {
      let best = -1;
      let who = fewer[0];
      for (const j of fewer) {
        const s = finish(Math.imul(seeds[j] ^ x, 0x9e3779b1));
        if (s > best || (s === best && names[j] > names[who])) {
          best = s;
          who = j;
        }
      }
      const s = finish(Math.imul(seeds[extra] ^ x, 0x9e3779b1));
      without.push(who);
      withIt.push(s > best || (s === best && names[extra] > names[who]) ? extra : who);
    }
  } else {
    const ring: [number, number][] = [];
    for (const m of all) {
      const seed = feed(START, utf8(`${names[m]}#`));
      for (let i = 0; i < v; i++) ring.push([finish(feed(seed, utf8(String(i)))), m]);
    }
    ring.sort((a, b) => a[0] - b[0] || order(names[a[1]], names[b[1]]));
    const len = ring.length;
    // For each point, the first owner at or after it that is not the changing node.
    const skip = new Array<number>(len);
    let next = ring.find((p) => p[1] !== extra)![1];
    for (let i = len - 1; i >= 0; i--) {
      if (ring[i][1] !== extra) next = ring[i][1];
      skip[i] = next;
    }
    for (const x of hashes) {
      let lo = 0;
      let hi = len;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (ring[mid][0] < x) lo = mid + 1;
        else hi = mid;
      }
      if (lo === len) lo = 0;
      withIt.push(ring[lo][1]);
      without.push(skip[lo]);
    }
  }
  return joins ? [without, withIt] : [withIt, without];
}

const clean = (xs: string[], what: string, field: string) => {
  const out = xs.map((x) => x.trim()).filter(Boolean);
  check(out.length > 0, `Enter at least one ${what}.`, field);
  check(new Set(out).size === out.length, `Each ${what} must be different.`, field);
  return out;
};

export default defineFormula({
  title: 'Consistent hashing',
  summary: 'Assigns keys to nodes and counts how many move when a node joins or leaves.',
  about:
    'Consistent hashing spreads keys over servers so that adding or removing one server moves only about its fair share. A hash ring places each node at many points and gives a key to the next point clockwise; more virtual nodes even out the load. Rendezvous hashing gives each key to the node with the highest combined score. Plain modulo hashing is included for comparison and reshuffles most keys. Hashes are 32-bit FNV-1a with a final mixing step, so assignments illustrate the method and will differ from those of a particular product.',
  tags: [
    'consistent hashing',
    'hash ring',
    'rendezvous hashing',
    'sharding',
    'virtual nodes',
    'ketama',
    'load balancing',
    'system design',
    'how many keys move',
  ],
  equation:
    'ideal share moved when adding = 1 ÷ (n + 1)\nideal share moved when removing = 1 ÷ n\nring point = hash(node#i); rendezvous score = mix(hash(node), hash(key))',
  sources: [
    {
      title: 'Karger et al., Consistent Hashing and Random Trees (STOC 1997)',
      url: 'https://doi.org/10.1145/258533.258660',
    },
    {
      title: 'Thaler and Ravishankar, Using Name-Based Mappings to Increase Hit Rates (1998)',
      url: 'https://doi.org/10.1109/90.663936',
    },
  ],
  inputs: {
    nodes: f.list({
      label: 'Nodes',
      of: f.text({ label: 'Node', maxLength: 40 }),
      min: 1,
      max: 20,
    }),
    change: f.choice({
      label: 'Change',
      default: 'add',
      options: { add: 'Add a node', remove: 'Remove a node' },
    }),
    node: f.text({
      label: 'Node to add',
      maxLength: 40,
      follows: { change: { remove: { label: 'Node to remove' } } },
    }),
    method: f.choice<Method>({
      label: 'Method',
      default: 'ring',
      options: { ring: 'Hash ring', rendezvous: 'Rendezvous hashing', modulo: 'Modulo hashing' },
    }),
    source: f.choice({
      label: 'Keys',
      default: 'generated',
      options: { generated: 'Generated sample', own: 'My own keys' },
    }),
    sample: f.integer({
      label: 'Number of sample keys',
      min: 10,
      max: 2000,
      step: 100,
      default: 1000,
      when: { source: 'generated' },
      help: 'Keys are named user:1, user:2, and so on.',
    }),
    keys: f.list({
      label: 'Your keys',
      of: f.text({ label: 'Key', maxLength: 60 }),
      max: 200,
      default: [],
      when: { source: 'own' },
    }),
    vnodes: f.integer({
      label: 'Virtual nodes per node',
      min: 1,
      max: 200,
      default: 100,
      when: { method: 'ring' },
    }),
  },
  outputs: {
    movedShare: f.percent({ label: 'Share of keys moved', decimals: 1 }),
    moved: f.integer({ label: 'Keys moved' }),
    total: f.integer({ label: 'Keys' }),
    ideal: f.percent({ label: 'Ideal share moved', decimals: 1 }),
    imbalance: f.number({
      label: 'Busiest node after the change',
      unit: '× average',
      decimals: 2,
    }),
    load: f.table({
      label: 'Keys per node',
      columns: {
        name: f.text({ label: 'Node' }),
        before: f.optional(f.integer({ label: 'Before' })),
        after: f.optional(f.integer({ label: 'After' })),
      },
    }),
    assignments: f.table({
      label: 'Assignments (first 50)',
      columns: {
        item: f.text({ label: 'Key' }),
        before: f.text({ label: 'Before' }),
        after: f.text({ label: 'After' }),
      },
    }),
  },
  compute: (i) => {
    const names = clean(i.nodes, 'node', 'nodes');
    const target = i.node.trim();
    check(target, 'Enter the node that joins or leaves.', 'node');
    const n = names.length;
    const before = names.map((_, j) => j);
    let after: number[];
    let extra = n;
    if (i.change === 'add') {
      check(!names.includes(target), `“${target}” is already in the list.`, 'node');
      names.push(target);
      after = [...before, n];
    } else {
      const at = names.indexOf(target);
      check(at >= 0, `“${target}” is not in the list of nodes.`, 'node');
      check(n > 1, 'At least one node must remain.', 'nodes');
      after = before.filter((j) => j !== at);
      extra = at;
    }
    const keys =
      i.source === 'own'
        ? clean(i.keys, 'key', 'keys')
        : Array.from({ length: i.sample }, (_, j) => `user:${j + 1}`);
    const [a, b] = assign(i.method, names, extra, i.change === 'add', keys, i.vnodes);
    const ca = names.map(() => 0);
    const cb = names.map(() => 0);
    let moved = 0;
    for (let j = 0; j < keys.length; j++) {
      ca[a[j]]++;
      cb[b[j]]++;
      if (a[j] !== b[j]) moved++;
    }
    return {
      movedShare: (moved / keys.length) * 100,
      moved,
      total: keys.length,
      ideal: 100 / (i.change === 'add' ? n + 1 : n),
      imbalance: Math.max(...cb) / (keys.length / after.length),
      load: names.map((name, j) => ({
        name,
        before: j < n ? ca[j] : null,
        after: after.includes(j) ? cb[j] : null,
      })),
      assignments: keys
        .slice(0, 50)
        .map((item, j) => ({ item, before: names[a[j]], after: names[b[j]] })),
    };
  },
  examples: [
    {
      title: 'Adding a fifth cache node',
      inputs: { nodes: ['cache-a', 'cache-b', 'cache-c', 'cache-d'], node: 'cache-e' },
      outputs: {
        moved: 173,
        ideal: 20,
        load: [
          { before: 281, after: 231 },
          { before: 246, after: 207 },
          { before: 227, after: 190 },
          { before: 246, after: 199 },
          { before: null, after: 173 },
        ],
      },
    },
    {
      title: 'The same change with modulo hashing',
      inputs: {
        nodes: ['cache-a', 'cache-b', 'cache-c', 'cache-d'],
        node: 'cache-e',
        method: 'modulo',
      },
      outputs: { moved: 811, movedShare: 81.1 },
    },
    {
      title: 'Removing a node with rendezvous hashing',
      inputs: {
        nodes: ['cache-a', 'cache-b', 'cache-c', 'cache-d'],
        change: 'remove',
        node: 'cache-d',
        method: 'rendezvous',
      },
      outputs: {
        moved: 256,
        load: [{ after: 316 }, { after: 332 }, { after: 352 }, { before: 256, after: null }],
      },
    },
    {
      title: 'Your own keys on a small ring',
      inputs: {
        nodes: ['east', 'west', 'north'],
        change: 'remove',
        node: 'north',
        source: 'own',
        keys: ['alice', 'bob', 'carol', 'dave', 'erin', 'frank'],
        vnodes: 10,
      },
      outputs: {
        moved: 4,
        assignments: [
          { item: 'alice', before: 'north', after: 'east' },
          { item: 'bob', before: 'north', after: 'east' },
          { item: 'carol', before: 'east', after: 'east' },
          { item: 'dave', before: 'north', after: 'west' },
          { item: 'erin', before: 'west', after: 'west' },
          { item: 'frank', before: 'north', after: 'east' },
        ],
      },
    },
    {
      title: 'Your own keys with rendezvous hashing',
      inputs: {
        nodes: ['east', 'west', 'north'],
        change: 'remove',
        node: 'east',
        method: 'rendezvous',
        source: 'own',
        keys: ['alice', 'bob', 'carol', 'dave', 'erin', 'frank'],
      },
      outputs: {
        moved: 2,
        load: [{ before: 2, after: null }, { after: 3 }, { after: 3 }],
      },
    },
  ],
  refusals: [
    { inputs: { nodes: ['a', 'b'], change: 'remove', node: 'c' }, message: 'not in the list' },
    { inputs: { nodes: ['a'], change: 'remove', node: 'a' }, message: 'must remain' },
  ],
});
