import { Results, Section, type ViewProps } from 'formulast/ui';
import { only } from '../_shared/w3-design-css';
import { sizeAt } from './fluid';

const CAP = 88;
const one = (v: number) => String(Math.round(v * 10) / 10);

export default function View({ inputs, outputs, live, spec }: ViewProps) {
  const span = { w0: inputs.minWidth, w1: inputs.maxWidth };
  const w = Number.isFinite(live.preview) ? live.preview : inputs.preview;
  const rows: any[] = outputs.scale;
  const cut = rows.some((r) => sizeAt(r.narrow, r.wide, span, w) > CAP);
  const table = spec.outputs.scale;
  const { slope: _s, intercept: _i, value: _v, ...columns } = table.columns!;
  const show = (keys: string[], chart = false) => (
    <Results spec={only(spec, keys, chart)} outputs={outputs} inputs={inputs} />
  );
  return (
    <>
      {show(['lead', 'largest', 'smallest', 'growth', 'zoom', 'curve'], true)}
      <Section title={`Specimen at ${Math.round(w)} px wide`}>
        <div>
          {rows.map((r, k) => {
            const size = sizeAt(r.narrow, r.wide, span, w);
            const body = inputs.mode === 'scale' && k === inputs.above;
            return (
              <div key={r.name} style={{ borderBottom: '1px solid var(--line)', padding: '8px 0' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0 12px',
                    fontSize: 12.5,
                    color: 'var(--muted)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <span style={{ fontFamily: 'var(--mono)', overflowWrap: 'anywhere' }}>
                    {r.name}
                  </span>
                  <b style={{ color: 'var(--ink)' }}>{one(size)} px</b>
                  <span>
                    {one(r.narrow)} → {one(r.wide)} px
                  </span>
                  {!r.safe && <span style={{ color: 'var(--bad)' }}>Over 2.5×, test zoom</span>}
                </div>
                <div
                  aria-hidden="true"
                  style={{
                    fontSize: Math.min(size, CAP),
                    lineHeight: 1.2,
                    fontWeight: size >= 24 ? 650 : 400,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {body
                    ? 'Body text that stays comfortable to read on any screen'
                    : 'Fluid type fits every screen'}
                </div>
              </div>
            );
          })}
        </div>
        {cut && (
          <p className="fx-muted" style={{ margin: '8px 0 0', fontSize: 13 }}>
            Sizes over {CAP} px are drawn at {CAP} px here.
          </p>
        )}
      </Section>
      {show(['css'])}
      <Results
        spec={{ ...only(spec, ['scale']), outputs: { scale: { ...table, columns } } }}
        outputs={outputs}
        inputs={inputs}
      />
    </>
  );
}
