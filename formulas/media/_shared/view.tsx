import { Results, type ViewProps } from 'formulast/ui';

/** Standard results without outputs kept only for agents, with labels chosen at run time. */
export function Shown({
  spec,
  outputs,
  hide = [],
  labels = {},
}: {
  spec: ViewProps['spec'];
  outputs: Record<string, any>;
  hide?: string[];
  labels?: Record<string, string>;
}) {
  const shown: ViewProps['spec']['outputs'] = {};
  for (const k of Object.keys(spec.outputs))
    if (!hide.includes(k))
      shown[k] = labels[k] ? { ...spec.outputs[k], label: labels[k] } : spec.outputs[k];
  return <Results spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}
