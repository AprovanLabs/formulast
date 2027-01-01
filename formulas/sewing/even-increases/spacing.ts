export interface Plan {
  /** Plain stitches before the first change, when worked flat. */
  lead: number;
  /** Plain stitches before each following change. */
  gaps: number[];
  /** Plain stitches after the last change, when worked flat. */
  tail: number;
}

/**
 * Spreads `plain` stitches around `n` changes using whole-number arithmetic, so the
 * stitches always add up. In the round every change ends its share. Worked flat, every
 * change sits in the middle of its share.
 */
export function spread(plain: number, n: number, flat: boolean, grouped = false): Plan {
  const gaps: number[] = [];
  if (grouped) {
    // Longer gaps first, all together, for shorter instructions.
    const each = Math.floor(plain / n);
    const more = plain % n;
    if (!flat) {
      for (let i = 0; i < n; i++) gaps.push(i < more ? each + 1 : each);
      return { lead: 0, gaps, tail: 0 };
    }
    const end = more ? each + 1 : each;
    const rest = more ? more - 1 : 0;
    for (let i = 0; i < n - 1; i++) gaps.push(i < rest ? each + 1 : each);
    const lead = Math.ceil(end / 2);
    return { lead, gaps, tail: end - lead };
  }
  if (!flat) {
    const edge = (i: number) => Math.floor((2 * i * plain + n) / (2 * n));
    for (let i = 0; i < n; i++) gaps.push(edge(i + 1) - edge(i));
    return { lead: 0, gaps, tail: 0 };
  }
  const mid = (i: number) => Math.floor(((2 * i + 1) * plain + n) / (2 * n));
  for (let i = 1; i < n; i++) gaps.push(mid(i) - mid(i - 1));
  return { lead: mid(0), gaps, tail: plain - mid(n - 1) };
}

interface Run<T> {
  body: T[];
  times: number;
}

/** Folds consecutive repeats of one item, then of short cycles of items. */
function fold<T>(items: T[], key: (t: T) => string, longest: number): Run<T>[] {
  const keys = items.map(key);
  const out: Run<T>[] = [];
  let i = 0;
  while (i < items.length) {
    let bestLen = 1;
    let bestTimes = 1;
    for (let len = 1; len <= longest && i + 2 * len <= items.length; len++) {
      let times = 1;
      for (;;) {
        const at = i + times * len;
        if (at + len > items.length) break;
        let same = true;
        for (let j = 0; j < len; j++)
          if (keys[at + j] !== keys[i + j]) {
            same = false;
            break;
          }
        if (!same) break;
        times++;
      }
      if (times > 1 && times * len > bestTimes * bestLen) {
        bestLen = len;
        bestTimes = times;
      }
    }
    out.push({ body: items.slice(i, i + bestLen), times: bestTimes });
    i += bestLen * bestTimes;
  }
  return out;
}

const wrap = (body: string, times: number, open: string, close: string) =>
  times === 1 ? body : `${open}${body}${close} ${times} times`;

/** Writes a plan as one line of instructions, folding repeats. */
export function write(plan: Plan, flat: boolean, plain: (n: number) => string, change: string) {
  const words = plan.gaps.map((g) => (g ? `${plain(g)}, ${change}` : change));
  const inner = fold(words, (w) => w, 1).map((r) => wrap(r.body[0], r.times, '(', ')'));
  const parts = fold(inner, (w) => w, 4).map((r) => wrap(r.body.join(', '), r.times, '[', ']'));
  if (flat) {
    if (plan.lead) parts.unshift(plain(plan.lead), change);
    else parts.unshift(change);
    if (plan.tail) parts.push(plain(plan.tail));
  }
  return parts.join(', ');
}
