import { formatValue } from 'formulast';
import { Results, Section, type ViewProps } from 'formulast/ui';

type Group = { group: string; monthly: number; share: number | null };

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const groups: Group[] = o.groups;
  const cols = spec.outputs.groups.columns!;
  const most = Math.max(0, ...groups.map((g) => g.monthly));
  const part = (pred: (k: string) => boolean) => ({
    ...spec,
    outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k]) => pred(k))),
  });
  const later = ['fundPlan', 'lines'];
  return (
    <>
      <Results
        spec={part((k) => k !== 'groups' && !later.includes(k))}
        outputs={o}
        inputs={inputs}
      />
      {groups.length > 0 && (
        <Section title="Where the money goes each month">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 14 }}>
            {groups.map((g) => (
              <li key={g.group} style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', gap: 8, marginBottom: 2 }}>
                  <span style={{ flex: 1 }}>{g.group}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatValue(cols.monthly, g.monthly)}
                  </span>
                  {g.share !== null && (
                    <span
                      className="fx-muted"
                      style={{ width: 56, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatValue(cols.share, g.share)}
                    </span>
                  )}
                </div>
                <div aria-hidden="true" style={{ height: 8, background: 'var(--wash)' }}>
                  <div
                    style={{
                      height: 8,
                      width: `${most ? (g.monthly / most) * 100 : 0}%`,
                      background: 'var(--brand)',
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
          {groups[0].share !== null && (
            <p className="fx-muted" style={{ margin: 0, fontSize: 13 }}>
              Percentages are shares of income.
            </p>
          )}
        </Section>
      )}
      <Results spec={part((k) => later.includes(k))} outputs={o} inputs={inputs} />
    </>
  );
}
