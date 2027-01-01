import type { Chart as ChartSpec, Grid, Spec, Value } from 'formulast';
import { Chart, Section, type ViewProps } from 'formulast/ui';
import { WithExport } from '../_shared/w3-charts-view';
import { type Plot, xText } from './model';

/** Draws the chart with the options chosen in the form, matching the SVG. */
export default function View({ spec, outputs, inputs }: ViewProps) {
  const g = outputs.plotted as Grid;
  const p = outputs.layout as Plot & { series: number; labeled: boolean };
  const keys = Array.from({ length: p.series }, (_, j) => `s${j}`);
  const columns: Record<string, Spec> = {
    x:
      p.axis === 'number' || p.axis === 'year'
        ? { kind: 'number', label: g.columns[0], ...(p.axis === 'year' ? { grouping: false } : {}) }
        : { kind: p.axis === 'date' ? 'date' : 'text', label: g.columns[0] },
    t: { kind: 'number', label: 'Trend' },
    l: { kind: 'text', label: 'Label' },
  };
  keys.forEach((k, j) => {
    columns[k] = { kind: 'number', label: g.columns[j + 1] };
  });
  const rows = g.rows.map((r) => {
    const row: Record<string, Value> = {
      x: p.axis === 'month' ? xText(r[0] as string, 'month') : r[0],
    };
    keys.forEach((k, j) => {
      row[k] = r[j + 1];
    });
    if (p.trend) row.t = p.trend[1] + p.trend[0] * (r[0] as number);
    if (p.labeled) row.l = r[p.series + 1];
    return row;
  });
  const chart: ChartSpec = {
    type: p.kind,
    table: 'plotted',
    x: 'x',
    y: keys,
    stacked: p.stacked,
    ...(p.scale !== 'auto' ? { scale: p.scale } : {}),
    ...(p.logX ? { xScale: 'log' as const } : {}),
    ...(p.stepped ? { curve: 'step' as const } : {}),
    ...(p.trend ? { trend: 't' } : {}),
    ...(p.labeled ? { label: 'l' } : {}),
    ...(p.target !== null ? { lines: [{ y: p.target, label: 'Target' }] } : {}),
  };
  return (
    <WithExport
      spec={spec}
      outputs={outputs}
      inputs={inputs}
      fold={['plotted']}
      chart={
        <Section title={inputs.title?.trim() || undefined}>
          <Chart chart={chart} columns={columns} rows={rows} />
        </Section>
      }
    />
  );
}
