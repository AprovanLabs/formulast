import type { Chart, Row } from 'formulast';
import { Results, type ViewProps } from 'formulast/ui';

const cut = (t: string) => (t.length > 40 ? `${t.slice(0, 39)}…` : t);

/** The standard results, with chart axes named after the data and clusters in order. */
export default function View({ spec, outputs, inputs }: ViewProps) {
  const [across, up] = outputs.axes as string[];
  const table = spec.outputs.assignments;
  const columns = {
    ...table.columns!,
    x: { ...table.columns!.x, label: cut(across) },
    y: { ...table.columns!.y, label: cut(up || 'Value') },
  };
  const rows = (outputs.assignments as Row[])
    .slice()
    .sort((a, b) => (a.cluster as number) - (b.cluster as number))
    .map((r) => ({ ...r, cluster: `Cluster ${r.cluster}` }));
  const chart: Chart = {
    ...(spec.chart as Chart),
    table: 'plot',
    title: up ? `${cut(up)} against ${cut(across)}` : `Clusters along ${cut(across)}`,
  };
  const shown = {
    ...spec,
    chart,
    // A chart that never shows keeps the table of assignments folded.
    moreCharts: [...(spec.moreCharts ?? []), { ...chart, table: 'assignments', when: { plot: 0 } }],
    outputs: {
      ...spec.outputs,
      assignments: { ...table, columns },
      plot: {
        ...table,
        hidden: true,
        columns: { ...columns, cluster: { kind: 'text' as const, label: 'Cluster' } },
      },
    },
  };
  return <Results spec={shown} outputs={{ ...outputs, plot: rows }} inputs={inputs} />;
}
