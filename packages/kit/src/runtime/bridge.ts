import type { Values } from '../core/fields';
import type { Specs } from '../core/formula';
import type { RunResult } from './run';

/** The only service a formula's frame may call. */
export const BRIDGE = 'formula';
export const BRIDGE_LIMITS = { messageChars: 64_000, perSecond: 60, pending: 8, maxHeight: 6000 };

/** The part of a definition a widget shows. */
export type Shown = Omit<Specs, 'about' | 'refusals' | 'sources'>;

export function shownOf(s: Specs): Shown {
  const { title, summary, tags, equation, caution, chart, headline, solve } = s;
  const { inputs, outputs, examples } = s;
  return {
    title,
    summary,
    tags,
    equation,
    caution,
    chart,
    headline,
    solve,
    inputs,
    outputs,
    examples,
  };
}

/** The name of the frame every formula without a custom view shares. */
export const SHARED_FRAME = '_shared';

/** What the host passes into a frame. */
export interface FrameInputs {
  /** The definition to show. Frames with a custom view carry their own. */
  spec?: Shown;
  /** Values to start from, over the first example. */
  inputs: Values;
  /** Raised by the host to replace what the person entered. */
  revision: number;
  /** Whether the frame shows its own title. */
  titled?: boolean;
  /** Whether the host can copy text. */
  copy?: boolean;
  /** A short form for trying a formula in passing: a few inputs and the leading results. */
  compact?: boolean;
  [k: string]: unknown;
}

export interface BridgeHost {
  run(inputs: Values): Promise<RunResult>;
  /** The person changed the inputs. `result` is what they gave. */
  changed?(inputs: Values, result: RunResult): void;
  copy?(text: string): Promise<void> | void;
}

const record = (v: unknown): v is Values =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Answers a frame's calls. Everything a frame sends is untrusted. */
export function bridgeFor(host: BridgeHost) {
  return async (namespace: string, operation: string, args: Record<string, unknown>) => {
    if (namespace !== BRIDGE) throw new Error('Not allowed');
    if (operation === 'run' && record(args.inputs)) {
      const result = await host.run(args.inputs);
      host.changed?.(args.inputs, result);
      return result;
    }
    if (operation === 'copy' && typeof args.text === 'string' && host.copy) {
      await host.copy(args.text);
      return { ok: true };
    }
    throw new Error('Not allowed');
  };
}
