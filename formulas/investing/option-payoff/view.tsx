import { Chart, Section, Table, type ViewProps } from 'formulast/ui';
import { Summary } from '../_shared/view';

const leg = (kind: string, side: string, strike: number, premium: number) => ({
  kind,
  side,
  strike,
  premium,
  quantity: 1,
});
const PRESETS: [string, ReturnType<typeof leg>[]][] = [
  ['Long call', [leg('call', 'long', 100, 5)]],
  ['Long put', [leg('put', 'long', 100, 5)]],
  ['Bull call spread', [leg('call', 'long', 100, 6), leg('call', 'short', 110, 2)]],
  ['Bear put spread', [leg('put', 'long', 100, 6), leg('put', 'short', 90, 2)]],
  ['Straddle', [leg('call', 'long', 100, 5), leg('put', 'long', 100, 5)]],
  ['Covered call', [leg('stock', 'long', 0, 100), leg('call', 'short', 110, 3)]],
  [
    'Iron condor',
    [
      leg('put', 'long', 85, 1),
      leg('put', 'short', 90, 2.5),
      leg('call', 'short', 110, 2.5),
      leg('call', 'long', 115, 1),
    ],
  ],
];

export default function View(view: ViewProps) {
  const { outputs: o, spec, set } = view;
  const cols = spec.outputs.curve.columns!;
  return (
    <>
      <Summary view={view}>
        <Section title={spec.chart!.title}>
          <Chart chart={spec.chart!} columns={cols} rows={o.curve} />
        </Section>
      </Summary>
      <Section title="Load a sample strategy">
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 14 }}>
          {PRESETS.map(([name, legs]) => (
            <button
              key={name}
              type="button"
              className="fx-link"
              onClick={() => {
                set('legs', legs);
                set('target', 100);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </Section>
      <details className="fx-more">
        <summary>Show payoff table</summary>
        <Table columns={cols} rows={o.curve} />
      </details>
    </>
  );
}
