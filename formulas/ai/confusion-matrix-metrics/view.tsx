import { formatNumber, formatValue } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';

export default function View({ inputs: i, outputs: o, spec }: ViewProps) {
  const keys = Object.keys(spec.outputs);
  const cell = (name: string, v: number, good: boolean) => (
    <td
      style={{
        background: good ? '#f4f4f5' : '#fff',
        border: '1px solid #d0d0d5',
        padding: '10px 12px',
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 20, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {formatNumber(v)}
      </div>
      <div style={{ fontSize: 12, color: '#6b6b74' }}>{name}</div>
    </td>
  );
  const head = { fontSize: 12, fontWeight: 500, color: '#6b6b74', padding: '4px 8px' } as const;
  return (
    <>
      <Headline
        label="F1 score"
        value={<span data-output="f1">{formatValue(spec.outputs.f1, o.f1)}</span>}
      />
      <table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <td style={{ width: '28%' }} />
            <th scope="col" style={head}>
              Predicted positive
            </th>
            <th scope="col" style={head}>
              Predicted negative
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" style={{ ...head, textAlign: 'left', paddingLeft: 0 }}>
              Actual positive
            </th>
            {cell('True positive', i.tp, true)}
            {cell('False negative', i.fn, false)}
          </tr>
          <tr>
            <th scope="row" style={{ ...head, textAlign: 'left', paddingLeft: 0 }}>
              Actual negative
            </th>
            {cell('False positive', i.fp, false)}
            {cell('True negative', i.tn, true)}
          </tr>
        </tbody>
      </table>
      <Figures
        items={keys.slice(1).map((k) => ({
          label: k === 'fBeta' ? `F${formatNumber(i.beta)} score` : spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
    </>
  );
}
