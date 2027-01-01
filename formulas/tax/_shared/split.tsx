import { formatValue, isScalar, type Values } from 'formulast';
import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';

export const usd = (v: number) => formatValue({ kind: 'number', format: 'money', label: '' }, v);

/** The standard headline and figures, leaving out the named outputs and empty ones. */
export function Summary({
  spec,
  outputs,
  hide = [],
}: {
  spec: ViewProps['spec'];
  outputs: Values;
  hide?: string[];
}) {
  const keys = Object.keys(spec.outputs).filter(
    (k) => isScalar(spec.outputs[k]) && !hide.includes(k),
  );
  const [head, ...rest] = keys;
  const show = (k: string) => {
    const text = formatValue(spec.outputs[k], outputs[k]);
    return (
      <span data-output={k} data-long={(k === head && text.length > 18) || undefined}>
        {text}
      </span>
    );
  };
  return (
    <>
      <Headline
        label={spec.outputs[head].label}
        value={show(head)}
        note={spec.outputs[head].help}
      />
      <Figures
        items={rest
          .filter((k) => outputs[k] !== null)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: show(k),
          }))}
      />
    </>
  );
}

// The kit's four inks, then lighter and darker companions for longer lists.
const INKS = [
  '#18181b',
  '#2563a8',
  '#b4532a',
  '#8a8a93',
  '#8fb3dc',
  '#e0a583',
  '#4d7c6f',
  '#c9c9cf',
];

/** A titled bar of money shares. */
export function Split({ title, parts }: { title: string; parts: [string, number][] }) {
  let shown = parts.filter(([, v]) => v > 0);
  if (!shown.length) return null;
  if (shown.length > INKS.length) {
    const rest = shown.slice(INKS.length - 1).reduce((t, [, v]) => t + v, 0);
    shown = [...shown.slice(0, INKS.length - 1), ['All others', rest]];
  }
  const total = shown.reduce((t, [, v]) => t + v, 0);
  return (
    <Section title={title}>
      <div className="fx-shares">
        <div className="fx-bar" aria-hidden="true">
          {shown.map(([, v], i) => (
            <span key={i} style={{ flexGrow: v, background: INKS[i] }} />
          ))}
        </div>
        <ul>
          {shown.map(([label, v], i) => (
            <li key={i}>
              <i style={{ background: INKS[i] }} />
              <span style={{ overflowWrap: 'anywhere' }}>{label}</span>
              <span className="fx-num">
                {usd(v)} <span className="fx-muted">({Math.round((v / total) * 100)}%)</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
