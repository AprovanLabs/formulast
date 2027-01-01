import { formatNumber } from 'formulast';
import { Headline, Section, Shares, Table, type ViewProps } from 'formulast/ui';

const ROWS = [
  ['Flour', 'flourGrams', null],
  ['Water', 'waterGrams', 'hydration'],
  ['Salt', 'saltGrams', 'salt'],
  ['Yeast', 'yeastGrams', 'yeast'],
  ['Oil', 'oilGrams', 'oil'],
  ['Sugar', 'sugarGrams', 'sugar'],
] as const;

export default function View({ inputs, outputs: o }: ViewProps) {
  const rows = ROWS.filter(([, k]) => o[k] > 0).map(([name, k, p]) => ({
    name,
    grams: formatNumber(o[k], { decimals: k === 'flourGrams' || k === 'waterGrams' ? 0 : 1 }),
    share: `${p ? inputs[p] : 100}%`,
  }));
  const other = o.total - o.flourGrams - o.waterGrams;
  return (
    <>
      <Headline
        label="Flour"
        value={
          <span data-output="flourGrams">{formatNumber(o.flourGrams, { decimals: 0 })} g</span>
        }
        note={`${formatNumber(o.total, { decimals: 0 })} g of dough in all`}
      />
      <Table
        columns={{
          name: { kind: 'text', label: 'Ingredient' },
          grams: { kind: 'text', label: 'Grams' },
          share: { kind: 'text', label: 'Baker’s %' },
        }}
        rows={rows}
      />
      <Section title="Make-up of the dough">
        <Shares
          format={(v) => `${formatNumber(v, { decimals: 0 })} g`}
          parts={[
            { label: 'Flour', value: o.flourGrams },
            { label: 'Water', value: o.waterGrams },
            { label: 'Everything else', value: other > 1e-9 ? other : 0 },
          ]}
        />
      </Section>
    </>
  );
}
