import { Results, type ViewProps } from 'formulast/ui';

/** Leaves out the figure that repeats the headline. */
export default function View({ inputs, outputs, spec }: ViewProps) {
  const { [inputs.units === 'us' ? 'mpg' : 'l100km']: _repeated, ...shown } = spec.outputs;
  return <Results spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}
