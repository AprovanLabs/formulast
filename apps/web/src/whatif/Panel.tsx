import { computedReads, type Values } from 'formulast';
import kit from 'formulast/kit.css?inline';
import type { Loaded } from 'formulast/runtime';
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Mode } from './Bar';
import { Batch } from './Batch';
import { Compare } from './Compare';
import own from './panel.css?inline';
import { Seek } from './Seek';
import { Sweep } from './Sweep';
import { full, useOuts } from './shared';

const VIEWS = { compare: Compare, sweep: Sweep, seek: Seek, batch: Batch };

/** Keeps the widget's styles and the site's apart. */
function Island({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  useLayoutEffect(() => {
    const el = host.current!;
    setRoot(el.shadowRoot ?? el.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div ref={host} className="whatif-body">
      {root &&
        createPortal(
          <>
            <style>{kit + own}</style>
            <div className="fx wi">{children}</div>
          </>,
          root,
        )}
    </div>
  );
}

export default function Panel({
  formula: f,
  inputs,
  load,
  mode,
  open,
}: {
  formula: Loaded;
  inputs: Values;
  load: (inputs: Values) => void;
  mode: Mode;
  open: boolean;
}) {
  const given = useMemo(() => full(f, inputs), [f, inputs]);
  const outs = useOuts(f, given);
  // Inputs whose conditions read outputs settle once those are known.
  const now = useMemo(
    () => (computedReads(f.inputs).length ? full(f, given, outs) : given),
    [f, given, outs],
  );
  const [seen, setSeen] = useState<Mode[]>([mode]);
  if (!seen.includes(mode)) setSeen([...seen, mode]);
  return (
    <Island>
      {seen.map((m) => {
        const View = VIEWS[m];
        return (
          <div key={m} hidden={m !== mode}>
            <View f={f} now={now} outs={outs} load={load} active={open && m === mode} />
          </div>
        );
      })}
    </Island>
  );
}
