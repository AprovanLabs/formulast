import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const t = (task: string, needs?: string) => ({ task, needs: needs ?? null });

describe('dependency order', () => {
  it('orders a single task', () => {
    const o = run(formula, { tasks: [t('only')] });
    expect(o.result).toBe('1 task in 1 stage');
    expect(o.sequence).toBe('only');
  });

  it('places a task after its latest prerequisite', () => {
    const o = run(formula, { tasks: [t('d', 'a, c'), t('c', 'b'), t('b', 'a'), t('a')] });
    expect(o.order.map((r: any) => [r.task, r.stage])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
      ['d', 4],
    ]);
  });

  it('breaks ties deterministically', () => {
    const tasks = [t('c', 'b'), t('b'), t('a')];
    expect(run(formula, { tasks }).sequence).toBe('b\na\nc');
    expect(run(formula, { tasks, tieBreak: 'input' }).sequence).toBe('b\nc\na');
    expect(run(formula, { tasks, tieBreak: 'alphabetical' }).sequence).toBe('a\nb\nc');
  });

  it('counts repeated prerequisites once and trims names', () => {
    const o = run(formula, { tasks: [t(' a '), t('b', 'a, a; a,')] });
    expect(o.order[1].needs).toBe('a');
  });

  it('reports a self-dependency', () => {
    const o = run(formula, { tasks: [t('a', 'a')] });
    expect(o.hasCycle).toBe(true);
    expect(o.cyclePaths).toEqual([['a', 'a']]);
    expect(o.order).toEqual([]);
  });

  it('reports one shortest cycle per group and skips tasks merely waiting', () => {
    const o = run(formula, {
      tasks: [t('w', 'a'), t('a', 'b'), t('b', 'c, a'), t('c', 'a'), t('x', 'y'), t('y', 'x')],
    });
    expect(o.cyclePaths).toEqual([
      ['a', 'b', 'a'],
      ['x', 'y', 'x'],
    ]);
    expect(o.cycles[0].tangled).toBe(3);
    expect(o.blocked).toHaveLength(6);
  });

  it('treats prototype names as ordinary tasks', () => {
    const o = run(formula, {
      tasks: [t('__proto__', 'constructor'), t('constructor', 'toString'), t('toString')],
    });
    expect(o.sequence).toBe('toString\nconstructor\n__proto__');
  });

  it('handles a long cycle', () => {
    const tasks = Array.from({ length: 300 }, (_, i) => t(`n${i}`, `n${(i + 1) % 300}`));
    expect(run(formula, { tasks }).cycles[0].length).toBe(300);
  });

  it('finds a shorter cycle that skips the first task of the group', () => {
    const o = run(formula, { tasks: [t('A', 'B'), t('B', 'C'), t('C', 'D'), t('D', 'A, C')] });
    expect(o.cyclePaths).toEqual([['C', 'D', 'C']]);
    expect(o.cycles[0].shortest).toBe(true);
  });

  it('says when the cycle search limit was reached', () => {
    const tasks = Array.from({ length: 300 }, (_, i) =>
      t(`n${i}`, [1, 2, 3, 4, 5].map((k) => `n${(i + k) % 300}`).join(',')),
    );
    const c = run(formula, { tasks }).cycles[0];
    expect(c.length).toBe(60);
    expect(c.shortest).toBe(false);
  });

  it('refuses unknown, duplicate, and malformed names', () => {
    expect(refusal(formula, { tasks: [t('a', 'A')] })).toContain('no row');
    expect(refusal(formula, { tasks: [t('a'), t(' a')] })).toContain('twice');
    expect(refusal(formula, { tasks: [t('a,b')] })).toContain('comma');
    expect(refusal(formula, { tasks: [t(' ')] })).toContain('no task name');
  });
});
