import { Results, type ViewProps } from 'formulast/ui';

/**
 * Leads with the chosen unit system. `pairs` maps each metric output to its US twin,
 * whose label ends in " (US)".
 */
export function ByUnits({
  inputs,
  outputs,
  spec,
  pairs,
}: ViewProps & { pairs: Record<string, string> }) {
  const back = Object.fromEntries(Object.entries(pairs).map(([a, b]) => [b, a]));
  const us = inputs.units === 'us';
  const ordered: typeof spec.outputs = {};
  for (const k of Object.keys(spec.outputs)) {
    const shown = us ? (pairs[k] ?? back[k] ?? k) : k;
    const base = spec.outputs[back[k] ?? k].label;
    const s = spec.outputs[shown];
    ordered[shown] = back[k] ? { ...s, label: `${base} (${s.unit})` } : { ...s, label: base };
  }
  return <Results spec={{ ...spec, outputs: ordered }} outputs={outputs} />;
}
