import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const score = (rolls: string) => run(formula, { rolls });

it('scores the tenth frame', () => {
  const nine = '- - '.repeat(9);
  expect(score(`${nine}X 7 /`).total).toBe(20);
  expect(score(`${nine}X X 4`).total).toBe(24);
  expect(score(`${nine}3 / X`).total).toBe(20);
  expect(score(`${nine}3 4`).status).toBe('Game over');
  expect(refusal(formula, { rolls: `${nine}3 4 5` })).toContain('already over');
  expect(refusal(formula, { rolls: `${nine}X /` })).toContain('spare');
  expect(refusal(formula, { rolls: `${nine}X 7 X` })).toContain('strike');
});

it('reads marks and pin counts alike', () => {
  expect(score('X 7/ -/ F3')).toEqual(score('10, 7, 3, 0, 10, 0, 3'));
});

it('bounds random games with the best possible finish', () => {
  const rand = seeded(7);
  for (let g = 0; g < 200; g++) {
    const rolls: number[] = [];
    let bound = 300;
    let last = 0;
    for (;;) {
      let standing = 10;
      const prev = rolls.length ? score(rolls.join(' ')) : null;
      if (prev) {
        const card = prev.frames[prev.frames.length - 1];
        const m: string = card.marks;
        const end = m[m.length - 1];
        if (/[0-9-]/.test(end) && (m.length === 1 || (m.length === 2 && m[0] === 'X')))
          standing = 10 - rolls[rolls.length - 1];
      }
      rolls.push(rand() < 0.4 ? standing : Math.floor(rand() * (standing + 1)));
      const r = score(rolls.join(' '));
      expect(r.total).toBeGreaterThanOrEqual(last);
      last = r.total;
      if (r.best === null) {
        expect(r.total).toBeLessThanOrEqual(bound);
        expect(r.frames.reduce((a: number, x: any) => a + x.points, 0)).toBe(r.total);
        break;
      }
      expect(r.best).toBeLessThanOrEqual(bound);
      bound = r.best;
    }
  }
});
