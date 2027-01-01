import { Results, type ViewProps } from 'formulast/ui';

export default function View({ outputs, spec }: ViewProps) {
  const { minMinutes: _a, maxMinutes: _b, ...shown } = spec.outputs;
  return <Results spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}
