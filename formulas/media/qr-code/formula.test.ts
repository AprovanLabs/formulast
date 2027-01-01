import { createHash } from 'node:crypto';
import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import {
  alignment,
  capacity,
  encode,
  formatBits,
  type Level,
  layoutOf,
  penalty,
  type Qr,
  reedSolomon,
  totalCodewords,
  versionBits,
} from './encode';
import formula from './formula';

const LEVELS: Level[] = ['L', 'M', 'Q', 'H'];
const make = (text: string, o: Parameters<typeof encode>[1]) => {
  const q = encode(text, o);
  if ('error' in q) throw new Error(q.error);
  return q as Qr;
};

// Matrices from an independent encoder (segno), as the start of a SHA-256 of the modules.
// Four alphanumeric characters avoid that encoder's extra padding byte on whole-byte streams.
const REFERENCE: [number, Level, number, string][] = [
  [1, 'L', 1, '2cc059ebc215'],
  [1, 'M', 3, '80d2724247f1'],
  [1, 'Q', 5, '2decadb57178'],
  [1, 'H', 7, '5002505853d2'],
  [2, 'L', 2, '3714c35c3a2f'],
  [2, 'M', 4, 'e5c7285d3889'],
  [2, 'Q', 6, '417203c42cef'],
  [2, 'H', 0, '00a65ccae268'],
  [5, 'L', 5, '9e0702b21b91'],
  [5, 'M', 7, 'df7dce879ed3'],
  [5, 'Q', 1, '9c1a52ed758f'],
  [5, 'H', 3, 'a677757a5146'],
  [6, 'L', 6, '98213c6faa4f'],
  [6, 'M', 0, 'a2b8f784cbe0'],
  [6, 'Q', 2, 'e2336ba58b6d'],
  [6, 'H', 4, 'b223a9fad334'],
  [7, 'L', 7, '1a5a410a4560'],
  [7, 'M', 1, 'c4998b097c0e'],
  [7, 'Q', 3, '863b070d486e'],
  [7, 'H', 5, '4105289b3810'],
  [10, 'L', 2, 'ab58389d8476'],
  [10, 'M', 4, 'bc2f5aff237f'],
  [10, 'Q', 6, '943ad66e8f55'],
  [10, 'H', 0, 'd91118fc22e9'],
  [14, 'L', 6, '297979116320'],
  [14, 'M', 0, '096bb518f309'],
  [14, 'Q', 2, '7ae31f9f8dd5'],
  [14, 'H', 4, '0a1e58e110c0'],
  [21, 'L', 5, 'a58c81d357c6'],
  [21, 'M', 7, 'b6346a587da4'],
  [21, 'Q', 1, 'feafbc6b898a'],
  [21, 'H', 3, '5a5a89d1fd0c'],
  [25, 'L', 1, '96b42cf43d92'],
  [25, 'M', 3, 'd4d3c9dcc0c9'],
  [25, 'Q', 5, 'f6e23ee6d09b'],
  [25, 'H', 7, 'ff3dda88a0eb'],
];

it('matches an independent encoder across versions, levels, and masks', () => {
  for (const [v, level, mask, hash] of REFERENCE) {
    const q = make(`T${String(v).padStart(2, '0')}${level}`, { level, minVersion: v, mask });
    const got = createHash('sha256').update(q.cells.join('')).digest('hex').slice(0, 12);
    expect(got, `${v}-${level}`).toBe(hash);
  }
});

it('draws HELLO WORLD at 1-Q with mask 4', () => {
  expect(run(formula, { text: 'HELLO WORLD', level: 'Q', mask: 4 }).matrix).toEqual([
    '111111100110001111111',
    '100000100100101000001',
    '101110101100001011101',
    '101110100010001011101',
    '101110101000001011101',
    '100000101111101000001',
    '111111101010101111111',
    '000000000010000000000',
    '010010101010110110100',
    '111101000010101111100',
    '100000111011100110101',
    '001001000001000111100',
    '110000111001111100111',
    '000000001000100101000',
    '111111100111101000001',
    '100000100111111111010',
    '101110101000011101101',
    '101110100000111001111',
    '101110100100110000100',
    '100000101001100011001',
    '111111100011001110011',
  ]);
});

it('computes published Reed-Solomon, format, and version words', () => {
  // ISO/IEC 18004 annex I, "01234567" at 1-M.
  const data = [16, 32, 12, 86, 97, 128, 236, 17, 236, 17, 236, 17, 236, 17, 236, 17];
  expect(reedSolomon(data, 10)).toEqual([165, 36, 212, 193, 237, 54, 199, 135, 44, 85]);
  expect(formatBits('L', 0)).toBe(0b111011111000100);
  expect(formatBits('M', 5)).toBe(0b100000011001110);
  expect(formatBits('H', 7)).toBe(0b000100000111011);
  expect(versionBits(7)).toBe(0x07c94);
  expect(versionBits(40)).toBe(0x28c69);
});

it('knows published capacities and alignment positions', () => {
  expect(totalCodewords(1)).toBe(26);
  expect(totalCodewords(40)).toBe(3706);
  expect(layoutOf(40, 'H')).toMatchObject({ data: 1276, blocks: 81, ecc: 30 });
  expect(capacity(40, 'L', 'numeric')).toBe(7089);
  expect(capacity(40, 'L', 'alphanumeric')).toBe(4296);
  expect(capacity(40, 'L', 'byte')).toBe(2953);
  expect(capacity(40, 'H', 'byte')).toBe(1273);
  expect(capacity(10, 'M', 'byte')).toBe(213);
  expect(alignment(7)).toEqual([6, 22, 38]);
  expect(alignment(32)).toEqual([6, 34, 60, 86, 112, 138]);
  expect(alignment(36)).toEqual([6, 24, 50, 76, 102, 128, 154]);
});

it('fills a version exactly and then moves up', () => {
  for (const level of LEVELS)
    for (const v of [1, 9, 10, 20]) {
      const n = capacity(v, level, 'byte');
      expect(make('a'.repeat(n), { level }).version).toBe(v);
      expect(make('a'.repeat(n + 1), { level }).version).toBe(v + 1);
    }
});

it('splits mixed text into cheaper segments', () => {
  const text = `see order ${'1234567890'.repeat(6)}`;
  const mixed = make(text, { level: 'M' });
  const plain = make(text, { level: 'M', mode: 'byte' });
  expect(mixed.modes).toEqual(['numeric', 'byte']);
  expect(mixed.version).toBeLessThan(plain.version);
});

it('adds the UTF-8 marker only when needed', () => {
  expect(make('plain', { level: 'M', eci: true }).eci).toBe(false);
  expect(make('🎉', { level: 'M', eci: true }).usedBits).toBe(12 + 12 + 32);
  expect(make(' ', { level: 'H' }).modes).toEqual(['alphanumeric']);
});

/** The same penalty rules, one module at a time. */
function slowPenalty(c: Uint8Array, n: number) {
  let score = 0;
  let dark = 0;
  const line = (at: (i: number) => number) => {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && at(i) === at(i - 1)) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    const get = (i: number) => (i < 0 || i >= n ? 0 : at(i));
    for (let i = 0; i + 7 <= n; i++) {
      if ([1, 0, 1, 1, 1, 0, 1].some((b, k) => get(i + k) !== b)) continue;
      const clear = (s: number) => [0, 1, 2, 3].every((k) => !get(s + k));
      if (clear(i - 4) || clear(i + 7)) score += 40;
    }
  };
  for (let y = 0; y < n; y++) {
    line((x) => c[y * n + x]);
    line((x) => c[x * n + y]);
    for (let x = 0; x < n; x++) {
      const b = c[y * n + x];
      dark += b;
      if (
        x &&
        y &&
        [c[y * n + x - 1], c[y * n + x - n], c[y * n + x - n - 1]].every((o) => o === b)
      )
        score += 3;
    }
  }
  return score + 10 * Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5 + 1e-9);
}

it('scores masks like a module-by-module count and picks the lowest', () => {
  const r = seeded(3);
  for (const v of [1, 4, 8, 12, 16, 25]) {
    const text = Array.from({ length: v * 8 }, () => String.fromCharCode(97 + r() * 26)).join('');
    const scores = [0, 1, 2, 3, 4, 5, 6, 7].map((mask) => {
      const q = make(text, { level: 'M', minVersion: v, mask });
      const p = penalty(q.cells, q.size);
      expect(p).toBe(slowPenalty(q.cells, q.size));
      return p;
    });
    expect(make(text, { level: 'M', minVersion: v }).mask).toBe(
      scores.indexOf(Math.min(...scores)),
    );
  }
  expect(penalty(new Uint8Array(441), 21)).toBe(slowPenalty(new Uint8Array(441), 21));
});

it('draws every dark module in the SVG path', () => {
  const o = run(formula, { text: 'https://example.com/a/b/c', margin: 2, scale: 5 });
  const d = /d="([^"]+)"/.exec(o.svg)![1];
  const n = o.modules;
  const grid = Array.from({ length: n }, () => new Array(n).fill('0'));
  let [x, y] = [0, 0];
  for (const [, op, a, b] of d.matchAll(/([Mmh])(-?\d+)(?: (-?\d+))?/g)) {
    if (op === 'M') [x, y] = [+a, +b];
    else if (op === 'm') [x, y] = [x + +a, y + +b];
    else for (let k = 0; k < +a; k++) grid[y][x++] = '1';
  }
  expect(grid.map((r) => r.join(''))).toEqual(o.matrix);
  expect(o.svg).toContain(`width="${(n + 4) * 5}"`);
  expect(o.warning).toContain('margin');
});

it('refuses what cannot be encoded', () => {
  expect(refusal(formula, { text: 'lower', mode: 'alphanumeric' })).toContain('capital');
  expect(refusal(formula, { text: 'é'.repeat(300), level: 'H' })).toContain('lower level');
  expect(refusal(formula, { text: 'a', color: 'red' })).toContain('hex color');
});
