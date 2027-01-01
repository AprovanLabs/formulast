import type { Values } from '../core/fields';
import type { RunResult } from './run';

/** The only service a formula's frame may call. */
export const BRIDGE = 'formula';
export const BRIDGE_LIMITS = { messageChars: 64_000, perSecond: 60, pending: 8, maxHeight: 6000 };

/** What the host passes into a frame. */
export interface FrameInputs {
  /** Values to start from, over the first example. */
  inputs: Values;
  /** Raised by the host to replace what the person entered. */
  revision: number;
  /** Whether the frame shows its own title. */
  titled?: boolean;
  /** Whether the host can copy text. */
  copy?: boolean;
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
