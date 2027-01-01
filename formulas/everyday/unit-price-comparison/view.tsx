import { Results, type ViewProps } from 'formulast/ui';

/** Shows more decimals when unit prices are a few cents or less. */
export default function View({ outputs, spec }: ViewProps) {
  const prices = (outputs.ranking as { unitPrice: number }[]).map((r) => r.unitPrice);
  const low = prices.find((x) => x > 0) ?? 1;
  const decimals = Math.max(3, Math.min(12, 2 - Math.floor(Math.log10(low))));
  const { bestPrice, ranking } = spec.outputs;
  const shown = {
    ...spec,
    outputs: {
      ...spec.outputs,
      bestPrice: { ...bestPrice, decimals },
      ranking: {
        ...ranking,
        columns: { ...ranking.columns, unitPrice: { ...ranking.columns!.unitPrice, decimals } },
      },
    },
  };
  return <Results spec={shown} outputs={outputs} />;
}
