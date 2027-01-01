import { Results, type ViewProps } from 'formulast/ui';

type Spec = ViewProps['spec'];

/** Standard results without empty values, with units or labels chosen at run time. */
export function Shown({
  spec,
  outputs,
  head,
  patch = {},
  only,
}: {
  spec: Spec;
  outputs: Record<string, any>;
  head?: string;
  patch?: Record<string, Record<string, unknown>>;
  only?: 'single' | 'many';
}) {
  const keys = Object.keys(spec.outputs).filter((k) => {
    const v = outputs[k];
    if (v === null || (Array.isArray(v) && !v.length)) return false;
    return !only || (only === 'many') === Array.isArray(v);
  });
  const order = head ? [head, ...keys] : keys;
  const shown = Object.fromEntries(order.map((k) => [k, { ...spec.outputs[k], ...patch[k] }]));
  return (
    <Results
      spec={{ ...spec, outputs: shown, chart: only === 'single' ? undefined : spec.chart }}
      outputs={outputs}
    />
  );
}
