import { formatValue } from 'formulast';
import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';
import { BitRow } from '../_shared/bits';

const KEYS = ['hexadecimal', 'stored', 'exactValue', 'kind', 'exponent', 'ulp', 'error'];

export default function View({ outputs: o, spec }: ViewProps) {
  const legend = [
    ['Sign', '#b4532a', String(o.sign)],
    ['Exponent', '#2563a8', o.exponentBits],
    ['Fraction', '#18181b', o.fractionBits],
  ];
  return (
    <>
      <Headline
        label={spec.outputs.result.label}
        value={
          <span data-output="result" data-long={o.result.length > 18 || undefined}>
            {o.result}
          </span>
        }
      />
      <Section title="Layout in memory">
        <BitRow
          per={8}
          groups={[
            { bits: String(o.sign), shade: 'light', title: 'Sign' },
            { bits: o.exponentBits, shade: 'mid', title: 'Exponent' },
            { bits: o.fractionBits, shade: 'dark', title: 'Fraction' },
          ]}
        />
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 8, fontSize: 13 }}
        >
          {legend.map(([name, color, bits]) => (
            <span key={name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i style={{ width: 10, height: 10, background: color, display: 'inline-block' }} />
              {name} ({bits.length})
            </span>
          ))}
        </div>
      </Section>
      <Figures
        items={KEYS.filter(
          (k) => o[k] !== null && o[k] !== o.result && !(k === 'exactValue' && o[k] === o.stored),
        ).map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
    </>
  );
}
