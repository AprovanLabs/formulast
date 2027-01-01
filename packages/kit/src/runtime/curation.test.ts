import { describe, expect, it } from 'vitest';
import { f, type Specs, specsOf } from '../core';
import {
  byName,
  CATEGORIES,
  changedQuery,
  type Entry,
  popularFirst,
  previewOf,
  questionsOf,
  SUBJECTS,
  subjectOf,
  topicsOf,
  trialsOf,
} from './index';

const e = (id: string, category: string, title = id, tags: string[] = []): Entry => ({
  id,
  category,
  title,
  summary: '',
  tags,
  terms: '',
});

const spec = {
  inputs: specsOf({ value: f.number({ label: 'Value' }) }),
  outputs: specsOf({
    result: f.number({ label: 'Result', unit: 'kg' }),
    note: f.text({ label: 'Note' }),
  }),
  examples: [{ title: 'Ten', inputs: { value: 10 }, outputs: { result: 5 } }],
} as unknown as Specs;

describe('browsing', () => {
  it('puts every category in exactly one subject', () => {
    const all = SUBJECTS.flatMap((s) => s.categories);
    expect([...all].sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
    expect(subjectOf('nowhere').id).toBe('other');
  });

  it('fills picks from any catalog, mixing categories', () => {
    const list = [e('a1', 'math'), e('a2', 'math'), e('b1', 'finance'), e('c1', 'health')];
    const t = trialsOf(list, 3).map((p) => p.entry.id);
    expect(t).toEqual(['b1', 'c1', 'a1']);
    expect(questionsOf(list, 8, t).map((p) => p.entry.id)).toEqual(['a2']);
    expect(trialsOf([], 4)).toEqual([]);
    expect(popularFirst(list).map((x) => x.id)).toEqual(byName(list).map((x) => x.id));
  });

  it('previews short leading results only', () => {
    expect(previewOf(spec, { ok: true, outputs: { result: 5, note: 'x' } })).toEqual({
      example: 'Ten',
      label: 'Result',
      value: '5 kg',
    });
    const wordy = { ...spec, outputs: { note: spec.outputs.note } };
    expect(previewOf(wordy, { ok: true, outputs: { note: 'x'.repeat(40) } })).toBeUndefined();
    expect(previewOf(spec, { ok: false, error: 'no' })).toBeUndefined();
  });

  it('draws distinct topics from shared tags', () => {
    const list = Array.from({ length: 12 }, (_, i) =>
      e(`t${i}`, 'finance', `T${i}`, [
        'finance',
        'how do i',
        ...(i < 4 ? ['savings', 'nest egg'] : i < 8 ? ['apr'] : []),
      ]),
    );
    const topics = topicsOf(list);
    expect(topics.map((t) => t.title).sort()).toEqual(['APR', 'Nest egg']);
    expect(topics[0].ids.size).toBe(4);
    expect(topicsOf(list.slice(0, 5))).toEqual([]);
  });

  it('links only changed inputs', () => {
    expect(changedQuery(spec, { value: 10 })).toBe('');
    expect(changedQuery(spec, { value: 12 })).toBe('value=12');
  });
});
