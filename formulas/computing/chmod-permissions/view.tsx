import { Figures, Headline, type ViewProps } from 'formulast/ui';

const WHO = ['Owner', 'Group', 'Others'];
const WHAT = ['Read', 'Write', 'Execute'];
const SPECIAL: [string, number][] = [
  ['Setuid', 0o4000],
  ['Setgid', 0o2000],
  ['Sticky', 0o1000],
];

export default function View({ outputs: o, set }: ViewProps) {
  const flip = (bit: number) => {
    const m = o.bits ^ bit;
    set('mode', m.toString(8).padStart(m > 0o777 ? 4 : 3, '0'));
  };
  const box = (bit: number, label: string) => (
    <input
      id={`bit-${bit}`}
      type="checkbox"
      className="fx-check"
      aria-label={label}
      checked={(o.bits & bit) !== 0}
      onChange={() => flip(bit)}
    />
  );
  return (
    <>
      <Headline
        label="Permissions"
        value={
          <span className="fx-mono">
            <span data-output="octalMode">{o.octalMode}</span>
            <span
              style={{ color: '#6b6b74', fontWeight: 400, marginLeft: 16 }}
              data-output="symbolicMode"
            >
              {o.symbolicMode}
            </span>
          </span>
        }
      />
      <table className="fx-table">
        <thead>
          <tr>
            <th scope="col">Who</th>
            {WHAT.map((w) => (
              <th key={w} scope="col">
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WHO.map((who, i) => (
            <tr key={who}>
              <td>{who}</td>
              {WHAT.map((w, j) => (
                <td key={w}>{box(0o400 >> (3 * i + j), `${who} ${w.toLowerCase()}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px' }}>
        {SPECIAL.map(([name, bit]) => (
          <label
            key={name}
            htmlFor={`bit-${bit}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            {box(bit, name)}
            {name}
          </label>
        ))}
      </div>
      <Figures
        items={[
          { label: 'Owner', value: o.owner },
          { label: 'Group', value: o.group },
          { label: 'Others', value: o.others },
          { label: 'Command', value: <span className="fx-mono">{o.command}</span> },
        ]}
      />
    </>
  );
}
