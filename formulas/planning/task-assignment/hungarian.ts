/**
 * Minimum-cost assignment of every row to its own column, by the Hungarian method in its
 * shortest-augmenting-path form. Needs at least as many columns as rows.
 * Returns the column of each row.
 */
export function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const m = cost[0].length;
  const u = new Float64Array(n + 1);
  const v = new Float64Array(m + 1);
  const owner = new Int32Array(m + 1);
  const way = new Int32Array(m + 1);
  const low = new Float64Array(m + 1);
  const seen = new Uint8Array(m + 1);
  for (let i = 1; i <= n; i++) {
    owner[0] = i;
    let j0 = 0;
    low.fill(Infinity);
    seen.fill(0);
    do {
      seen[j0] = 1;
      const i0 = owner[j0];
      const row = cost[i0 - 1];
      const ui = u[i0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (seen[j]) continue;
        const cur = row[j - 1] - ui - v[j];
        if (cur < low[j]) {
          low[j] = cur;
          way[j] = j0;
        }
        if (low[j] < delta) {
          delta = low[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (seen[j]) {
          u[owner[j]] += delta;
          v[j] -= delta;
        } else low[j] -= delta;
      }
      j0 = j1;
    } while (owner[j0] !== 0);
    do {
      const j1 = way[j0];
      owner[j0] = owner[j1];
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (owner[j]) out[owner[j] - 1] = j - 1;
  return out;
}
