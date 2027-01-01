import { Shares, type ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

const PARTS = ['material', 'electricity', 'wear', 'failures', 'other'];

export default function View({ outputs: o, spec }: ViewProps) {
  return (
    <>
      <Shown spec={spec} outputs={o} hide={PARTS} />
      <Shares
        parts={PARTS.map((k) => ({ label: spec.outputs[k].label, value: o[k] }))}
        format={(v) => `$${v.toFixed(2)}`}
      />
    </>
  );
}
