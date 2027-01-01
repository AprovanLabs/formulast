import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const parts = (text: string, size: number, overlap = 0) =>
  run(formula, { text, size, overlap }).chunks.map((c: { content: string }) => c.content);

it('prefers paragraph, line, sentence, then word boundaries', () => {
  expect(parts('aaaa bbbb\n\ncccc', 12)).toEqual(['aaaa bbbb', 'cccc']);
  expect(parts('aaaa bbbb\ncccc', 12)).toEqual(['aaaa bbbb', 'cccc']);
  expect(parts('Go now. Then stop here', 14)).toEqual(['Go now.', 'Then stop here']);
  expect(parts('He said "stop." Then left', 18)).toEqual(['He said "stop."', 'Then left']);
  expect(parts('aaa bbb ccc', 8)).toEqual(['aaa bbb', 'ccc']);
  expect(parts('今日は晴れ。明日は雨。', 8)).toEqual(['今日は晴れ。', '明日は雨。']);
});

it('keeps inner whitespace and handles CRLF', () => {
  expect(parts('  ab\r\n\r\ncd ef  ', 6)).toEqual(['ab', 'cd ef']);
  expect(parts('ab\r\ncd', 10)).toEqual(['ab\r\ncd']);
});

it('counts code points and never splits a pair', () => {
  expect(parts('😀😀😀', 2)).toEqual(['😀😀', '😀']);
  expect(parts('a😀b', 1)).toEqual(['a', '😀', 'b']);
});

it('overlaps inside overlong words', () => {
  expect(parts('abcdefgh', 4, 2)).toEqual(['abcd', 'cdef', 'efgh']);
});

it('agrees with a sliding window over words', () => {
  const words = Array.from({ length: 23 }, (_, i) => `w${i}`);
  const o = run(formula, { text: words.join(' '), measure: 'words', size: 5, overlap: 2 });
  const want: string[] = [];
  for (let i = 0; ; i += 3) {
    want.push(words.slice(i, i + 5).join(' '));
    if (i + 5 >= words.length) break;
  }
  expect(o.chunks.map((c: { content: string }) => c.content)).toEqual(want);
});

it('holds its guarantees on random text', () => {
  const r = seeded(21);
  const bits = [
    'a',
    'word',
    'longerword',
    '.',
    '!',
    '?',
    ' ',
    ' ',
    ' ',
    '\n',
    '\n\n',
    '\r\n',
    '。',
    '😀',
    '"',
    '\t',
  ];
  for (let t = 0; t < 300; t++) {
    let text = 'x';
    for (let i = 0; i < 150; i++) text += bits[Math.floor(r() * bits.length)];
    const size = 2 + Math.floor(r() * 60);
    const overlap = Math.floor(r() * (Math.floor(size / 2) + 1));
    const measure = t % 3 ? 'characters' : 'words';
    const o = run(formula, { text, size, overlap, measure });
    const len = (s: string) =>
      measure === 'words' ? (s.match(/\S+/g) ?? []).length : [...s].length;
    let prev = { start: -1, end: 0 };
    for (const c of o.chunks) {
      expect(len(c.content)).toBe(c.length);
      expect(c.length).toBeLessThanOrEqual(size);
      expect(c.content).toBe(c.content.trim());
      expect(c.start).toBeGreaterThan(prev.start);
      expect(c.start < prev.end ? len(text.slice(c.start, prev.end)) : 0).toBe(c.shared);
      prev = c;
    }
  }
});

it('exports JSON and refuses too many chunks', () => {
  expect(JSON.parse(run(formula, { text: 'ab cd', size: 2, format: 'json' }).exported)).toEqual([
    'ab',
    'cd',
  ]);
  expect(refusal(formula, { text: 'a'.repeat(600), size: 1 })).toContain('500');
  expect(refusal(formula, { text: 'a '.repeat(600), size: 1 })).toContain('500');
});
