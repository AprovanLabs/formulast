import { formatNumber, formatValue, isScalar } from 'formulast';
import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';

/** Up to eight significant digits, so conversions keep useful precision. */
function show(x: number) {
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a >= 1e15 || a < 1e-6) return x.toExponential(6).replace(/\.?0+e/, 'e');
  const places = Math.max(0, Math.min(12, 7 - Math.floor(Math.log10(a))));
  const text = formatNumber(x, { decimals: places });
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

const withUnit = (x: number, unit: string) =>
  ['°', '′', '″'].includes(unit) ? show(x) + unit : `${show(x)} ${unit}`;

const symbolOf = (label: string) => /\(([^()]+)\)$/.exec(label)?.[1] ?? label;

export default function ConverterView({ inputs, outputs, spec, set }: ViewProps) {
  const names = spec.inputs.from.options!;
  const keys = Object.keys(names);
  const source = symbolOf(names[inputs.from]);
  const head = withUnit(outputs.result, outputs.unit);
  const extra = Object.keys(spec.outputs).filter(
    (k) => !['result', 'unit', 'factor'].includes(k) && isScalar(spec.outputs[k]),
  );
  return (
    <>
      <Headline
        label={`${withUnit(inputs.value, source)} equals`}
        value={
          <span data-output="result" data-long={head.length > 18 || undefined}>
            {head}
          </span>
        }
        note={
          outputs.factor === undefined || inputs.value === 1
            ? undefined
            : `${withUnit(1, source)} = ${withUnit(outputs.factor, outputs.unit)}`
        }
      />
      <div>
        <button
          type="button"
          className="fx-link"
          onClick={() => {
            set('from', inputs.to);
            set('to', inputs.from);
          }}
        >
          Swap units
        </button>
      </div>
      <Figures
        items={extra.map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
        }))}
      />
      <Section title="In every unit">
        <div className="fx-scroll" style={{ maxHeight: 460 }}>
          <table className="fx-table">
            <thead>
              <tr>
                <th scope="col">Unit</th>
                <th scope="col" className="fx-num">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              {outputs.all.map((row: { unit: string; value: number }, i: number) => (
                <tr key={row.unit} style={keys[i] === inputs.to ? { fontWeight: 600 } : undefined}>
                  <td style={{ whiteSpace: 'normal' }}>
                    <button
                      type="button"
                      title={`Convert to ${row.unit}`}
                      onClick={() => set('to', keys[i])}
                      style={{
                        background: 'none',
                        border: 0,
                        padding: 0,
                        font: 'inherit',
                        color: 'inherit',
                        textAlign: 'left',
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        textDecorationColor: '#d0d0d5',
                        textUnderlineOffset: 3,
                      }}
                    >
                      {row.unit}
                    </button>
                  </td>
                  <td className="fx-num">{show(row.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
