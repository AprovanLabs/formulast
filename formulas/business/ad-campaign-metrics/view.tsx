import type { ViewProps } from 'formulast/ui';
import { Summary, show } from '../_shared/view';

export default function View(view: ViewProps) {
  const o = view.outputs;
  const note =
    o.roas !== null && o.breakeven !== null
      ? `${o.roas >= o.breakeven ? 'Above' : 'Below'} the ${show(view, 'breakeven')} needed to break even`
      : undefined;
  return <Summary view={view} head={o.roas === null ? 'ctr' : 'roas'} note={note} />;
}
