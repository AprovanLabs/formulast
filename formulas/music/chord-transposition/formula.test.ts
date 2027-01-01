import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const up = (chart: string) => run(formula, { chart, by: 'semitones', semitones: 2 });

it('reads common chart notation', () => {
  expect(up('G7(13) Cmaj7(9) C+7 G2').result).toBe('A7(13) Dmaj7(9) D+7 A2');
  expect(up('G7(b9,#11) (C7(b9)) C,G C-G').result).toBe('A7(♭9,♯11) (D7(♭9)) D,A D-A');
  expect(up('[G Am]Hello [N.C.]there').result).toBe('[A Bm]Hello [N.C.]there');
});

it('warns about chords left behind', () => {
  expect(up('C G\nAm F G7x').skipped).toContain('line 2 (G7x)');
  expect(up('C G\nAm F hold').skipped).toContain('line 2 (hold)');
  expect(up('[C]Hello\n[G7x]world').skipped).toContain('[G7x]');
});

it('leaves lyrics and section names alone', () => {
  const chart =
    '[Chorus]\n[Bridge]\n[C]Hi\nA man walks in\nAm I wrong\nDo Re Mi\nVerse 2\nBb\nA (spoken word)';
  expect(up(chart).skipped).toBeNull();
});
