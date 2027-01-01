import { Section, type ViewProps } from 'formulast/ui';
import { BLUE, INK, RUST, Summary, show, WASH } from '../_shared/view';

export default function View(view: ViewProps) {
  const o = view.outputs;
  const end = Math.max(o.operating, o.dpo, 1e-9);
  const rows: [string, string, number, number, string][] = [
    ['Inventory held', 'dio', 0, o.dio, INK],
    ['Waiting for customers to pay', 'dso', o.dio, o.operating, BLUE],
    ['Time before paying suppliers', 'dpo', 0, o.dpo, '#a1a1aa'],
    ['Cash gap', 'cycle', Math.min(o.dpo, o.operating), Math.max(o.dpo, o.operating), RUST],
  ];
  return (
    <Summary view={view} hide={['dio', 'dso', 'dpo']}>
      <Section title="Timeline from receiving stock">
        <div style={{ display: 'grid', gap: 12 }}>
          {rows.map(([label, k, a, b, color]) => (
            <div key={k} style={{ fontSize: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span>{label}</span>
                <span data-output={k} style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                  {show(view, k)}
                </span>
              </div>
              <div
                style={{ position: 'relative', background: WASH, height: 10, marginTop: 4 }}
                aria-hidden="true"
              >
                <div
                  style={{
                    position: 'absolute',
                    left: `${(a / end) * 100}%`,
                    width: `${((b - a) / end) * 100}%`,
                    height: '100%',
                    background: color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </Section>
    </Summary>
  );
}
