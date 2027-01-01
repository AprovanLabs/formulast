import { Shares, type ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

const PARTS = ['material', 'electricity', 'wear', 'failures', 'other'];

export default function View({ outputs: o, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  for (const k of PARTS) delete shown[k];
  return (
    <>
      <Shown spec={{ ...spec, outputs: shown }} outputs={o} />
      <Shares
        parts={PARTS.map((k) => ({ label: spec.outputs[k].label, value: o[k] }))}
        format={(v) => `$${v.toFixed(2)}`}
      />
    </>
  );
}
