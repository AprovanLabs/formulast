import { formatValue, parseDate } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';
import { MonthGrid } from '../_shared/month';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const { year, month, day } = parseDate(inputs.date);
  return (
    <>
      <Headline
        label={spec.outputs.weekday.label}
        value={<span data-output="weekday">{outputs.weekday}</span>}
        note={outputs.inMonth}
      />
      <MonthGrid year={year} month={month} marked={[day]} />
      <Figures
        items={Object.keys(spec.outputs)
          .slice(2)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
          }))}
      />
    </>
  );
}
