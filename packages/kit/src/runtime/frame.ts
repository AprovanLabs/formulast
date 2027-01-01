import { type FrameDocument, frameDocument, manifestFor } from '@aprovan/patchwork/frame';
import { BRIDGE } from './bridge';

/** What every frame shares. Stored once. */
export interface FrameKit {
  runtime: string[];
  css: string;
  /** Code of the frame shared by formulas without a custom view. */
  shared: string;
}

/** Modules a frame's code may require. */
export const FRAME_IMPORTS = ['react', 'react/jsx-runtime', 'formulast', 'formulast/ui'];

/** The one place frames are assembled. */
export function formulaFrame(id: string, code: string, kit: FrameKit): FrameDocument {
  return frameDocument({
    code,
    runtime: kit.runtime,
    css: kit.css,
    imports: FRAME_IMPORTS,
    manifest: manifestFor(id, [BRIDGE]),
    cache: true,
  });
}
