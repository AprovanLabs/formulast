import { check, refuse } from 'formulast';

export interface Branch {
  name: string;
  parent: string | null;
  chance: number | null;
  value: number;
}

export interface Node {
  name: string;
  /** Unique label for drawing. */
  label: string;
  parent: number;
  kids: number[];
  /** Chance of this branch in [0, 1], or null for a choice. */
  p: number | null;
  /** Payoff on this branch alone. */
  own: number;
  /** Expected value from here on, this branch included. */
  worth: number;
  /** Index of the chosen child at a decision. */
  pick: number;
  tied: boolean;
  /** Payoff gathered before this node. */
  before: number;
  /** Chance of reaching this node under the chosen policy. */
  reach: number;
  on: boolean;
  depth: number;
}

const key = (t: string | null) => (t ?? '').trim().toLowerCase();
const node = (name: string, own = 0, p: number | null = null): Node => ({
  name,
  label: name,
  parent: -1,
  kids: [],
  p,
  own,
  worth: own,
  pick: -1,
  tied: false,
  before: 0,
  reach: 0,
  on: false,
  depth: 0,
});

export const kindOf = (nodes: Node[], i: number) =>
  !nodes[i].kids.length ? 'end' : nodes[nodes[i].kids[0]].p === null ? 'choice' : 'chance';

/** Builds and rolls back a tree. Returns nodes in depth-first order, root first. */
export function rollBack(rows: Branch[], sign: 1 | -1, rootName: string) {
  const nodes = rows.map((r, i) => {
    const name = r.name.trim();
    check(name, `Row ${i + 1} needs a name.`, 'branches');
    return node(name, r.value, r.chance === null ? null : r.chance / 100);
  });
  const named = new Map<string, number[]>();
  nodes.forEach((n, i) => {
    const k = key(n.name);
    const at = named.get(k);
    if (at) at.push(i);
    else named.set(k, [i]);
  });
  const tops: number[] = [];
  rows.forEach((r, i) => {
    const k = key(r.parent);
    if (!k) {
      tops.push(i);
      return;
    }
    const at = named.get(k);
    check(
      at,
      `Row ${i + 1} follows "${r.parent!.trim()}", but no branch has that name.`,
      'branches',
    );
    check(
      at.length === 1,
      `Several branches are named "${r.parent!.trim()}". Give each branch that others follow its own name.`,
      'branches',
    );
    check(at[0] !== i, `"${nodes[i].name}" can't follow itself.`, 'branches');
    nodes[i].parent = at[0];
    nodes[at[0]].kids.push(i);
  });
  check(tops.length, 'Leave "Follows" blank on the first branches of the tree.', 'branches');

  let root = tops[0];
  if (tops.length > 1 || !nodes[root].kids.length) {
    root = nodes.length;
    const top = node(rootName);
    top.kids = tops;
    for (const t of tops) nodes[t].parent = root;
    nodes.push(top);
  }

  const order: number[] = [];
  const stack = [root];
  while (stack.length) {
    const i = stack.pop()!;
    order.push(i);
    for (let k = nodes[i].kids.length - 1; k >= 0; k--) stack.push(nodes[i].kids[k]);
  }
  if (order.length < nodes.length) {
    const seen = new Set(order);
    const lost = nodes.find((_, i) => !seen.has(i))!;
    refuse(
      `"${lost.name}" sits in a loop of branches that never connects to the start.`,
      'branches',
    );
  }

  let scaled = false;
  let scale = 0;
  for (const n of nodes) scale += Math.abs(n.own);
  const eps = 1e-12 * scale;

  for (let o = order.length - 1; o >= 0; o--) {
    const i = order[o];
    const n = nodes[i];
    if (!n.kids.length) continue;
    const given = n.kids.filter((k) => nodes[k].p !== null).length;
    if (given) {
      check(
        given === n.kids.length,
        `Some branches after "${n.name}" have a chance and some don't. Give every outcome a chance, or leave all blank for a choice.`,
        'branches',
      );
      let total = 0;
      for (const k of n.kids) total += nodes[k].p!;
      check(
        Math.abs(total - 1) <= 0.005 + 1e-12,
        `The chances after "${n.name}" add up to ${Math.round(total * 1e4) / 100}%. They must total 100%.`,
        'branches',
      );
      if (Math.abs(total - 1) > 1e-12) scaled = true;
      for (const k of n.kids) {
        nodes[k].p = nodes[k].p! / total;
        n.worth += nodes[k].p! * nodes[k].worth;
      }
    } else {
      let best = n.kids[0];
      for (const k of n.kids) if (sign * (nodes[k].worth - nodes[best].worth) > 0) best = k;
      // The earliest of the tied branches wins.
      const ties = n.kids.filter((k) => Math.abs(nodes[k].worth - nodes[best].worth) <= eps);
      n.pick = ties[0];
      n.tied = ties.length > 1;
      n.worth += nodes[n.pick].worth;
    }
  }

  nodes[root].reach = 1;
  nodes[root].on = true;
  for (const i of order) {
    const n = nodes[i];
    for (const k of n.kids) {
      const c = nodes[k];
      c.before = n.before + n.own;
      c.depth = n.depth + 1;
      if (!n.on) continue;
      if (c.p === null) {
        c.on = k === n.pick;
        c.reach = c.on ? n.reach : 0;
      } else {
        c.on = c.p > 0;
        c.reach = n.reach * c.p;
      }
    }
  }

  // Repeated names get a number so each drawn node is distinct.
  const used = new Set<string>();
  const taken = new Set(nodes.map((n) => n.name));
  for (const i of order) {
    const n = nodes[i];
    if (used.has(n.name) || (i === rows.length && rows.some((r) => r.name.trim() === n.name))) {
      let m = 2;
      while (taken.has(`${n.name} (${m})`)) m++;
      n.label = `${n.name} (${m})`;
      taken.add(n.label);
    }
    used.add(n.label);
  }

  const place = new Map(order.map((i, k) => [i, k]));
  const out = order.map((i) => {
    const n = nodes[i];
    return {
      ...n,
      parent: n.parent < 0 ? -1 : place.get(n.parent)!,
      kids: n.kids.map((k) => place.get(k)!),
      pick: n.pick < 0 ? -1 : place.get(n.pick)!,
    };
  });
  return { nodes: out, scaled, eps };
}

/**
 * For a two-outcome chance node right under the leading choice, the chance of its first
 * outcome at which the best and second options tie.
 */
export function tipping(
  nodes: Node[],
  at: number,
  sign: 1 | -1,
): { outcome: string; chance: number } | null {
  const d = nodes[at];
  if (d.kids.length < 2 || d.pick < 0) return null;
  const a = nodes[d.pick];
  const others = d.kids.filter((k) => k !== d.pick).map((k) => nodes[k]);
  // Only when one side is a simple two-way gamble and the rest are fixed.
  const gamble = (n: Node) =>
    n.kids.length === 2 &&
    n.p === null &&
    nodes[n.kids[0]].p !== null &&
    n.kids.every((k) => !nodes[k].kids.length);
  const fixed = (n: Node) => !n.kids.length;
  const solve = (g: Node, rival: number) => {
    const [u, v] = g.kids.map((k) => g.own + nodes[k].worth);
    if (u === v) return null;
    const q = (rival - v) / (u - v);
    return q >= 0 && q <= 1 ? { outcome: nodes[g.kids[0]].name, chance: q } : null;
  };
  if (gamble(a) && others.every(fixed)) {
    const rival = sign * Math.max(...others.map((o) => sign * o.worth));
    return solve(a, rival);
  }
  if (others.length === 1 && fixed(a) && gamble(others[0])) return solve(others[0], a.worth);
  return null;
}
