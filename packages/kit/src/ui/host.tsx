import { createContext, useContext, useState } from 'react';
import type { Spec, Syntax, Values } from '../core/fields';
import type { Opened } from '../runtime/bridge';

/** What the widget around a piece offers it. */
export interface Around {
  /** Inputs and outputs of the run on show. */
  inputs: Values;
  outputs: Values;
  copy?: (text: string) => Promise<unknown>;
  save?: (field: string) => Promise<unknown>;
  /** The kind of file `save` gives for an output. */
  kindOf?: (field: string) => Syntax | undefined;
  open?: (field: string) => Promise<Opened>;
  /** The form as it stands now, ahead of the run on show. */
  live?: Values;
  /** Input fields as they stand now. */
  form?: Record<string, Spec>;
  /** Changes several inputs at once. */
  update?: (changes: Values) => void;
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
