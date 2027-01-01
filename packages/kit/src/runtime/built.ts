import type { Catalog, Loaded } from './catalog';

/** Layout of the built catalog on disk. */
export const FILES = { index: 'index.json', kit: 'kit.json', each: 'f' };
export interface BuiltCatalog extends Catalog {
  /** Formula id by frame hash, or `SHARED_FRAME` for the frame formulas without a view share. */
  frames: Record<string, string>;
}
export interface Built {
  loaded: Loaded;
  /** Absent when the formula uses the shared frame. */
  code?: string;
  widget: string;
}
