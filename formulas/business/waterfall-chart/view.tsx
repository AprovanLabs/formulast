import { isBlock, type Spec } from 'formulast';
import { Chart, Results, Section, type ViewProps } from 'formulast/ui';

// The chart above already shows the picture, so the export keeps only its controls.
const ONCE = '[data-block="svg"] > img.fx-svg{display:none}';

export default function View({ spec, outputs, inputs }: ViewProps) {
  const part = (keep: (k: string, s: Spec) => boolean, lead = false) => (
    <Results
      spec={{
        ...spec,
        chart: undefined,
        ...(lead ? {} : { headline: false as const }),
        outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k, s]) => keep(k, s))),
      }}
      outputs={outputs}
      inputs={inputs}
    />
  );
  return (
    <>
      <style>{ONCE}</style>
      {part((k) => k === 'end', true)}
      <Section>
        <Chart chart={spec.chart!} columns={spec.outputs.bars.columns} rows={outputs.bars} />
      </Section>
      {part((k) => k === 'svg')}
      {part((k, s) => k !== 'end' && !isBlock(s))}
      {part((k) => k === 'bridge')}
    </>
  );
}
