// The standard results with one picture, placed right under the headline.
import { type AnyChart, chartsOf, isBlock, leadOf, meets, type Spec } from 'formulast';
import { Chart, Results, Section, type ViewProps } from 'formulast/ui';
import { createElement as h, type ReactNode } from 'react';

// The chart above already shows the picture, so the export keeps only its controls.
const ONCE = '[data-block="svg"] > img.fx-svg{display:none}';

const filled = (v: unknown) =>
  v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);

/** Headline, one chart, the SVG export's controls, then the other results. */
export function WithExport({
  spec,
  outputs,
  inputs,
  chart,
  fold = [],
  figuresFirst = false,
}: Pick<ViewProps, 'spec' | 'outputs' | 'inputs'> & {
  chart?: ReactNode;
  fold?: string[];
  figuresFirst?: boolean;
}) {
  const head = leadOf(spec, inputs, outputs);
  const show = (keep: (k: string, s: Spec) => boolean, lead = false) => {
    const part = Object.fromEntries(Object.entries(spec.outputs).filter(([k, s]) => keep(k, s)));
    if (!Object.entries(part).some(([k, s]) => !s.hidden && filled(outputs[k]))) return null;
    // Results folds away the tables behind a chart that isn't drawn.
    const [folded, ...moreCharts] = fold
      .filter((k) => k in part)
      .map((table): AnyChart => ({ type: 'bar', table, when: { [table]: 'never' } }));
    return h(Results, {
      spec: {
        ...spec,
        chart: folded,
        moreCharts,
        outputs: part,
        ...(lead ? {} : { headline: false as const }),
      },
      outputs,
      inputs,
    });
  };
  const drawn =
    chart ??
    chartsOf(spec)
      .filter((c) => meets(c.when, { ...inputs, ...outputs }))
      .map((c, i) =>
        h(Section, {
          key: i,
          title: c.title,
          children: h(Chart, {
            chart: c,
            columns: spec.outputs[c.table].columns,
            rows: outputs[c.table],
            values: { ...inputs, ...outputs },
          }),
        }),
      );
  const figures = show((k, s) => k !== head && !isBlock(s));
  return h(
    'div',
    { style: { display: 'contents' } },
    h('style', null, ONCE),
    show((k) => k === head, true),
    figuresFirst && figures,
    drawn,
    show((k) => k === 'svg'),
    !figuresFirst && figures,
    show((k, s) => k !== 'svg' && isBlock(s)),
  );
}
