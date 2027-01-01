import { formatValue } from 'formulast';
import { Section, type ViewProps } from 'formulast/ui';
import { Bar, BLUE, INK, RUST, Stack, Summary } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, inputs: i, spec } = view;
  const rows: [string, number, boolean][] = [
    ['Revenue', i.revenue, true],
    ['Cost of goods sold', -i.cogs, false],
    ['Gross profit', o.gross, true],
    ['Operating expenses', -i.opex, false],
    ['Operating profit', o.operating, true],
    ['Interest and taxes', -(i.interest + i.taxes), false],
    ['Net profit', o.net, true],
  ];
  const top = Math.max(...rows.map((r) => Math.abs(r[1])));
  return (
    <Summary view={view} hide={['gross', 'operating', 'net']}>
      <Section title="From revenue to profit">
        <Stack>
          {rows
            .filter(([, v, keep]) => keep || v !== 0)
            .map(([label, v, keep]) => (
              <Bar
                key={label}
                label={label}
                value={formatValue(spec.outputs.net, v)}
                share={Math.abs(v) / top}
                color={!keep ? '#a1a1aa' : v < 0 ? RUST : label === 'Net profit' ? BLUE : INK}
              />
            ))}
        </Stack>
      </Section>
    </Summary>
  );
}
