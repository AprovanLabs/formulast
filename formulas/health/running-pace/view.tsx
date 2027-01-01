import { Results, type ViewProps } from 'formulast/ui';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const has = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '';
  const label = !has(inputs.pace) ? 'Pace' : !has(inputs.time) ? 'Finish time' : 'Distance';
  const shown = {
    ...spec,
    outputs: { ...spec.outputs, answer: { ...spec.outputs.answer, label } },
  };
  return <Results spec={shown} outputs={outputs} />;
}
