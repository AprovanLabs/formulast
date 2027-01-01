import { formatValue } from 'formulast';
import { Section, type ViewProps } from 'formulast/ui';
import { Bar, Stack, Summary } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec, inputs } = view;
  const c = spec.outputs.breakdown.columns!;
  return (
    <Summary view={view} hide={inputs.base > 0 ? [] : ['total']}>
      <Section title="Commission by tier">
        <Stack>
          {o.breakdown.map((r: any) => (
            <Bar
              key={r.start}
              label={`${formatValue(c.rate, r.rate)} from ${formatValue(c.start, r.start)}`}
              value={formatValue(c.earned, r.earned)}
              share={o.commission > 0 ? r.earned / o.commission : 0}
            />
          ))}
        </Stack>
      </Section>
    </Summary>
  );
}
