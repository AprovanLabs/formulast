import { formatValue } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const rows = o.comparison as { measure: string; current: number; next: number }[];
  const get = (m: string, k: 'current' | 'next') => rows.find((r) => r.measure === m)![k];
  const big = Math.max(get('Diameter (mm)', 'current'), get('Diameter (mm)', 'next'));
  const s = 180 / big;
  const ground = 200;
  const wheel = (k: 'current' | 'next', color: string, dash?: string) => {
    const r = (get('Diameter (mm)', k) / 2) * s;
    const rim = (get('Rim (mm)', k) / 2) * s;
    return (
      <g fill="none" stroke={color} strokeWidth={2} strokeDasharray={dash}>
        <circle cx={120} cy={ground - r} r={r} />
        <circle cx={120} cy={ground - r} r={rim} strokeWidth={1} />
      </g>
    );
  };
  const text = (k: string) => formatValue(spec.outputs[k], o[k]);
  return (
    <>
      <Headline
        label={spec.outputs.diameterChange.label}
        value={<span data-output="diameterChange">{text('diameterChange')}</span>}
        note={o.verdict}
      />
      <figure className="fx-chart">
        <svg
          viewBox="0 0 240 210"
          style={{ maxWidth: 280, margin: '0 auto' }}
          role="img"
          aria-label={`Outlines of ${inputs.original} and ${inputs.replacement} drawn to scale`}
        >
          <line x1={10} x2={230} y1={ground} y2={ground} stroke="#a1a1aa" />
          {wheel('current', '#18181b')}
          {wheel('next', '#2563a8', '6 4')}
        </svg>
        <figcaption style={{ justifyContent: 'center' }}>
          <span>
            <i style={{ background: '#18181b' }} />
            Current {inputs.original}
          </span>
          <span>
            <i style={{ background: '#2563a8' }} />
            New {inputs.replacement} (dashed)
          </span>
        </figcaption>
      </figure>
      <Figures
        items={['trueSpeed', 'clearance'].map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{text(k)}</span>,
        }))}
      />
      <Section title="Dimensions">
        <Table columns={spec.outputs.comparison.columns!} rows={o.comparison} />
      </Section>
    </>
  );
}
