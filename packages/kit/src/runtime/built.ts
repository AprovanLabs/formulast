import type { Catalog, Loaded } from './catalog';

/** Layout of the built catalog on disk. */
export const FILES = { index: 'index.json', kit: 'kit.json', each: 'f' };
export interface BuiltCatalog extends Catalog {
  /** Formula id by frame hash. */
  frames: Record<string, string>;
}
export interface Built {
  loaded: Loaded;
  code: string;
  widget: string;
}
