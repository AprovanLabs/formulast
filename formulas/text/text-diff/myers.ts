import { refuse } from 'formulast';

/** A run of the edit script: `same` kept items, or `del` removed and `ins` added. */
export type Run = { same: number; del: number; ins: number };

export type Budget = { left: number };

function push(out: Run[], same: number, del: number, ins: number) {
  if (same === 0 && del === 0 && ins === 0) return;
  const last = out[out.length - 1];
  if (last && (last.same === 0) === (same === 0)) {
    last.same += same;
    last.del += del;
    last.ins += ins;
  } else out.push({ same, del, ins });
}

/** Myers' O(ND) shortest edit script, as flat triples [same, del, ins]. */
function myers(a: Int32Array, b: Int32Array, budget: Budget): number[] {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return [0, n, m];
  const max = n + m;
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let done = -1;
  for (let d = 0; d <= max && done < 0; d++) {
    budget.left -= d + 1;
    if (budget.left < 0)
      refuse('These texts differ too much to compare in one run. Compare shorter parts.');
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])
          ? v[off + k + 1]
          : v[off + k - 1] + 1;
      let y = x - k;
      const x0 = x;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      budget.left -= (x - x0) >> 3;
      v[off + k] = x;
      if (x >= n && y >= m) {
        done = d;
        break;
      }
    }
    trace.push(v.slice(off - d, off + d + 1));
  }
  const back: number[] = [];
  let x = n;
  let y = m;
  for (let d = done; d > 0; d--) {
    const prev = trace[d - 1];
    const k = x - y;
    const base = d - 1;
    const down = k === -d || (k !== d && prev[base + k - 1] < prev[base + k + 1]);
    const pk = down ? k + 1 : k - 1;
    const px = prev[base + pk];
    const py = px - pk;
    const sx = down ? px : px + 1;
    back.push(x - sx, down ? 0 : 1, down ? 1 : 0);
    x = px;
    y = py;
  }
  const out = [x, 0, 0];
  for (let i = back.length - 3; i >= 0; i -= 3)
    out.push(0, back[i + 1], back[i + 2], back[i], 0, 0);
  return out;
}

/** The shortest edit script from `a` to `b`, whose items are ids below `ids`. */
export function diff(a: Int32Array, b: Int32Array, ids: number, budget: Budget): Run[] {
  const out: Run[] = [];
  let lo = 0;
  const least = Math.min(a.length, b.length);
  while (lo < least && a[lo] === b[lo]) lo++;
  let hi = 0;
  while (hi < least - lo && a[a.length - 1 - hi] === b[b.length - 1 - hi]) hi++;
  push(out, lo, 0, 0);
  const A = a.subarray(lo, a.length - hi);
  const B = b.subarray(lo, b.length - hi);
  const n = A.length;
  const m = B.length;
  if (!n || !m) push(out, 0, n, m);
  else {
    // Items found on one side only can never be kept, so leave them out of the search.
    const seen = new Uint8Array(ids);
    for (let i = 0; i < n; i++) seen[A[i]] = 1;
    for (let j = 0; j < m; j++) seen[B[j]] |= 2;
    let ca = 0;
    let cb = 0;
    for (let i = 0; i < n; i++) if (seen[A[i]] === 3) ca++;
    for (let j = 0; j < m; j++) if (seen[B[j]] === 3) cb++;
    if (ca === n && cb === m) {
      const t = myers(A, B, budget);
      for (let i = 0; i < t.length; i += 3) push(out, t[i], t[i + 1], t[i + 2]);
    } else if (!ca || !cb) push(out, 0, n, m);
    else {
      const fa = new Int32Array(ca);
      const ia = new Int32Array(ca);
      const fb = new Int32Array(cb);
      const ib = new Int32Array(cb);
      for (let i = 0, p = 0; i < n; i++)
        if (seen[A[i]] === 3) {
          fa[p] = A[i];
          ia[p++] = i;
        }
      for (let j = 0, q = 0; j < m; j++)
        if (seen[B[j]] === 3) {
          fb[q] = B[j];
          ib[q++] = j;
        }
      const t = myers(fa, fb, budget);
      let p = 0;
      let q = 0;
      let i = 0;
      let j = 0;
      for (let e = 0; e < t.length; e += 3) {
        let left = t[e];
        p += t[e + 1];
        q += t[e + 2];
        while (left > 0) {
          const ai = ia[p];
          const bj = ib[q];
          push(out, 0, ai - i, bj - j);
          let len = 1;
          while (len < left && ia[p + len] === ai + len && ib[q + len] === bj + len) len++;
          push(out, len, 0, 0);
          p += len;
          q += len;
          i = ai + len;
          j = bj + len;
          left -= len;
        }
      }
      push(out, 0, n - i, m - j);
    }
  }
  push(out, hi, 0, 0);
  return out;
}
