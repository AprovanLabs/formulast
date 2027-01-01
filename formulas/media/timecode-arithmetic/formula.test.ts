import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { perDay, RATES, readTimecode, writeTimecode } from './timecode';

describe('timecode', () => {
  it('matches a minute-by-minute count across two hours', () => {
    for (const k of ['r2997df', 'r5994df', 'r11988df']) {
      const r = RATES[k][1];
      let n = 0;
      for (let m = 0; m < 120; m++) {
        const skip = m % 10 ? r.drop : 0;
        const p = (v: number) => String(v).padStart(2, '0');
        const head = `${p(Math.floor(m / 60))}:${p(m % 60)}`;
        const len = r.fps * 60 - skip;
        expect(writeTimecode(n, r)).toBe(`${head}:00;${p(skip)}`);
        expect(writeTimecode(n + len - 1, r)).toBe(`${head}:59;${p(r.fps - 1)}`);
        expect(readTimecode(`${head}:00;${p(skip)}`, r, 'x')).toBe(n);
        n += len;
      }
    }
  });

  it('round-trips every rate', () => {
    for (const [, r] of Object.values(RATES))
      for (let n = 0; n < perDay(r); n += 7919)
        expect(readTimecode(writeTimecode(n, r), r, 'x')).toBe(n);
  });

  it('counts 107,892 frames in a drop-frame hour', () => {
    expect(run(formula, { start: '107892' }).timecode).toBe('01:00:00;00');
  });

  it('wraps the clock position', () => {
    const over = run(formula, { start: '23:59:00:00', adjust: '2:00:00', rate: 'r24' });
    expect(over.timecode).toBe('24:01:00:00');
    expect(over.clock).toBe('00:01:00:00');
    const under = run(formula, { start: '0', adjust: '-24f', rate: 'r24' });
    expect(under.timecode).toBe('-00:00:01:00');
    expect(under.clock).toBe('23:59:59:00');
  });

  it('refuses malformed input', () => {
    expect(refusal(formula, { start: '1:00;00', rate: 'r25' })).toContain('semicolon');
    expect(refusal(formula, { start: '10', adjust: '+ -5' })).toContain('after each');
    expect(refusal(formula, { start: '10', adjust: '5 6' })).toContain('between values');
    expect(refusal(formula, { start: '00:61:00:00' })).toContain('below 60');
  });
});
