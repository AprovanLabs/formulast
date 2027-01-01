import { Results, type ViewProps } from 'formulast/ui';

/** Standard results with a chosen headline and without empty values. */
export function Lead({
  spec,
  outputs,
  head,
}: {
  spec: ViewProps['spec'];
  outputs: Record<string, any>;
  head?: string;
}) {
  const keys = Object.keys(spec.outputs).filter((k) => outputs[k] !== null);
  const first = head ?? keys[0];
  const shown = Object.fromEntries([first, ...keys].map((k) => [k, spec.outputs[k]]));
  return <Results spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}
