import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import sample from '../../fixtures/sample.txt';
import { f, leadOf, type Spec, specsOf } from '../core';
import type { AnyChart } from '../core/formula';
import { gridFromText } from './edit';
import { Chart, marksOf, type Row, ticks } from './pieces';
import { Results } from './widget';

const num = (label: string, more: Partial<Spec> = {}): Spec => ({ kind: 'number', label, ...more });
const columns = {
  x: num('X'),
  y: num('Y'),
  z: num('Z'),
  name: { kind: 'text', label: 'N' } as Spec,
};
const draw = (chart: object, rows: Row[], cols: Record<string, Spec> = columns) =>
  renderToStaticMarkup(
    <Chart
      chart={{ table: 't', x: 'x', y: ['y'], ...chart } as AnyChart}
      columns={cols}
      rows={rows}
    />,
  );
const texts = (html: string) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const count = (html: string, what: string) => html.split(what).length - 1;

describe('charts', () => {
  it('draws a dot for a value with gaps on both sides', () => {
    const rows = [
      { x: 1, y: 10, z: null },
      { x: 2, y: 12, z: 30 },
      { x: 3, y: 15, z: null },
    ];
    expect(count(draw({ type: 'line', y: ['y', 'z'] }, rows), '<circle')).toBe(1);
    expect(count(draw({ type: 'area', y: ['y', 'z'] }, rows), '<circle')).toBe(1);
    expect(count(draw({ type: 'line' }, rows), '<circle')).toBe(0);
  });

  it('tells ticks apart on a narrow range far from zero', () => {
    const rows = [50000, 50040, 50080, 50100].map((x, i) => ({ x, y: i }));
    for (const type of ['scatter', 'line', 'bar']) {
      const seen = texts(draw({ type }, rows)).filter((t) => t.startsWith('5'));
      expect(seen.length).toBeGreaterThan(2);
      expect(new Set(seen).size).toBe(seen.length);
    }
    for (const [vs, s] of [
      [[32400, 32410, 32420], num('T', { format: 'duration' })],
      [[1e16, 1.0001e16], num('Big')],
      [[1e-9, 1.001e-9], num('Small')],
      [[50000, 50025], num('M', { format: 'money' })],
    ] as [number[], Spec][])
      expect(new Set(marksOf(vs, s)).size).toBe(vs.length);
    expect(marksOf([0, 20000, 40000], num('X'))).toEqual(['0', '20k', '40k']);
    expect(marksOf([50000, 50025], num('X'))).toEqual(['50,000', '50,025']);
    expect(marksOf([0, 0.25, 0.5], num('X', { grouping: false, decimals: 0 }))).toEqual([
      '0.00',
      '0.25',
      '0.50',
    ]);
    expect(marksOf([5, 5], num('X'))).toEqual(['5', '5']);
  });

  it('keeps zero on the axis of an all-negative area chart', () => {
    const rows = [-20, -15, -10].map((y, x) => ({ x, y }));
    const seen = texts(draw({ type: 'area', xRange: [0, 100] }, rows));
    expect(seen).toContain('0');
    expect(texts(draw({ type: 'line', xRange: [50, 100] }, rows))).not.toContain('0');
  });

  it('pads a range of one rounding step', () => {
    expect(ticks(0, 10)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(ticks(3, 3)).toEqual([3, 3.25, 3.5, 3.75, 4]);
    for (const [a, b] of [
      [0.3, 0.1 + 0.2],
      [1e17, 1e17],
      [1e17, 1e17 + 16],
      [0, 5e-324],
      [-1.7e308, 1.7e308],
      [1e308, 1.7e308],
    ]) {
      const t = ticks(a, b);
      expect(t.length).toBeGreaterThan(1);
      expect(t.length).toBeLessThan(13);
      expect(t[0]).toBeLessThan(t[t.length - 1]);
    }
    const html = draw({ type: 'scatter' }, [
      { x: 1, y: 0.3 },
      { x: 2, y: 0.1 + 0.2 },
    ]);
    expect(count(html, '<circle')).toBe(2);
    expect(html).not.toContain('NaN');
  });

  it('names scatter points when most rows only carry the trend', () => {
    const rows: Row[] = Array.from({ length: 50 }, (_, x) => ({ x, y: null, z: x, name: null }));
    rows[3] = { x: 3, y: 4, z: 3, name: 'Alpha' };
    rows[9] = { x: 9, y: 8, z: 9, name: null };
    const seen = texts(draw({ type: 'scatter', trend: 'z', label: 'name' }, rows));
    expect(seen).toContain('Alpha');
    expect(seen).not.toContain('—');
  });

  it('honors decimals and a fixed range on heatmaps', () => {
    const heat = (chart: object, of: Spec) =>
      renderToStaticMarkup(
        <Chart
          chart={{ type: 'heatmap', table: 't', ...chart } as AnyChart}
          grid={{ columns: ['a', 'b'], rows: [[0.5, 1.2345]] }}
          spec={{ kind: 'grid', label: 'G', of }}
        />,
      );
    expect(texts(heat({}, num('V', { decimals: 2 })))).toEqual(
      expect.arrayContaining(['0.50', '1.23']),
    );
    const foot = heat({ center: 0, range: [-1, 3] }, num('V')).split('<figcaption>')[1];
    expect(foot).toMatch(/V: -1</);
    expect(foot).toMatch(/>3</);
  });
});

describe('reading and showing', () => {
  it('keeps the first row of pasted numbers without a header', () => {
    const free = f.grid({ label: 'G' }).spec;
    const old = { columns: ['A', 'B'], rows: [[1, 2]] };
    expect(gridFromText(free, '10\t12\n11\t\n9\tNA', old)).toEqual({
      columns: ['Column 1', 'Column 2'],
      rows: [
        [10, 12],
        [11, null],
        [9, 'NA'],
      ],
    });
    expect(gridFromText(free, '10,\n11,3', old)!.rows).toHaveLength(2);
    expect(gridFromText(free, 'Site,2026\nUS,3', old)!.columns).toEqual(['Site', '2026']);
    const years = { columns: ['2025', '2026'], rows: [] };
    expect(gridFromText(free, '2025,2026\n1,2', years)).toEqual({ ...years, rows: [[1, 2]] });
    expect(gridFromText(free, '1,2\n3,4', old, true)!.columns).toEqual(['1', '2']);
    const named = f.grid({ label: 'G', labels: true }).spec;
    expect(gridFromText(named, '1,2\n3,4', old)).toEqual({
      columns: ['Column 1', 'Column 2'],
      labels: ['1', '2'],
      rows: [
        [1, 2],
        [3, 4],
      ],
    });
  });

  it('hides empty text outputs', () => {
    const outputs = specsOf({
      lead: f.text({ label: 'Lead' }),
      n: f.number({ label: 'N' }),
      notes: f.text({ label: 'Notes', multiline: true }),
    });
    const out = { lead: '', n: 1, notes: '' };
    expect(leadOf({ outputs }, {}, out)).toBe('n');
    const html = renderToStaticMarkup(<Results spec={{ outputs } as any} outputs={out} />);
    expect(html).toContain('data-output="n"');
    expect(html).not.toContain('Notes');
  });

  it('imports text data in tests', () => {
    expect(sample).toBe('day,km\n"Mon",3.5\n');
  });
});
