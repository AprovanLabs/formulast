import { formatValue } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';

interface Row {
  along: number;
  across: number;
  length: number;
  width: number;
  fromEnd: number;
  fromSide: number;
}

/** Outlines of a grid, thinned out when there are too many to draw. */
function lines(r: Row) {
  const W = r.along * r.length;
  const H = r.across * r.width;
  const sx = Math.ceil(r.along / 80);
  const sy = Math.ceil(r.across / 80);
  let d = '';
  for (let i = sx; i < r.along; i += sx) d += `M${r.fromEnd + i * r.length} ${r.fromSide}v${H}`;
  for (let j = sy; j < r.across; j += sy) d += `M${r.fromEnd} ${r.fromSide + j * r.width}h${W}`;
  return d;
}

/** Headline, a top view of the floor layout, and the remaining results. */
export function Plan({ outputs, spec, lead, note }: ViewProps & { lead: string; note?: string }) {
  const show = (k: string) => (
    <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>
  );
  const rows: Row[] = outputs.layout;
  const L: number = outputs.floorLength;
  const W: number = outputs.floorWidth;
  const pad = Math.max(L, W) * 0.01;
  const hidden = new Set([lead, 'floorLength', 'floorWidth', 'layout']);
  const rest = Object.keys(spec.outputs).filter((k) => !hidden.has(k) && outputs[k] !== null);
  const ink = {
    stroke: 'var(--ink)',
    strokeWidth: 1.25,
    vectorEffect: 'non-scaling-stroke' as const,
  };
  return (
    <>
      <Headline label={spec.outputs[lead].label} value={show(lead)} note={note} />
      <Section title="Top view of one layer">
        <svg
          viewBox={`${-pad} ${-pad} ${L + 2 * pad} ${W + 2 * pad}`}
          role="img"
          aria-label={`Top view: ${rows.map((r) => `${r.along} by ${r.across}`).join(' and ')}`}
          style={{ display: 'block', width: '100%', maxHeight: 280 }}
        >
          <rect
            width={L}
            height={W}
            style={{ fill: 'var(--wash)', stroke: 'var(--muted)' }}
            strokeWidth={1.5}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />
          {rows.map((r, i) => (
            <g key={i}>
              <rect
                x={r.fromEnd}
                y={r.fromSide}
                width={r.along * r.length}
                height={r.across * r.width}
                style={{ ...ink, fill: i ? 'var(--edge)' : 'var(--line)' }}
              />
              <path d={lines(r)} style={{ ...ink, fill: 'none' }} />
            </g>
          ))}
        </svg>
      </Section>
      <Figures
        items={rest.map((k) => ({
          label: spec.outputs[k].label,
          help: spec.outputs[k].help,
          value: show(k),
        }))}
      />
      <Section title={spec.outputs.layout.label}>
        <Table columns={spec.outputs.layout.columns!} rows={outputs.layout} />
      </Section>
    </>
  );
}
