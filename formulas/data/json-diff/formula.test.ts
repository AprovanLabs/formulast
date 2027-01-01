import type { Json } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

// A strict applier written apart from the widget's own check.
function patch(doc: Json, ops: any[]): Json {
  let root: any = structuredClone(doc);
  const at = (p: string): [any, string] => {
    const ts = p
      .slice(1)
      .split('/')
      .map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));
    const last = ts.pop()!;
    let v = root;
    for (const t of ts) v = v[t];
    return [v, last];
  };
  const take = (p: string) => {
    const [v, k] = at(p);
    expect(Object.hasOwn(v, k)).toBe(true);
    if (Array.isArray(v)) return v.splice(Number(k), 1)[0];
    const old = v[k];
    delete v[k];
    return old;
  };
  const put = (p: string, x: any) => {
    if (p === '') {
      root = x;
      return;
    }
    const [v, k] = at(p);
    if (Array.isArray(v)) {
      expect(Number(k)).toBeLessThanOrEqual(v.length);
      v.splice(Number(k), 0, x);
    } else v[k] = x;
  };
  for (const o of structuredClone(ops)) {
    if (o.op === 'add') put(o.path, o.value);
    else if (o.op === 'remove') take(o.path);
    else if (o.op === 'move') put(o.path, take(o.from));
    else if (o.op === 'replace') {
      if (o.path !== '') take(o.path);
      put(o.path, o.value);
    } else throw new Error(o.op);
  }
  return root;
}

const go = (before: Json, after: Json, arrays = 'index', matchKey = 'id') => {
  const o = run(formula, { before, after, arrays, matchKey });
  expect(JSON.parse(o.patchText)).toEqual(o.patch);
  expect(patch(before, o.patch)).toEqual(after);
  return o;
};

it('ignores key order and reports no change', () => {
  const o = go({ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1 });
  expect([o.count, o.patch, o.moved]).toEqual([0, [], null]);
});

it('replaces the root and escapes pointers', () => {
  expect(go({ a: 1 }, [1]).patch).toEqual([{ op: 'replace', path: '', value: [1] }]);
  expect(go(1, 'x').changes[0]).toMatchObject({ pathBefore: '', pathAfter: '' });
  expect(go({}, { '': null, 'a~/b': 1 }).patch).toEqual([
    { op: 'add', path: '/', value: null },
    { op: 'add', path: '/a~0~1b', value: 1 },
  ]);
});

it('treats inherited names as ordinary keys', () => {
  expect(go({}, { toString: 1, constructor: 2 }).added).toBe(2);
  expect(go({ valueOf: 1 }, {}).removed).toBe(1);
});

it('compares arrays by position or by alignment', () => {
  expect(go([1, 2, 3], [0, 1, 2, 3]).count).toBe(4);
  expect(go([1, 2, 3], [0, 1, 2, 3], 'align').patch).toEqual([{ op: 'add', path: '/0', value: 0 }]);
  expect(go([1, 2, 3], [1]).changes.map((c: any) => c.pathBefore)).toEqual(['/1', '/2']);
  const o = go(['a', 'b', { x: 1 }, 'c'], ['b', { x: 2 }, 'c', 'd'], 'align');
  expect(o.changes[1]).toMatchObject({ change: 'changed', pathBefore: '/2/x', pathAfter: '/1/x' });
});

it('matches records by key', () => {
  const o = go(
    [
      { k: 'a', v: 1 },
      { k: 'b', v: 1 },
      { k: 'c', v: 1 },
    ],
    [
      { k: 'c', v: 2 },
      { k: 'a', v: 1 },
      { k: 'd', v: 1 },
    ],
    'key',
    'k',
  );
  expect([o.added, o.removed, o.changed, o.moved]).toEqual([1, 1, 1, 1]);
  expect(go([{ id: 1 }], [{ id: '1' }], 'key').count).toBe(2);
  const many = Array.from({ length: 60 }, (_, id) => ({ id, v: 0 }));
  const back = many.map((r) => ({ ...r, v: 1 })).reverse();
  expect(go(many, back, 'key').moved).toBe(59);
});

it('falls back with a note', () => {
  expect(go([{ id: 1 }, { id: 1 }], [{ id: 1 }], 'key').note).toContain('aligned instead');
  const a = Array.from({ length: 250 }, (_, i) => i);
  const b = a.map((i) => (i === 0 || i === 249 ? -1 : i));
  expect(go(a, b, 'align').note).toContain('too large to align');
});

it('round-trips random edits in every mode', () => {
  let s = 7;
  const r = (n: number) => {
    s = (s * 48271) % 2147483647;
    return s % n;
  };
  const gen = (d: number): Json => {
    const t = r(d > 2 ? 3 : 6);
    if (t === 0) return r(4);
    if (t === 1) return ['a', 'b', null][r(3)];
    if (t === 2) return r(2) === 0;
    if (t === 3) return Array.from({ length: r(6) }, () => gen(d + 1));
    if (t === 4) {
      const ids = [1, 2, 3, 4, 5, 6].filter(() => r(3) > 0).sort(() => r(3) - 1);
      return ids.map((id) => ({ id, v: gen(d + 1) }));
    }
    const o: Record<string, Json> = {};
    for (const k of ['x', 'y/z', '~']) if (r(3)) o[k] = gen(d + 1);
    return o;
  };
  for (let i = 0; i < 60; i++) {
    const a = { doc: gen(0), list: [gen(1), gen(1)] };
    const b = { doc: gen(0), list: [a.list[1], gen(1)] };
    for (const m of ['index', 'align', 'key']) go(a, b, m);
  }
});

it('truncates the table and refuses oversized patches', () => {
  const a = Array.from({ length: 400 }, () => 0);
  const o = go(
    a,
    a.map(() => 1),
  );
  expect([o.count, o.changes.length, o.patch.length]).toEqual([400, 300, 400]);
  const big = Array.from({ length: 1100 }, () => 0);
  expect(refusal(formula, { before: big, after: big.map(() => 1) })).toContain('differ too much');
});
