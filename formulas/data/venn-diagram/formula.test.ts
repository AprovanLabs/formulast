import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

describe('venn diagram', () => {
  it('matches brute force for every region of four sets', () => {
    const sets = [2, 3, 5, 7].map((k) =>
      Array.from({ length: 120 }, (_, i) => String(i + 1)).filter((v) => Number(v) % k === 0),
    );
    const o = run(formula, {
      count: 'four',
      itemsA: sets[0].join('\n'),
      itemsB: sets[1].join('\n'),
      itemsC: sets[2].join('\n'),
      itemsD: sets[3].join('\n'),
    });
    expect(o.regions).toHaveLength(15);
    const names = ['Set A', 'Set B', 'Set C', 'Set D'];
    for (const r of o.regions) {
      const want = names.map((n) => r.region.includes(n));
      const members = Array.from({ length: 120 }, (_, i) => String(i + 1)).filter((v) =>
        sets.every((s, i) => s.includes(v) === want[i]),
      );
      expect(r.size).toBe(members.length);
      expect((r.members ? r.members.split(', ') : []).sort()).toEqual(members.sort());
    }
  });

  it('handles disjoint and identical sets', () => {
    const apart = run(formula, { count: 'two', itemsA: 'a,b', itemsB: 'c' });
    expect([apart.inAll, apart.common, apart.similarity]).toEqual([0, null, 0]);
    const same = run(formula, { count: 'two', itemsA: 'a,b', itemsB: 'B, A' });
    expect(same.similarity).toBe(100);
    expect(same.common).toBe('a, b');
  });

  it('allows an empty set', () => {
    const o = run(formula, { count: 'three', itemsA: 'a', itemsB: ',', itemsC: ',' });
    expect(o.pairs[2].jaccard).toBeNull();
    expect(refusal(formula, { count: 'two', itemsA: ',', itemsB: ',' })).toContain(
      'Enter some items',
    );
  });

  it('keeps commas inside lines and odd names', () => {
    const o = run(formula, {
      count: 'two',
      nameA: '__proto__',
      nameB: 'constructor',
      itemsA: '__proto__\nSmith, J',
      itemsB: 'Smith, J\n__proto__\ntoString',
    });
    expect(o.common).toBe('__proto__; Smith, J');
    expect(o.membership).toContain('"Smith, J",1,1');
  });

  it('shortens long regions and caps the total', () => {
    const list = (k: number) => Array.from({ length: k }, (_, i) => `item${i}`).join('\n');
    const o = run(formula, { count: 'two', itemsA: list(500), itemsB: list(500) });
    expect(o.regions[0].members.length).toBeLessThan(1600);
    expect(o.regions[0].members).toMatch(/more\)$/);
    const lots = Array.from({ length: 1100 }, (_, i) => i).join('\n');
    expect(refusal(formula, { count: 'two', itemsA: lots, itemsB: lots })).toContain('2,000');
  });

  it('splits every list the same way', () => {
    const two = (itemsA: string, itemsB: string) => run(formula, { count: 'two', itemsA, itemsB });
    const names = two('Smith, John\nDoe, Jane', 'Smith, John');
    expect([names.inAll, names.distinct]).toEqual([1, 2]);
    expect(two('red, green,\nblue', 'red, blue').inAll).toBe(2);
    expect(two('red\ngreen', 'red, blue').inAll).toBe(1);
    expect(two('Smith, John', 'Smith, John\nDoe, Jane').inAll).toBe(1);
  });
});
