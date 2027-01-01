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
