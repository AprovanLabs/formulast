import { formatValue, isScalar, type Spec } from 'formulast';
import { Figures, Headline, Results, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

/**
 * Standard results with units that follow the chosen system.
 * `units` maps an output, or `table.column`, to its unit or to other changes.
 * `hide` drops outputs that only name units. Absent optional outputs are dropped too.
 */
export function withUnits(
  units: (inputs: any) => Record<string, string | Partial<Spec>>,
  hide: string[] | ((inputs: any) => string[]) = [],
  below?: (p: ViewProps) => ReactNode,
) {
  return function View(props: ViewProps) {
    const { inputs, outputs, spec } = props;
    const u = units(inputs);
    const hidden = typeof hide === 'function' ? hide(inputs) : hide;
    const fix = (k: string, s: Spec): Spec => {
      const c = u[k];
      return c === undefined
        ? s
        : typeof c === 'string'
          ? { ...s, unit: c, help: undefined }
          : { ...s, ...c };
    };
    const shown = { ...spec, outputs: {} as typeof spec.outputs };
    for (const k of Object.keys(spec.outputs)) {
      if (hidden.includes(k) || outputs[k] === null) continue;
      const s = spec.outputs[k];
      if (s.columns) {
        const columns = { ...s.columns };
        for (const c of Object.keys(columns)) columns[c] = fix(`${k}.${c}`, columns[c]);
        shown.outputs[k] = { ...s, columns };
      } else shown.outputs[k] = fix(k, s);
    }
    if (!below) return <Results spec={shown} outputs={outputs} />;
    const keys = Object.keys(shown.outputs);
    const [head, ...rest] = keys.filter((k) => isScalar(shown.outputs[k]));
    const tables = Object.fromEntries(
      keys.filter((k) => !isScalar(shown.outputs[k])).map((k) => [k, shown.outputs[k]]),
    );
    const text = (k: string) => formatValue(shown.outputs[k], outputs[k]);
    return (
      <>
        <Headline
          label={shown.outputs[head].label}
          value={<span data-output={head}>{text(head)}</span>}
        />
        <Figures
          items={rest.map((k) => ({
            label: shown.outputs[k].label,
            value: <span data-output={k}>{text(k)}</span>,
          }))}
        />
        {below(props)}
        {Object.keys(tables).length > 0 && (
          <Results spec={{ ...shown, outputs: tables }} outputs={outputs} />
        )}
      </>
    );
  };
}
