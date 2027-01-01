import type { Values } from 'formulast';
import type { Loaded } from 'formulast/runtime';
import type { WhatIf } from 'formulast/whatif';
import { Component, lazy, type ReactNode, Suspense, useState } from 'react';
import './bar.css';

export type Mode = WhatIf['type'];
export const MODES: [Mode, string][] = [
  ['compare', 'Compare'],
  ['sweep', 'Vary inputs'],
  ['seek', 'Work backward'],
  ['batch', 'Batch'],
];

const Panel = lazy(() => import('./Panel'));

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="problem" role="alert">
        This panel didn’t load. Reload the page and try again.
      </p>
    ) : (
      this.props.children
    );
  }
}

/** A quiet row under a calculator that opens what-if analysis. */
export function WhatIfBar({
  formula,
  inputs,
  load,
}: {
  formula: Loaded;
  inputs: Values;
  load: (inputs: Values) => void;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  // Kept once opened, so closing the panel doesn't lose what was set up.
  const [last, setLast] = useState<Mode | null>(null);
  if (!Object.keys(formula.inputs).length) return null;
  const pick = (m: Mode | null) => {
    setMode(m);
    if (m) setLast(m);
  };
  return (
    <section className="whatif" aria-label="What if">
      <div className="whatif-bar">
        <span className="whatif-label">What if…</span>
        <div className="whatif-modes">
          {MODES.map(([m, label]) => (
            <button
              key={m}
              type="button"
              className="chip"
              aria-expanded={mode === m}
              aria-controls="whatif-panel"
              onClick={() => pick(mode === m ? null : m)}
            >
              {label}
            </button>
          ))}
        </div>
        {mode && (
          <button type="button" className="whatif-close" onClick={() => pick(null)}>
            Close
          </button>
        )}
      </div>
      <div id="whatif-panel" hidden={!mode}>
        {last && (
          <Guard>
            <Suspense fallback={<p className="whatif-wait">Loading…</p>}>
              <Panel formula={formula} inputs={inputs} load={load} mode={last} open={!!mode} />
            </Suspense>
          </Guard>
        )}
      </div>
    </section>
  );
}
