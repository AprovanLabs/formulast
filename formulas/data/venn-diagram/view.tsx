import type { Spec } from 'formulast';
import { Chart, Section, type ViewProps } from 'formulast/ui';
import { WithExport } from '../_shared/w3-charts-view';

const KEYS = ['a', 'b', 'c', 'd'];

/** Names each shape after the set the person entered. */
export default function View({ spec, outputs, inputs }: ViewProps) {
  const names: string[] = outputs.sets.map((s: { set: string }) => s.set);
  const columns: Record<string, Spec> = { ...spec.outputs.diagram.columns };
  names.forEach((label, i) => {
    columns[KEYS[i]] = { kind: 'boolean', label };
  });
  return (
    <WithExport
      spec={spec}
      outputs={outputs}
      inputs={inputs}
      fold={['membership']}
      chart={
        <Section>
          <Chart
            chart={{
              type: 'venn',
              table: 'diagram',
              sets: KEYS.slice(0, names.length),
              value: 'size',
            }}
            columns={columns}
            rows={outputs.diagram}
          />
        </Section>
      }
    />
  );
}
