import { formatValue, isScalar } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';

/** Standard results, with identifier-like numbers shown without digit grouping. */
export function ungrouped(plain: string[]) {
  return function View({ outputs, spec }: ViewProps) {
    const [head, ...rest] = Object.keys(spec.outputs).filter((k) => isScalar(spec.outputs[k]));
    const text = (k: string) => {
      const t = formatValue(spec.outputs[k], outputs[k]);
      return plain.includes(k) ? t.replace(/,/g, '') : t;
    };
    const show = (k: string) => (
      <span
        data-output={k}
        data-long={(k === head && text(k).length > 18) || undefined}
        className={plain.includes(k) ? 'fx-mono' : undefined}
      >
        {text(k)}
      </span>
    );
    return (
      <>
        <Headline
          label={spec.outputs[head].label}
          value={show(head)}
          note={spec.outputs[head].help}
        />
        <Figures
          items={rest.map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: show(k),
          }))}
        />
      </>
    );
  };
}
