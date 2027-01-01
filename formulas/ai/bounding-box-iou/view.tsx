import { formatValue } from 'formulast';
import { Headline, Note, Results, Section, type ViewProps } from 'formulast/ui';
import { area, type Box, cross, type Raw, toBox } from './boxes';

const INK = 'var(--ink, #111)';
const ACCENT = 'var(--brand, #2457c5)';
const BAD = 'var(--bad, #b42318)';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const T = (inputs.truth as Raw[]).map((r) => toBox(r, inputs.format));
  const P = (inputs.predicted as Raw[]).map((r) => toBox(r, inputs.format));
  const matches = outputs.matches as { target: number | null; ok: boolean }[];
  const all = [...T, ...P];
  const x0 = Math.min(...all.map((b) => b[0]));
  const y0 = Math.min(...all.map((b) => b[1]));
  const w = Math.max(...all.map((b) => b[2])) - x0;
  const h = Math.max(...all.map((b) => b[3])) - y0;
  const W = 560;
  const pad = 24;
  const s = Math.min((W - 2 * pad) / w, 260 / h);
  const H = Math.max(120, h * s + 2 * pad);
  const ox = (W - w * s) / 2;
  const oy = (H - h * s) / 2;
  const rect = (b: Box) => ({
    x: ox + (b[0] - x0) * s,
    y: oy + (b[1] - y0) * s,
    width: Math.max(1, (b[2] - b[0]) * s),
    height: Math.max(1, (b[3] - b[1]) * s),
  });
  const single = T.length === 1 && P.length === 1;
  const lead = outputs.lead as string;
  // A table first keeps the standard results from adding a second headline.
  const rest: typeof spec.outputs = { matches: spec.outputs.matches, ...spec.outputs };
  delete rest[lead];
  delete rest.lead;
  const swatch = (color: string, dash?: string) => (
    <svg width="22" height="10" aria-hidden="true" style={{ marginRight: 6 }}>
      <line x1="0" y1="5" x2="22" y2="5" stroke={color} strokeWidth="2" strokeDasharray={dash} />
    </svg>
  );
  return (
    <>
      <Headline
        label={spec.outputs[lead].label}
        value={<span data-output={lead}>{formatValue(spec.outputs[lead], outputs[lead])}</span>}
      />
      <Section title="Overlap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Ground-truth and predicted boxes drawn to scale"
          style={{
            width: '100%',
            maxWidth: 640,
            display: 'block',
            boxSizing: 'border-box',
            border: '1px solid var(--line, #e4e4e7)',
          }}
        >
          {P.map((p, j) => {
            const t = single ? 0 : matches[j].target === null ? -1 : matches[j].target! - 1;
            if (t < 0) return null;
            const c = cross(p, T[t]);
            return area(c) > 0 ? (
              <rect key={j} {...rect(c)} fill={ACCENT} fillOpacity={0.18} />
            ) : null;
          })}
          {T.map((b, j) => {
            const r = rect(b);
            return (
              <g key={j}>
                <rect {...r} fill="none" stroke={INK} strokeWidth={1.5} />
                {!single && (
                  <text x={r.x} y={r.y - 5} fontSize={13} fill={INK}>
                    T{j + 1}
                  </text>
                )}
              </g>
            );
          })}
          {P.map((b, j) => {
            const r = rect(b);
            const color = single || matches[j].ok ? ACCENT : BAD;
            return (
              <g key={j}>
                <rect {...r} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="6 4" />
                {!single && (
                  <text
                    x={r.x + r.width}
                    y={r.y + r.height + 14}
                    textAnchor="end"
                    fontSize={13}
                    fill={color}
                  >
                    P{j + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Note>
          <span style={{ whiteSpace: 'nowrap', marginRight: 16 }}>
            {swatch(INK)}
            Ground truth
          </span>
          <span style={{ whiteSpace: 'nowrap', marginRight: 16 }}>
            {swatch(ACCENT, '6 4')}
            {single ? 'Prediction' : 'Matched prediction'}
          </span>
          {!single && outputs.fp > 0 && (
            <span style={{ whiteSpace: 'nowrap' }}>
              {swatch(BAD, '6 4')}
              False detection
            </span>
          )}
        </Note>
      </Section>
      <Results spec={{ ...spec, outputs: rest, headline: undefined }} outputs={outputs} />
    </>
  );
}
