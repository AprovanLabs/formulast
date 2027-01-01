import { formatValue } from 'formulast';
import { Section, type ViewProps } from 'formulast/ui';
import { Bar, Stack, Summary } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec, inputs } = view;
  const c = spec.outputs.breakdown.columns!;
  return (
    <Summary view={view} hide={inputs.growth === 0 ? ['projected'] : []}>
      <Section title="MRR by plan">
        <Stack>
          {o.breakdown.map((r: any, i: number) => (
            <Bar
              key={i}
              label={r.plan}
              share={r.share / 100}
              value={`${formatValue(c.monthly, r.monthly)} (${formatValue(c.share, r.share)})`}
            />
          ))}
        </Stack>
      </Section>
    </Summary>
  );
}
