import { formatValue } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';

type Edit = { at: number; op: string; from: string; to: string };

const show = (c: string) => (c === ' ' ? '␣' : c);

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const src = [...(inputs.source as string)];
  const cells: { top: string; bottom: string; op: string }[] = [];
  let i = 0;
  const keep = (until: number) => {
    for (; i < until; i++) cells.push({ top: src[i], bottom: src[i], op: '' });
  };
  for (const e of o.edits as Edit[]) {
    keep(e.at - 1);
    cells.push({ top: e.from, bottom: e.to, op: e.op });
    i += [...e.from].length;
  }
  keep(src.length);
  const cell = (text: string, changed: boolean) => (
    <span
      style={{
        display: 'block',
        minWidth: 14,
        padding: '0 2px',
        textAlign: 'center',
        background: changed ? (text ? '#18181b' : '#f0f0f2') : undefined,
        color: changed && text ? '#fff' : undefined,
      }}
    >
      {text ? show(text) : '·'}
    </span>
  );
  const keys = [
    'similarity',
    'substitutions',
    'insertions',
    'deletions',
    ...(inputs.swaps ? ['transpositions'] : []),
  ];
  return (
    <>
      <Headline label="Edit distance" value={<span data-output="distance">{o.distance}</span>} />
      {cells.length > 0 && (
        <Section title="Alignment">
          <div
            className="fx-mono"
            style={{ display: 'flex', flexWrap: 'wrap', rowGap: 10, fontSize: 15 }}
          >
            {cells.map((c, k) => (
              <span
                key={k}
                title={c.op || 'Unchanged'}
                style={{ display: 'grid', rowGap: 2, marginRight: 1 }}
              >
                {cell(c.top, !!c.op)}
                {cell(c.bottom, !!c.op)}
              </span>
            ))}
          </div>
        </Section>
      )}
      <Figures
        items={keys.map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
      {o.edits.length > 0 && (
        <Section title="Edits">
          <Table columns={spec.outputs.edits.columns!} rows={o.edits} />
        </Section>
      )}
    </>
  );
}
