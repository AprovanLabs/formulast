import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { diff } from './myers';

function lcs(a: ArrayLike<unknown>, b: ArrayLike<unknown>) {
  let row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const next = [0];
    for (let j = 1; j <= b.length; j++)
      next[j] = a[i - 1] === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return row[b.length];
}

const lines = (s: string) => s.match(/[^\n]*\n|[^\n]+$/g) ?? [];

/** A small strict applier for unified diffs. */
function apply(src: string, patch: string) {
  if (!patch) return src;
  const a = lines(src);
  const p = patch.split('\n').slice(2, -1);
  const out: string[] = [];
  let at = 0;
  for (let k = 0; k < p.length; ) {
    const h = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@$/.exec(p[k++])!;
    const na = h[2] === undefined ? 1 : Number(h[2]);
    const nb = h[4] === undefined ? 1 : Number(h[4]);
    const start = na ? Number(h[1]) - 1 : Number(h[1]);
    while (at < start) out.push(a[at++]);
    expect(out.length).toBe(nb ? Number(h[3]) - 1 : Number(h[3]));
    let ca = 0;
    let cb = 0;
    while (k < p.length && !p[k].startsWith('@@')) {
      const sign = p[k][0];
      let body = `${p[k++].slice(1)}\n`;
      if (p[k]?.startsWith('\\')) {
        body = body.slice(0, -1);
        k++;
      }
      if (sign !== '+') {
        expect(a[at++]).toBe(body);
        ca++;
      }
      if (sign !== '-') {
        out.push(body);
        cb++;
      }
    }
    expect([ca, cb]).toEqual([na, nb]);
  }
  return out.concat(a.slice(at)).join('');
}

describe('text diff', () => {
  const r = seeded(42);
  const int = (n: number) => Math.floor(r() * n);

  it('finds a shortest edit script', () => {
    for (let t = 0; t < 400; t++) {
      const k = 2 + int(8);
      const a = Int32Array.from({ length: int(25) }, () => int(k));
      const b = Int32Array.from({ length: int(25) }, () => int(k));
      let i = 0;
      let j = 0;
      let same = 0;
      for (const s of diff(a, b, k, { left: 1e6 })) {
        for (let q = 0; q < s.same; q++) expect(a[i + q]).toBe(b[j + q]);
        i += s.same + s.del;
        j += s.same + s.ins;
        same += s.same;
      }
      expect([i, j, same]).toEqual([a.length, b.length, lcs(a, b)]);
    }
  });

  it('writes patches that reproduce the changed text', () => {
    const gen = () => {
      const s = Array.from({ length: int(30) }, () => `${'abc'[int(3)]}${int(4)}\n`).join('');
      return int(3) ? s : s.slice(0, -1);
    };
    for (let t = 0; t < 150; t++) {
      const original = gen();
      const changed = t % 2 ? gen() : original.replace(/a/g, 'z');
      const o = run(formula, { original, changed, context: 1 + (t % 5) });
      expect(apply(original, o.patch)).toBe(changed);
      expect(o.unchanged).toBe(lcs(lines(original), lines(changed)));
    }
  });

  it('handles empty and identical texts', () => {
    expect(run(formula, { original: '', changed: '' }).similarity).toBe(100);
    expect(run(formula, { original: '', changed: 'x\n' }).patch).toContain('@@ -0,0 +1 @@\n+x\n');
    expect(run(formula, { original: 'x\n', changed: '' }).patch).toContain('@@ -1 +0,0 @@\n-x\n');
    expect(run(formula, { original: 'same', changed: 'same' }).patch).toBe('');
  });

  it('keeps an exact patch when ignoring whitespace or case', () => {
    const original = 'Hello   World\nfoo\n';
    const changed = 'hello world\nbar\n';
    for (const compareBy of ['line', 'word', 'character']) {
      const o = run(formula, {
        original,
        changed,
        compareBy,
        ignoreCase: true,
        ignoreWhitespace: true,
      });
      expect(apply(original, o.patch)).toBe(changed);
      expect(o.changes).toHaveLength(1);
    }
    const u = run(formula, {
      original: ' Été  chaud ',
      changed: 'été chaud',
      compareBy: 'character',
      ignoreCase: true,
      ignoreWhitespace: true,
    });
    expect(u.edits).toBe(0);
  });

  it('compares whole code points', () => {
    const o = run(formula, { original: 'a😀b', changed: 'a😃b', compareBy: 'character' });
    expect(o.spans).toEqual([[1, 3, 1, 3, 1, 1]]);
  });

  it('refuses work beyond the cap', () => {
    const gen = () => Array.from({ length: 3000 }, () => 'abcd'[int(4)]).join('');
    expect(refusal(formula, { original: gen(), changed: gen(), compareBy: 'character' })).toContain(
      'differ too much',
    );
  });
});

it('writes file names that git apply accepts', () => {
  const named = (fileName: string) => ({ original: 'a\n', changed: 'b\n', fileName });
  const head = (fileName: string) => run(formula, named(fileName)).patch.split('@@')[0];
  expect(head('./x')).toBe('--- a/x\n+++ b/x\n');
  expect(head('./src//./main.ts')).toBe('--- a/src/main.ts\n+++ b/src/main.ts\n');
  expect(head('.github/ci.yml')).toBe('--- a/.github/ci.yml\n+++ b/.github/ci.yml\n');
  for (const bad of ['.', './', 'src/', '/x', 'a/../b', '.git/config', 'a/.GIT/x'])
    expect(refusal(formula, named(bad))).toContain('file name');
});
