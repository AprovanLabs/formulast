import { type Frame, manifestFor, mountFrame } from '@aprovan/patchwork/host';
import type { Values } from 'formulast';
import {
  BRIDGE,
  BRIDGE_LIMITS,
  bridgeFor,
  type FrameInputs,
  type Loaded,
  type RunResult,
  shownOf,
} from 'formulast/runtime';
import { useEffect, useRef, useState } from 'react';
import { run } from './engine';
import { openFile, saveFile } from './files';

/** The only place a formula's frame is mounted. */
export function FormulaFrame(props: {
  formula: Loaded;
  origin: string;
  inputs: Values;
  revision?: number;
  embed?: boolean;
  compact?: boolean;
  onChange?: (inputs: Values, result: RunResult) => void;
}) {
  const { formula, origin, embed, compact } = props;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<Frame | null>(null);
  const now = useRef(props);
  now.current = props;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const copy = !embed && !compact && !!navigator.clipboard;
  const files = !embed && !compact;

  const inputsNow = (): FrameInputs => ({
    spec: shownOf(formula),
    inputs: now.current.inputs,
    revision: now.current.revision ?? 0,
    titled: !!embed,
    copy,
    files,
    compact: compact || undefined,
  });

  useEffect(() => {
    let live = true;
    setState('loading');
    const failed = () => live && setState('failed');
    const f = mountFrame({
      target: box.current!,
      src: `${origin}/f/${formula.frame}${embed ? '?embed=1' : ''}`,
      origin,
      title: formula.title,
      manifest: manifestFor(formula.id, [BRIDGE]),
      inputs: inputsNow(),
      limits: BRIDGE_LIMITS,
      call: bridgeFor({
        run: (inputs) => run(formula.program, inputs),
        changed: (inputs, r) => live && now.current.onChange?.(inputs, r),
        copy: copy ? (text) => navigator.clipboard.writeText(text) : undefined,
        files: files
          ? {
              spec: formula,
              save: (file) => saveFile(file, f.iframe),
              open: (limit) => openFile(limit, f.iframe),
            }
          : undefined,
      }),
      onResize: (h) => {
        f.iframe.style.height = `${h}px`;
      },
      onError: failed,
      onStop: failed,
    });
    frame.current = f;
    f.ready.then(() => live && setState('ready'), failed);
    return () => {
      live = false;
      frame.current = null;
      f.unmount();
    };
  }, [formula, origin, embed, attempt]);

  useEffect(() => {
    if (props.revision) frame.current?.update(inputsNow());
  }, [props.revision]);

  return (
    <div className="frame" data-state={state}>
      {state === 'loading' && <p className="muted frame-wait">Loading…</p>}
      {state === 'failed' && (
        <p className="problem">
          This formula didn’t load.{' '}
          <button type="button" className="link" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
        </p>
      )}
      <div ref={box} hidden={state === 'failed'} />
    </div>
  );
}
