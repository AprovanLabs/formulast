import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Built,
  type BuiltCatalog,
  type Catalog,
  createSearch,
  type Entry,
  FILES,
  MOVED,
  SHARED_FRAME,
  toolName,
} from 'formulast/runtime';
import { type FrameKit, formulaFrame } from 'formulast/runtime/frame';
import { BUDGET } from './config';

/** A map that drops its least recently used entry. */
export class Lru<V> {
  private map = new Map<string, V>();
  constructor(private max: number) {}
  get(k: string, make: () => V): V {
    let v = this.map.get(k);
    if (v !== undefined) this.map.delete(k);
    else v = make();
    this.map.set(k, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
    return v;
  }
}

export interface StoredFrame {
  body: Buffer;
  headers: Record<string, string>;
}

/** The built catalog. Only the index stays in memory; formulas load on demand. */
export function openStore(dir: string, moved = MOVED) {
  const read = <T>(f: string): T => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const { frames, ...catalog } = read<BuiltCatalog>(FILES.index);
  const byId = new Map(catalog.formulas.map((e) => [e.id, e]));
  const byTool = new Map(catalog.formulas.map((e) => [toolName(e.category, e.id), e]));
  const loaded = new Lru<Built>(BUDGET.cachedFormulas);
  const docs = new Lru<StoredFrame>(BUDGET.cachedFrames);
  let kit: FrameKit | undefined;

  const get = (id: string): Built | undefined =>
    byId.has(id) ? loaded.get(id, () => read<Built>(join(FILES.each, `${id}.json`))) : undefined;

  return {
    catalog: catalog as Catalog,
    search: createSearch(catalog.formulas),
    entry: (id: string): Entry | undefined => byId.get(id),
    /** Finds a formula by tool name, or by its plain id. */
    find: (name: string): Entry | undefined => byTool.get(name) ?? byId.get(name),
    /** The formula that replaced a former one, when only the replacement exists. */
    successor: (id: string): Entry | undefined =>
      !byId.has(id) && Object.hasOwn(moved, id) ? byId.get(moved[id]) : undefined,
    get,
    frame(hash: string): StoredFrame | undefined {
      if (!Object.hasOwn(frames, hash)) return undefined;
      return docs.get(hash, () => {
        kit ??= read<FrameKit>(FILES.kit);
        const id = frames[hash];
        const doc = formulaFrame(id, id === SHARED_FRAME ? kit.shared : get(id)!.code!, kit);
        return { body: Buffer.from(doc.html), headers: doc.headers };
      });
    },
  };
}
export type Store = ReturnType<typeof openStore>;
