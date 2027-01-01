import { Section, Table, type ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

const PRESETS = [
  [50, 30, 20],
  [50, 20, 30],
  [60, 20, 20],
  [70, 20, 10],
];

export default function View({ inputs, outputs: o, spec, set }: ViewProps) {
  return (
    <>
      <Summary spec={spec} outputs={o} hide={['wants', 'savings']} />
      <Split
        title="Where each month goes"
        parts={o.split.map((s: any) => [s.category, s.monthly])}
      />
      <Section title="Try another split">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px' }}>
          {PRESETS.map(([n, w, s]) => {
            const on =
              inputs.needsShare === n && inputs.wantsShare === w && inputs.savingsShare === s;
            return (
              <button
                key={`${n}-${w}-${s}`}
                type="button"
                className="fx-link"
                aria-pressed={on}
                style={on ? { fontWeight: 700, textDecoration: 'none' } : undefined}
                onClick={() => {
                  set('needsShare', n);
                  set('wantsShare', w);
                  set('savingsShare', s);
                }}
              >
                {`${n}/${w}/${s}`}
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Budget">
        <Table columns={spec.outputs.split.columns!} rows={o.split} />
      </Section>
    </>
  );
}
