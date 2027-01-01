import { Section, type ViewProps } from 'formulast/ui';

export default function View({ outputs: o }: ViewProps) {
  return (
    <>
      <div>
        {o.steps.map((s: any) => (
          <div
            key={s.step}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 12,
              borderBottom: '1px solid #ececee',
              padding: '6px 0',
            }}
          >
            <span
              style={{
                flex: '0 0 10.5em',
                whiteSpace: 'nowrap',
                fontSize: 13,
                color: '#52525b',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {s.px.toFixed(1)} px · {Number(s.rem.toFixed(3))} rem
            </span>
            <span
              style={{
                fontSize: Math.min(s.px, 96),
                lineHeight: 1.15,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                minWidth: 0,
              }}
            >
              {s.step === 0 ? 'Body text' : 'Sphinx of black quartz'}
            </span>
          </div>
        ))}
      </div>
      <Section title="CSS variables">
        <pre style={{ margin: 0, fontSize: 13, whiteSpace: 'pre-wrap', userSelect: 'all' }}>
          {o.css}
        </pre>
      </Section>
    </>
  );
}
