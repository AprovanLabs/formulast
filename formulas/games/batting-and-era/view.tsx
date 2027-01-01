import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs: o, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  if (o.avg === null) delete shown.era;
  const label =
    o.avg === null ? 'Earned run average' : o.era === null ? 'AVG / OBP / SLG' : 'Stat line';
  return <Shown spec={{ ...spec, outputs: shown }} outputs={o} patch={{ line: { label } }} />;
}
