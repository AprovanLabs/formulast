import { formatNumber, formatValue } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';

/** Keeps enough digits near 100% that a real gap never rounds away. */
function nines(p: number) {
  const gap = 100 - p;
  const places = gap > 0 ? Math.min(12, Math.max(2, 2 - Math.floor(Math.log10(gap)))) : 2;
  return `${formatNumber(p, { decimals: places }).replace(/\.?0+$/, '')}%`;
}

export default function View({ outputs: o, spec }: ViewProps) {
  const cols = spec.outputs.breakdown.columns!;
  return (
    <>
      <Headline
        label={spec.outputs.overall.label}
        value={<span data-output="overall">{nines(o.overall)}</span>}
      />
      <Figures
        items={['perYear', 'perMonth', 'weakest'].map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
      <Section title={spec.outputs.breakdown.label}>
        <Table
          columns={{ ...cols, tier: { kind: 'text', label: cols.tier.label } }}
          rows={o.breakdown.map((r: any) => ({ ...r, tier: nines(r.tier) }))}
        />
      </Section>
    </>
  );
}
