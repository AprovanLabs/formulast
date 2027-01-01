import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';

const symbolOf = (label: string) => /\(([^()]+)\)$/.exec(label)?.[1] ?? label;
const tidy = (v: number, symbol: string) => {
  const step = symbol === 'mm' ? 5 : symbol === 'in' ? 0.1 : 0.5;
  return String(+(Math.round(v / step + 1e-9) * step).toFixed(1));
};
const show = (v: string, symbol: string) =>
  ['cm', 'in', 'mm'].includes(symbol) ? `${v} ${symbol}` : `${symbol} ${v}`;

// Scales worth listing for a given foot length.
const fits = (key: string, cm: number) => {
  if (key === 'usChild' || key === 'ukChild') return cm < 20.5;
  if (key === 'usYouth') return cm >= 19.8 && cm <= 25.5;
  if (key === 'usMen') return cm >= 21;
  if (key === 'usWomen' || key === 'usWomenCommon') return cm >= 21 && cm <= 31;
  if (key === 'uk') return cm >= 20;
  return true;
};

export default function View({ inputs, outputs: o, spec, set }: ViewProps) {
  const names = spec.inputs.from.options!;
  const keys = Object.keys(names);
  const rows = o.all as { unit: string; value: number }[];
  const cm = rows[keys.indexOf('cm')].value;
  return (
    <>
      <Headline
        label={`${show(String(inputs.value), symbolOf(names[inputs.from]))} is about`}
        value={<span data-output="result">{show(tidy(o.result, o.unit), o.unit)}</span>}
        note={`Unrounded: ${o.result.toFixed(2)}`}
      />
      <div>
        <button
          type="button"
          className="fx-link"
          onClick={() => {
            set('from', inputs.to);
            set('to', inputs.from);
            set('value', o.nearest);
          }}
        >
          Swap scales
        </button>
      </div>
      {o.note && <Figures items={[{ label: 'Note', value: o.note }]} />}
      <Section title="On other scales">
        <div className="fx-scroll">
          <table className="fx-table">
            <thead>
              <tr>
                <th scope="col">Scale</th>
                <th scope="col" className="fx-num">
                  Size
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) =>
                keys[i] === inputs.to || keys[i] === inputs.from || fits(keys[i], cm) ? (
                  <tr key={r.unit} style={keys[i] === inputs.to ? { fontWeight: 600 } : undefined}>
                    <td style={{ whiteSpace: 'normal' }}>
                      <button
                        type="button"
                        className="fx-link"
                        style={{ textAlign: 'left', fontWeight: 'inherit' }}
                        onClick={() => set('to', keys[i])}
                      >
                        {r.unit}
                      </button>
                    </td>
                    <td className="fx-num">{tidy(r.value, symbolOf(r.unit))}</td>
                  </tr>
                ) : null,
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
