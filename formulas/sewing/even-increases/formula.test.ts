import { evaluate, seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const COST: Record<string, [number, number]> = {
  m1: [0, 1],
  kfb: [1, 2],
  inc: [1, 2],
  k2tog: [2, 1],
  dec: [2, 1],
};

/** Reads instructions independently of the code that wrote them. */
function expand(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text[i];
    if (open === '(' || open === '[') {
      const end = text.indexOf(open === '(' ? ')' : ']', i);
      const m = /^ (\d+) times/.exec(text.slice(end + 1));
      if (end < 0 || !m) throw new Error(`Bad repeat in ${text}`);
      const body = expand(text.slice(i + 1, end));
      for (let t = 0; t < Number(m[1]); t++) out.push(...body);
      i = end + 1 + m[0].length;
    } else {
      const end = text.indexOf(',', i);
      const stop = end < 0 ? text.length : end;
      out.push(text.slice(i, stop));
      i = stop;
    }
    if (i < text.length) {
      if (text.slice(i, i + 2) !== ', ') throw new Error(`Bad separator in ${text}`);
      i += 2;
    }
  }
  return out;
}

function tally(text: string) {
  let used = 0;
  let made = 0;
  const gaps: number[] = [];
  let gap = 0;
  for (const step of expand(text)) {
    const m = /^(?:k|sc )([1-9]\d*)$/.exec(step);
    if (m) {
      used += Number(m[1]);
      made += Number(m[1]);
      gap += Number(m[1]);
    } else {
      const c = COST[step];
      if (!c) throw new Error(`Unknown step "${step}" in ${text}`);
      used += c[0];
      made += c[1];
      gaps.push(gap);
      gap = 0;
    }
  }
  return { used, made, gaps, tail: gap };
}

const modes = [
  { craft: 'knit', increase: 'between' },
  { craft: 'knit', increase: 'into' },
  { craft: 'crochet', increase: 'between' },
];

function verify(inputs: Record<string, any>) {
  const r = evaluate(formula, inputs, true);
  if (!r.ok) {
    if (r.fault) throw new Error(r.error);
    return false;
  }
  const text = r.outputs.instructions as string;
  const t = tally(text);
  if (t.used !== inputs.start || t.made !== inputs.target)
    throw new Error(`${JSON.stringify(inputs)} gave ${t.used} → ${t.made}: ${text}`);
  if (r.outputs.result !== inputs.target || t.gaps.length !== r.outputs.changes)
    throw new Error(`Counts disagree for ${text}`);
  const inner = inputs.shape === 'flat' ? t.gaps.slice(1) : t.gaps;
  if (inner.length && Math.max(...inner) - Math.min(...inner) > 1)
    throw new Error(`Uneven gaps in ${text}`);
  if (inputs.shape === 'flat') {
    const edge = inputs.edge ?? 0;
    const least = text.includes('m1') ? edge + 1 : edge;
    if (t.gaps[0] < least || t.tail < least) throw new Error(`Change too near an edge in ${text}`);
  }
  if (text.includes('m1') && inner.some((g) => g < 1)) throw new Error(`Doubled m1 in ${text}`);
  return true;
}

describe('even increases', () => {
  it('adds up for every small pair of counts', () => {
    let accepted = 0;
    for (const mode of modes)
      for (const shape of ['round', 'flat'])
        for (let start = 1; start <= 40; start++)
          for (let target = 1; target <= 60; target++)
            for (const order of ['spread', 'grouped'])
              if (verify({ ...mode, shape, start, target, order })) accepted++;
    expect(accepted).toBeGreaterThan(5000);
  });

  it('adds up for random larger counts and edge stitches', () => {
    const rnd = seeded(2027);
    const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
    let accepted = 0;
    for (let k = 0; k < 3000; k++) {
      const start = int(20, 2000);
      const target = Math.max(1, start + int(-200, 200));
      const shape = rnd() < 0.5 ? 'flat' : 'round';
      const mode = modes[int(0, 2)];
      if (
        verify({
          ...mode,
          shape,
          start,
          target,
          order: rnd() < 0.3 ? 'grouped' : 'spread',
          edge: shape === 'flat' ? int(0, 8) : 0,
        })
      )
        accepted++;
    }
    expect(accepted).toBeGreaterThan(2000);
  });

  it('keeps edge stitches when every other stitch changes', () => {
    expect(verify({ start: 14, target: 9, shape: 'flat', edge: 2 })).toBe(true);
    expect(run(formula, { start: 14, target: 9, shape: 'flat', edge: 2 }).instructions).toBe(
      'k2, k2tog, (k2tog) 4 times, k2',
    );
  });

  it('regroups instructions that would run very long', () => {
    const inputs = { start: 679, target: 877, shape: 'flat', craft: 'crochet' } as const;
    expect(verify(inputs)).toBe(true);
    const r = run(formula, inputs);
    expect(r.instructions.length).toBeLessThan(300);
    expect(r.note).toContain('grouped');
  });

  it('refuses impossible shaping', () => {
    expect(refusal(formula, { start: 10, target: 20, shape: 'flat' })).toContain('too many');
  });
});
