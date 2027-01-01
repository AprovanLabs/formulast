import type { ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  return (
    <>
      <Summary spec={spec} outputs={o} hide={['income', 'local', 'payroll', 'deductions']} />
      <Split
        title="Where a year of gross pay goes"
        parts={[
          ['Take-home', o.net],
          ['Income tax', o.income],
          ['State or local tax', o.local],
          ['Payroll tax', o.payroll],
          ['Deductions', o.deductions],
        ]}
      />
    </>
  );
}
