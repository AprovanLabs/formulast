import { createContext, useContext, useState } from 'react';
import type { Values } from '../core/fields';
import type { Opened } from '../runtime/bridge';

/** What the widget around a piece offers it. */
export interface Around {
  /** Inputs and outputs of the run on show. */
  inputs: Values;
  outputs: Values;
  copy?: (text: string) => Promise<unknown>;
  save?: (field: string) => Promise<unknown>;
  open?: (field: string) => Promise<Opened>;
}

export const AroundContext = createContext<Around>({ inputs: {}, outputs: {} });
export const useAround = () => useContext(AroundContext);

/** A button that confirms for a moment after its action succeeds. */
export function Action({
  label,
  done,
  name,
  run,
}: {
  label: string;
  done?: string;
  /** What it acts on, for screen readers. */
  name?: string;
  run: () => Promise<unknown> | void;
}) {
  const [state, set] = useState<'idle' | 'done' | 'failed'>('idle');
  const flash = (s: 'done' | 'failed') => {
    set(s);
    setTimeout(() => set('idle'), 1500);
  };
  return (
    <button
      type="button"
      className="fx-act"
      aria-label={name && state === 'idle' ? `${label} (${name})` : undefined}
      onClick={(e) => {
        // Some browsers leave focus behind on a click, and the host looks for it here.
        e.currentTarget.focus({ preventScroll: true });
        const r = run();
        if (r && done)
          r.then(
            () => flash('done'),
            () => flash('failed'),
          );
      }}
    >
      {state === 'done' ? done : state === 'failed' ? 'Try again' : label}
    </button>
  );
}
