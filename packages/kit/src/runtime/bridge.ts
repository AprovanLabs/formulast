import type { Values } from '../core/fields';
import type { Specs } from '../core/formula';
import { type FileOut, fileOf, openLimit } from './files';
import type { RunResult } from './run';

/** The only service a formula's frame may call. */
export const BRIDGE = 'formula';
export const BRIDGE_LIMITS = { messageChars: 400_000, perSecond: 60, pending: 8, maxHeight: 6000 };
/** How long a person has to pick a file. */
export const OPEN_MS = 300_000;

/** The part of a definition a widget shows. */
export type Shown = Omit<Specs, 'about' | 'refusals' | 'sources' | 'checks' | 'probes'>;

export function shownOf(s: Specs): Shown {
  const { title, summary, tags, equation, caution, chart, headline, solve } = s;
  const { inputs, outputs, examples, moreCharts, steps, layout } = s;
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
    ...(moreCharts ? { moreCharts } : {}),
    ...(steps ? { steps } : {}),
    ...(layout ? { layout } : {}),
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
  /** Whether the host can download and open files. */
  files?: boolean;
  /** A short form for trying a formula in passing: a few inputs and the leading results. */
  compact?: boolean;
  [k: string]: unknown;
}

export interface BridgeHost {
  run(inputs: Values): Promise<RunResult>;
  /** The person changed the inputs. `result` is what they gave. */
  changed?(inputs: Values, result: RunResult): void;
  copy?(text: string): Promise<void> | void;
  /** Downloads and file opening. The frame only names a field; the host does the rest. */
  files?: {
    spec: Pick<Specs, 'inputs' | 'outputs'> & { id: string };
    save(file: FileOut): Promise<void> | void;
    /** Asks the person for a text file of at most `limit` characters. */
    open(limit: number): Promise<Opened>;
  };
}

/** A file the person picked, why it can't be used, or neither when they cancelled. */
export type Opened = { text?: string; error?: string };

const record = (v: unknown): v is Values =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Answers a frame's calls. Everything a frame sends is untrusted. */
export function bridgeFor(host: BridgeHost) {
  let last: { inputs: Values; outputs: Values } | undefined;
  return async (namespace: string, operation: string, args: Record<string, unknown>) => {
    if (namespace !== BRIDGE) throw new Error('Not allowed');
    if (operation === 'run' && record(args.inputs)) {
      const result = await host.run(args.inputs);
      if (result.ok) last = { inputs: args.inputs, outputs: result.outputs };
      host.changed?.(args.inputs, result);
      return result;
    }
    if (operation === 'copy' && typeof args.text === 'string' && host.copy) {
      await host.copy(args.text);
      return { ok: true };
    }
    if (host.files && typeof args.field === 'string') {
      const { spec } = host.files;
      if (operation === 'save' && last) {
        const file = fileOf(spec, last.inputs, last.outputs, args.field);
        if (file) {
          await host.files.save(file);
          return { ok: true };
        }
      }
      if (operation === 'open' && Object.hasOwn(spec.inputs, args.field)) {
        const limit = openLimit(spec.inputs[args.field]);
        if (limit) {
          const got = await host.files.open(limit);
          return got.text !== undefined && got.text.length > limit
            ? { error: `That file is longer than ${limit} characters.` }
            : got;
        }
      }
    }
    throw new Error('Not allowed');
  };
}
