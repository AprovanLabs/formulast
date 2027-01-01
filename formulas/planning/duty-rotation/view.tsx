import { isBlock } from 'formulast';
import { Chart, Note, Results, Section, type ViewProps } from 'formulast/ui';
import { useLayoutEffect, useRef, useState } from 'react';

type Entry = { day: string; entry: string; duty: string };

export default function View({ inputs, outputs, spec }: ViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setNarrow(el.clientWidth < 480);
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const part = (keep: (k: string) => boolean) => ({
    ...spec,
    outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k]) => keep(k))),
  });
  const rota: { from: string; to: string }[] = outputs.rota;
  // A phone lists each day in full, so longer turns appear once, on the day they begin.
  const handover = narrow && rota.some((r) => r.from !== r.to);
  const starts = new Set(rota.map((r) => r.from));
  const days: Entry[] = handover
    ? outputs.days.filter((d: Entry) => starts.has(d.day))
    : outputs.days;
  const single = new Set(outputs.days.map((d: Entry) => d.duty)).size === 1;
  const chart = { ...spec.chart!, ...(single ? { group: 'entry' } : {}) };
  return (
    <>
      <Results spec={part((k) => !isBlock(spec.outputs[k]))} inputs={inputs} outputs={outputs} />
      <Section title={chart.title}>
        <div ref={box}>
          {handover && <Note>Each turn is listed on the day it begins.</Note>}
          <Chart chart={chart} columns={spec.outputs.days.columns!} rows={days} />
        </div>
      </Section>
      <Results
        spec={part((k) => isBlock(spec.outputs[k]) && k !== 'days')}
        inputs={inputs}
        outputs={outputs}
      />
    </>
  );
}
