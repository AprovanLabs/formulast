import { weekday } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('always lands on a Sunday in the allowed window', () => {
  for (let year = 1583; year <= 4099; year += 7) {
    const r = run(formula, { year });
    expect(weekday(r.westernEaster)).toBe(6);
    expect(weekday(r.orthodoxEaster)).toBe(6);
    const md = r.westernEaster.slice(5);
    expect(md >= '03-22' && md <= '04-25').toBe(true);
  }
});
