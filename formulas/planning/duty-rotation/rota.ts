// Assigns people to duty slots: full coverage first, then even load, then variety and rest.

export interface Slot {
  turn: number;
  duty: number;
}

export interface Problem {
  slots: Slot[];
  turns: number;
  /** Weight of each duty. */
  weight: number[];
  /** Relative share of each person. */
  share: number[];
  /** can[p][t]: person p is available in turn t. */
  can: boolean[][];
  /** able[p][d]: person p may take duty d. */
  able: boolean[][];
}

const EPS = 1e-9;
/** Candidate moves the search may look at. */
const STEPS = 60000;

export function assign(pb: Problem) {
  const { slots, turns, weight, share, can, able } = pb;
  const P = share.length;
  const D = weight.length;
  const S = slots.length;
  const who = new Int32Array(S).fill(-1);
  const busy = new Int32Array(P * turns).fill(-1); // slot held by p in turn t
  const load = new Float64Array(P);
  const count = new Int32Array(P * D);
  const byTurn: number[][] = Array.from({ length: turns }, () => []);
  slots.forEach((s, i) => {
    byTurn[s.turn].push(i);
  });
  const fits = (p: number, i: number) => can[p][slots[i].turn] && able[p][slots[i].duty];
  const w = (i: number) => weight[slots[i].duty];
  const give = (p: number, i: number) => {
    who[i] = p;
    busy[p * turns + slots[i].turn] = i;
    load[p] += w(i);
    count[p * D + slots[i].duty]++;
  };
  const take = (i: number) => {
    const p = who[i];
    who[i] = -1;
    busy[p * turns + slots[i].turn] = -1;
    load[p] -= w(i);
    count[p * D + slots[i].duty]--;
  };

  // 1. Cover every slot that can be covered, turn by turn.
  for (let t = 0; t < turns; t++) {
    const seen = new Uint8Array(P);
    const augment = (i: number): boolean => {
      for (let p = 0; p < P; p++) {
        if (seen[p] || !fits(p, i)) continue;
        seen[p] = 1;
        const held = busy[p * turns + t];
        if (held >= 0) {
          take(held);
          if (!augment(held)) {
            give(p, held);
            continue;
          }
        }
        give(p, i);
        return true;
      }
      return false;
    };
    for (const i of byTurn[t]) {
      let best = -1;
      let low = Infinity;
      const d = slots[i].duty;
      for (let p = 0; p < P; p++) {
        if (busy[p * turns + t] >= 0 || !fits(p, i)) continue;
        const prev = t > 0 && busy[p * turns + t - 1] >= 0 ? 1 : 0;
        const score =
          ((load[p] + weight[d]) / share[p]) * 100 + count[p * D + d] / share[p] + prev * 0.5;
        if (score < low - EPS) {
          low = score;
          best = p;
        }
      }
      if (best >= 0) give(best, i);
      else {
        seen.fill(0);
        augment(i);
      }
    }
  }

  let total = 0;
  const perDuty = new Float64Array(D);
  for (let i = 0; i < S; i++)
    if (who[i] >= 0) {
      total += w(i);
      perDuty[slots[i].duty]++;
    }
  const shareSum = share.reduce((a, b) => a + b, 0);
  const target = share.map((s) => (total * s) / shareSum);
  // Imbalance of one person's load.
  const cost = (p: number, x: number) => ((x - target[p]) * (x - target[p])) / share[p];
  const imbalance = () => {
    let c = 0;
    for (let p = 0; p < P; p++) c += cost(p, load[p]);
    return c;
  };

  let steps = STEPS;
  const uniform = weight.every((x) => x === weight[0]);

  // 2. Even out total load along chains of hand-overs between people.
  let settled = false;
  if (uniform) {
    const u = weight[0];
    // A chain hands a slot from a giver to someone else. A taker already busy in that turn
    // passes their own slot on, until the chain ends at someone free.
    const takers = slots.map((_, i) =>
      share.flatMap((_, q) => (who[i] >= 0 && fits(q, i) ? [q] : [])),
    );
    const gain = new Float64Array(P);
    const up = new Int32Array(P); // slot each reached person takes
    const via = new Int32Array(S); // slot taken by the holder of a passed-on slot, or -1
    const seen = new Uint8Array(S);
    for (;;) {
      up.fill(-1);
      seen.fill(0);
      for (let p = 0; p < P; p++) gain[p] = cost(p, load[p]) - cost(p, load[p] - u);
      const mine: number[][] = share.map(() => []);
      for (let i = 0; i < S; i++) if (who[i] >= 0) mine[who[i]].push(i);
      // Flood from the best givers first, so the first chain to reach anyone is the best.
      const order = share.map((_, p) => p).sort((x, y) => gain[y] - gain[x] || x - y);
      for (const src of order) {
        if (up[src] >= 0) continue;
        const g = gain[src];
        const queue: number[] = [];
        const open = (p: number) => {
          for (const i of mine[p])
            if (!seen[i]) {
              seen[i] = 1;
              via[i] = -1;
              queue.push(i);
            }
        };
        open(src);
        for (let k = 0; k < queue.length; k++) {
          const i = queue[k];
          const t = slots[i].turn;
          steps -= takers[i].length * 0.25 + 1;
          for (const q of takers[i]) {
            if (q === who[i]) continue;
            const j = busy[q * turns + t];
            if (j >= 0) {
              if (!seen[j]) {
                seen[j] = 1;
                via[j] = i;
                queue.push(j);
              }
            } else if (up[q] < 0 && g > gain[q] + EPS) {
              gain[q] = g;
              up[q] = i;
              open(q);
            }
          }
        }
      }
      let end = -1;
      let most = 1e-7;
      for (let q = 0; q < P; q++) {
        if (up[q] < 0) continue;
        const net = gain[q] - (cost(q, load[q] + u) - cost(q, load[q]));
        if (net > most) {
          most = net;
          end = q;
        }
      }
      if (end < 0) {
        settled = true;
        break;
      }
      if (steps < 0) break;
      const moves: [number, number][] = [];
      let q = end;
      while (up[q] >= 0) {
        let i = up[q];
        moves.push([q, i]);
        while (via[i] >= 0) {
          moves.push([who[i], via[i]]);
          i = via[i];
        }
        q = who[i];
      }
      for (const [, i] of moves) take(i);
      for (const [p, i] of moves) give(p, i);
    }
  } else {
    for (let improved = true; improved && steps > 0; ) {
      improved = false;
      for (let i = 0; i < S && steps > 0; i++) {
        const p = who[i];
        if (p < 0) continue;
        const x = w(i);
        for (let q = 0; q < P; q++) {
          steps--;
          if (q === p || !fits(q, i)) continue;
          const j = busy[q * turns + slots[i].turn];
          if (j >= 0 && !fits(p, j)) continue;
          const y = j >= 0 ? w(j) : 0;
          if (x === y) continue;
          const delta =
            cost(p, load[p] - x + y) +
            cost(q, load[q] + x - y) -
            cost(p, load[p]) -
            cost(q, load[q]);
          if (delta < -1e-7) {
            take(i);
            if (j >= 0) {
              take(j);
              give(p, j);
            }
            give(q, i);
            improved = true;
            break;
          }
        }
      }
    }
  }

  // 3. Swap turns between people to mix duties and avoid back-to-back turns.
  const dutyTarget = new Float64Array(P * D);
  for (let d = 0; d < D; d++) {
    let sum = 0;
    for (let p = 0; p < P; p++) if (able[p][d]) sum += share[p];
    for (let p = 0; p < P; p++)
      if (able[p][d] && sum > 0) dutyTarget[p * D + d] = (perDuty[d] * share[p]) / sum;
  }
  const mix = (p: number, d: number, c: number) => {
    const e = c - dutyTarget[p * D + d];
    return (e * e) / share[p];
  };
  const held = (p: number, t: number) => (t >= 0 && t < turns && busy[p * turns + t] >= 0 ? 1 : 0);
  const near = (p: number, t: number) => held(p, t - 1) + held(p, t + 1);
  const local = (p: number, i: number) => mix(p, slots[i].duty, count[p * D + slots[i].duty]);
  const REST = 0.6;
  let budget = STEPS;
  for (let pass = 0; pass < 6 && budget > 0; pass++) {
    let improved = false;
    for (let i = 0; i < S && budget > 0; i++) {
      const p = who[i];
      if (p < 0) continue;
      const ti = slots[i].turn;
      const di = slots[i].duty;
      // Look at a window of later and earlier slots.
      for (let k = 1; k < Math.min(S, 40); k++) {
        const j = (i + k + pass * 13) % S;
        budget--;
        const q = who[j];
        if (q < 0 || q === p || w(i) !== w(j)) continue;
        const tj = slots[j].turn;
        const dj = slots[j].duty;
        if (ti !== tj && (held(q, ti) || held(p, tj))) continue;
        if (ti === tj && di === dj) continue;
        if (!fits(q, i) || !fits(p, j)) continue;
        const before =
          (di === dj ? 0 : local(p, i) + local(p, j) + local(q, i) + local(q, j)) +
          REST * (near(p, ti) + near(q, tj));
        take(i);
        take(j);
        give(q, i);
        give(p, j);
        const after =
          (di === dj ? 0 : local(p, i) + local(p, j) + local(q, i) + local(q, j)) +
          REST * (near(q, ti) + near(p, tj));
        if (after < before - 1e-7) {
          improved = true;
          break;
        }
        take(i);
        take(j);
        give(p, i);
        give(q, j);
      }
    }
    if (!improved) break;
  }

  return {
    who: Array.from(who),
    load: Array.from(load),
    target,
    count: Array.from(count),
    optimal: settled || imbalance() < 1e-7,
  };
}
