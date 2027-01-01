import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { cidr, cover, place, readBlock, sizeFor } from './vlsm';

const one = (hosts: number, more = {}) => {
  const r = run(formula, { block: '10.0.0.0/8', needs: [{ name: 'A', hosts }], ...more });
  return { ...r.plan[0], ...r.capacity[0] };
};

it('picks the next size at each boundary', () => {
  expect(one(1).subnet).toBe('10.0.0.0/30');
  expect(one(254).subnet).toBe('10.0.0.0/24');
  expect(one(255).subnet).toBe('10.0.0.0/23');
  expect(one(11, { rule: 'cloud' }).subnet).toBe('10.0.0.0/28');
  expect(one(12, { rule: 'cloud' }).subnet).toBe('10.0.0.0/27');
  expect(one(2, { rule: 'links', growth: 50 }).subnet).toBe('10.0.0.0/31');
  expect(one(100, { growth: 10 }).needed).toBe(110);
  expect(sizeFor(2 ** 32, 'standard')).toBeNull();
});

it('keeps listed order on ties and tolerates odd names', () => {
  const r = run(formula, {
    block: '192.168.1.77/24',
    needs: [
      { name: '__proto__', hosts: 20 },
      { name: 'constructor', hosts: 25 },
      { name: 'constructor', hosts: 18 },
      { name: ' ', hosts: 30 },
    ],
  });
  expect(r.plan.map((p: any) => p.name)).toEqual([
    '__proto__',
    'constructor',
    'constructor',
    'Subnet 4',
  ]);
  expect(r.plan[0].subnet).toBe('192.168.1.0/27');
});

it('fills a block exactly and handles the top of the address space', () => {
  const r = run(formula, {
    block: '255.255.255.0/24',
    needs: [
      { name: 'A', hosts: 126 },
      { name: 'B', hosts: 126 },
    ],
  });
  expect(r.free).toBe(0);
  expect(r.open).toEqual([]);
  expect(r.plan[1].last).toBe('255.255.255.254');
});

it('merges overlapping blocks in use', () => {
  const r = run(formula, {
    block: '10.0.0.0/24',
    needs: [{ name: 'A', hosts: 60 }],
    reserved: ['10.0.0.0/25', '10.0.0.64/26', ''],
  });
  expect(r.plan[0].subnet).toBe('10.0.0.128/26');
  expect(r.free).toBe(64);
});

it('covers ranges with the fewest blocks', () => {
  const b = readBlock('10.0.0.0/24', 'x');
  expect(cover({ start: b.start + 5, size: 27 }).map(cidr)).toEqual([
    '10.0.0.5/32',
    '10.0.0.6/31',
    '10.0.0.8/29',
    '10.0.0.16/28',
  ]);
});

it('largest-first placement succeeds whenever brute force does', () => {
  const fits = (used: number[], sizes: number[]): boolean => {
    if (!sizes.length) return true;
    const [s, ...rest] = sizes;
    for (let a = 0; a < 16; a += s) {
      const span = Array.from({ length: s }, (_, k) => a + k);
      if (span.every((k) => !used.includes(k)) && fits([...used, ...span], rest)) return true;
    }
    return false;
  };
  for (let held = 0; held < 16; held += 3)
    for (const sizes of [
      [8, 4, 2, 1],
      [4, 4, 4, 2],
      [8, 2, 2, 2],
      [4, 4, 2, 2, 2],
    ]) {
      const got = place({ start: 0, size: 16 }, [{ start: held, size: 1 }], sizes);
      expect('starts' in got).toBe(fits([held], sizes));
    }
});

it('refuses bad input', () => {
  const needs = [{ name: 'A', hosts: 10 }];
  expect(refusal(formula, { block: '10.0.0.0', needs })).toContain('IPv4 block');
  expect(refusal(formula, { block: '10.0.0.256/8', needs })).toContain('0 and 255');
  expect(refusal(formula, { block: '10.0.0.0/33', needs })).toContain('0 and 32');
  expect(refusal(formula, { block: '10.0.0.0/24', needs, reserved: ['10.0.0.0/24'] })).toContain(
    'larger block',
  );
  expect(
    refusal(formula, {
      block: '0.0.0.0/0',
      growth: 1000,
      needs: [{ name: 'A', hosts: 1e9 }],
    }),
  ).toContain('IPv4 has');
});
