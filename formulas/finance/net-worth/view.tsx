import type { ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  const group = (g: string): [string, number][] =>
    o.breakdown.filter((r: any) => r.group === g).map((r: any) => [r.item, r.value]);
  return (
    <>
      <Summary spec={spec} outputs={o} />
      <Split title="What you own" parts={group('Asset')} />
      <Split title="What you owe" parts={group('Liability')} />
    </>
  );
}
