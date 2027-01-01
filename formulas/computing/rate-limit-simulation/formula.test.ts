import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { type Algorithm, limiter } from './limits';

const custom = (algorithm: Algorithm, times: string, limit = 3, period = 10, more = {}) =>
  run(formula, { algorithm, times, limit, period, traffic: 'custom', ...more });
const verdicts = (r: any) => r.requests.map((q: any) => (q.ok ? 1 : 0)).join('');

it('refills the token bucket continuously', () => {
  const r = custom('bucket', '0 0 0 0 5 9 10', 2, 10);
  expect(verdicts(r)).toBe('1100101');
  expect(r.requests[2].retry).toBeCloseTo(5, 3);
  expect(r.requests[5].retry).toBeCloseTo(1, 3);
});

it('admits a steady stream at exactly the refill rate', () => {
  const r = run(formula, {
    limit: 3,
    period: 1,
    burst: 1,
    phases: [{ start: 0, length: 100, rate: 3 }],
  });
  expect(r.rejected).toBe(0);
});

it('expires sliding log entries after exactly one period', () => {
  expect(verdicts(custom('log', '0 1 2 9.99 10 10.5 11'))).toBe('1110101');
  expect(verdicts(custom('log', '0.1 0.2 0.3 0.4', 1, 0.1))).toBe('1111');
});

it('weights the previous window in the sliding counter', () => {
  // Five in the first minute; 15 s in, the estimate is 3.75, so one more fits.
  const r = custom('counter', '0 0 0 0 0 70 75 76 84', 5, 60);
  expect(verdicts(r)).toBe('111110101');
  expect(r.requests[5].retry).toBeCloseTo(2, 3);
});

it('reports a retry wait after which a request is admitted', () => {
  for (const a of ['bucket', 'fixed', 'log', 'counter'] as Algorithm[]) {
    const lim = limiter(a, { limit: 5, period: 10, burst: 3 });
    let t = 0;
    for (let k = 0; k < 400; k++) {
      t += ((k * 37) % 11) / 10;
      if (lim.offer(t)) continue;
      const w = lim.wait(t);
      expect(w).toBeGreaterThan(0);
      if (k % 5 === 0) {
        t += w + 1e-6;
        expect(lim.offer(t)).toBe(true);
      }
    }
  }
});

it('handles one request, ties, unsorted input, and clock times', () => {
  const r = custom('fixed', '42');
  expect(r.share).toBe(100);
  expect(r.firstDrop).toBeNull();
  expect(r.longestWait).toBeNull();
  expect(verdicts(custom('fixed', '5, 1, 1, 1'))).toBe('1110');
  expect(custom('fixed', '09:00:00\n09:00:01\n09:00:02\n09:00:03').firstDrop).toBe(32403);
});

it('repeats random arrivals for a seed', () => {
  const g = {
    limit: 50,
    period: 60,
    arrivals: 'random',
    seed: 3,
    phases: [{ start: 0, length: 2000, rate: 1 }],
  };
  const a = run(formula, g);
  expect(run(formula, g).offered).toBe(a.offered);
  expect(Math.abs(a.offered - 2000)).toBeLessThan(200);
});

it('refuses unusable traffic', () => {
  const c = { limit: 1, traffic: 'custom' };
  expect(refusal(formula, { ...c, times: ' , ' })).toContain('at least one');
  expect(refusal(formula, { ...c, times: '1 10:00' })).toContain('not both');
  expect(refusal(formula, { ...c, times: '-1' })).toContain('timestamp');
  expect(refusal(formula, { ...c, times: '0 1000000' })).toContain('seven days');
  expect(refusal(formula, { ...c, times: '1 '.repeat(5001) })).toContain('at most');
  expect(refusal(formula, { limit: 1, phases: [{ start: 0, length: 1, rate: 0.1 }] })).toContain(
    'no requests',
  );
});

it('keeps the bucket capacity in the comparison for every algorithm', () => {
  const inputs = formula.spec.examples[0].inputs as any;
  const first = run(formula, inputs).compare;
  expect(first[0].passed).toBe(178);
  for (const algorithm of ['fixed', 'log', 'counter'])
    expect(run(formula, { ...inputs, algorithm }).compare).toEqual(first);
});

it('shows the lowest allowance between samples', () => {
  const r = run(formula, {
    limit: 5,
    period: 1,
    algorithm: 'fixed',
    phases: [{ start: 0, length: 60, rate: 10 }],
  });
  expect(r.rejected).toBe(300);
  expect(r.allowance[0].left).toBe(5);
  expect(r.allowance.slice(1).every((p: any) => p.left === 0)).toBe(true);
  // Requests exactly on the first and last points still count.
  const ends = custom('fixed', '0 0 30 30 30', 3, 100);
  expect(ends.allowance[0].left).toBe(3);
  expect(ends.allowance[1].left).toBe(1);
  expect(ends.allowance.at(-1).left).toBe(0);
});

it('carries clock times past midnight', () => {
  const r = custom('log', '23:59:58 23:59:59 00:00:01 00:00:02', 2, 10);
  expect(verdicts(r)).toBe('1100');
  expect(r.firstDrop).toBe(86401);
  expect(verdicts(custom('log', '23:59:58 00:00:01 23:59:59 00:00:02', 2, 10))).toBe('1100');
  expect(verdicts(custom('log', '00:00:01 23:59:59 00:00:02', 2, 10))).toBe('110');
  expect(verdicts(custom('log', '09:00:02 09:00:00 09:00:01', 2, 10))).toBe('110');
  const days = Array.from({ length: 30 }, (_, k) => `${String((k * 8) % 24).padStart(2, '0')}:00`);
  expect(refusal(formula, { limit: 1, traffic: 'custom', times: days.join(' ') })).toContain(
    'seven days',
  );
});
