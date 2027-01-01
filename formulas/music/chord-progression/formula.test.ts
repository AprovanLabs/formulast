import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import { TYPES } from '../_shared/chords';
import formula from './formula';

it('round-trips every chord type through numerals and numbers', () => {
  const chords = TYPES.map((t) => `D${t.symbol}`).join(' ');
  const a = run(formula, { musicKey: 'C', from: 'chords', chords });
  for (const progression of [a.romanLine, a.numberLine])
    expect(run(formula, { musicKey: 'C', progression }).chordLine).toBe(a.chordLine);
});

it('round-trips chords on the seventh degree of a minor key', () => {
  const chords = [...TYPES.map((t) => `G#${t.symbol}`), 'G', 'Gm', 'G7', 'Gmaj7', 'Gsus4'].join(
    ' ',
  );
  const a = run(formula, { musicKey: 'Am', from: 'chords', chords });
  for (const progression of [a.romanLine, a.numberLine])
    expect(run(formula, { musicKey: 'Am', progression }).chordLine).toBe(a.chordLine);
});

it('tells minor signs from separators', () => {
  const read = (progression: string) => run(formula, { musicKey: 'C', progression }).chordLine;
  expect(read('1-4-5-1')).toBe('C F G C');
  expect(read('1-5')).toBe('C G');
  expect(read('I-V-vi-IV')).toBe('C G Am F');
  expect(read('6- 2-7b5 3-7/5')).toBe('Am Dm7♭5 Em7/G');
  expect(read('viiø65 V43 I64 V4/2/IV')).toBe('Bm7♭5/D G7/D C/G C7/B♭');
  const named = run(formula, { musicKey: 'C', from: 'chords', chords: 'C-7 F7-9 Bb-Eb' });
  expect(named.chordLine).toBe('Cm7 F7♭9 B♭ E♭');
});
