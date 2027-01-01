// Inputs for zones, JSON, grids, and files.
import {
  type ClipboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { problem } from '../core/evaluate';
import {
  type Grid,
  type Json,
  LIMITS,
  maxText,
  type Scalar,
  type Spec,
  type Value,
} from '../core/fields';
import { gridCsv } from '../lib/csv';
import { zoneName, zoneNames } from '../lib/zones';
import {
  cellDraft,
  cellFrom,
  fitting,
  gridFromText,
  gridRoom,
  isSpread,
  pasted,
  pasteGrid,
  resizeGrid,
} from './edit';
import { Action, useAround } from './host';

export interface Props {
  spec: Spec;
  value: Value | undefined;
  onChange: (v: Value) => void;
  id?: string;
  label?: string;
  invalid?: boolean;
  describedBy?: string;
  placeholder?: string;
  /** The input's name, for top-level fields. */
  name?: string;
}

/** Keeps typed text while it still means the current value. */
export function useDraft<T>(value: T, write: (v: T) => string, read: (t: string) => T) {
  const [text, set] = useState(() => write(value));
  useEffect(() => {
    set((t) => {
      const now = read(t);
      return Object.is(now, value) || JSON.stringify(now) === JSON.stringify(value)
        ? t
        : write(value);
    });
  }, [value]);
  return [text, set] as const;
}

export const aria = (p: Props) => ({
  id: p.id,
  'aria-label': p.label,
  'aria-invalid': p.invalid || undefined,
  'aria-describedby': p.describedBy,
});

const zoneText = (z: unknown) => (typeof z === 'string' ? z.replace(/_/g, ' ') : '');
const fold = (t: string) => t.toLowerCase().replace(/[_/]+/g, ' ').trim();
const POPULAR =
  'UTC America/New_York America/Chicago America/Los_Angeles Europe/London Europe/Paris Asia/Kolkata Asia/Tokyo'.split(
    ' ',
  );
let zones: { id: string; key: string; city: string }[] | undefined;

/** Zones matching what was typed, cities that start with it first. */
export function findZones(text: string, most = 8): string[] {
  zones ??= zoneNames().map((id) => ({ id, key: fold(id), city: fold(id.split('/').pop()!) }));
  const q = fold(text);
  if (!q) return POPULAR.slice(0, most);
  const alias = zoneName(text.trim().replace(/ /g, '_'));
  const rank = (z: { id: string; key: string; city: string }) =>
    z.id === alias || z.city === q || z.key === q
      ? 0
      : z.city.startsWith(q)
        ? 1
        : z.key.includes(` ${q}`)
          ? 2
          : z.key.includes(q)
            ? 3
            : 9;
  const hits = zones
    .map((z) => [rank(z), z.id] as const)
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0])
    .slice(0, most)
    .map(([, id]) => id);
  // Fixed offsets such as `Etc/GMT+5` show only when typed in full.
  return alias && !hits.includes(alias) ? [alias, ...hits].slice(0, most) : hits;
}

export function ZoneInput(p: Props) {
  const { spec, value, onChange } = p;
  const list = useId();
  const [text, set] = useState<string | null>(null);
  const [at, pick] = useState(0);
  const hits = useMemo(() => (text === null ? [] : findZones(text)), [text]);
  const box = useRef<HTMLSpanElement>(null);
  const [inline, setInline] = useState(false);
  const shown = hits.length;
  // A list that would hang past the end of the frame takes room in the form.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !shown) return setInline(false);
    const below = document.body.getBoundingClientRect().bottom - el.getBoundingClientRect().top;
    if (!inline && below < el.offsetHeight + 8) setInline(true);
  }, [shown, inline]);
  const choose = (z: string | null) => {
    set(null);
    onChange(z);
  };
  const leave = () => {
    if (text === null) return;
    if (!text.trim() && spec.optional) choose(null);
    else if (text.trim() && hits[at]) choose(hits[at]);
    else set(null);
  };
  return (
    <span className="fx-zone">
      <input
        {...aria(p)}
        type="text"
        role="combobox"
        className="fx-input"
        aria-expanded={hits.length > 0}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={hits[at] ? `${list}-${at}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={p.placeholder ?? (spec.optional ? 'Optional' : 'Search for a city')}
        value={text ?? zoneText(value)}
        onFocus={(e) => e.target.select()}
        onBlur={leave}
        onChange={(e) => {
          set(e.target.value);
          pick(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (text === null) {
              set('');
              pick(0);
            } else if (hits.length)
              pick((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
          } else if (e.key === 'Enter' && text !== null) {
            e.preventDefault();
            leave();
          } else if (e.key === 'Escape') set(null);
        }}
      />
      <span
        ref={box}
        data-inline={inline || undefined}
        id={list}
        role="listbox"
        aria-label="Time zones"
        className="fx-zones"
        hidden={!hits.length}
      >
        {hits.map((z, i) => (
          <span
            key={z}
            id={`${list}-${i}`}
            role="option"
            tabIndex={-1}
            aria-selected={i === at}
            onMouseDown={(e) => {
              e.preventDefault();
              choose(z);
            }}
          >
            {zoneText(z)}
          </span>
        ))}
      </span>
      {text?.trim() && !hits.length && <span className="fx-zones fx-none">No matching zone</span>}
    </span>
  );
}

/** What a JSON field holds while its text can't be read. */
export const UNREAD = undefined as unknown as Value;

const readJson = (t: string): Value => {
  try {
    return JSON.parse(t) as Json;
  } catch {
    return UNREAD;
  }
};
const writeJson = (v: Value) => {
  const t = JSON.stringify(v, null, 2) ?? '';
  return t.length > 20_000 ? JSON.stringify(v) : t;
};

export function JsonInput(p: Props) {
  const [text, set] = useDraft<Value>(p.value as Value, writeJson, readJson);
  return (
    <textarea
      {...aria(p)}
      className="fx-input fx-code"
      rows={6}
      spellCheck={false}
      autoComplete="off"
      maxLength={maxText(p.spec) * 2}
      value={text}
      onChange={(e) => {
        set(e.target.value);
        p.onChange(readJson(e.target.value));
      }}
    />
  );
}

/** Asks the host for a file. */
export function OpenFile({
  name,
  label,
  take,
}: {
  name?: string;
  label: string;
  take: (t: string) => string | void;
}) {
  const { open } = useAround();
  const [error, set] = useState('');
  if (!open || !name) return null;
  return (
    <>
      <Action
        label="Open file"
        name={label}
        run={() => {
          set('');
          open(name).then(
            (got) => set(got.error ?? (got.text !== undefined ? (take(got.text) ?? '') : '')),
            () => set('That file could not be opened.'),
          );
        }}
      />
      {error && (
        <span className="fx-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}

export const takeJson = (t: string, put: (v: Value) => void) => {
  const v = readJson(t);
  if (v === UNREAD) return 'That file is not valid JSON.';
  put(v);
};

function CellInput({
  of,
  value,
  label,
  onChange,
  onPaste,
}: {
  of: Spec | undefined;
  value: Scalar | null;
  label: string;
  onChange: (v: Scalar | null) => void;
  onPaste: (e: ClipboardEvent) => void;
}) {
  const read = (t: string) => cellFrom(of, t);
  const [text, set] = useDraft<Scalar | null>(value, (v) => cellDraft(of, v), read);
  return (
    <input
      type="text"
      className="fx-input"
      aria-label={label}
      aria-invalid={(of && !!problem(of, value)) || undefined}
      data-num={typeof value === 'number' || of?.kind === 'number' || undefined}
      inputMode={
        of?.kind === 'number' && of.format !== 'duration' && (of.min ?? 0) >= 0
          ? 'decimal'
          : undefined
      }
      autoComplete="off"
      spellCheck={false}
      maxLength={LIMITS.text}
      value={text}
      onChange={(e) => {
        set(e.target.value);
        onChange(read(e.target.value));
      }}
      onPaste={onPaste}
    />
  );
}

const PAGE = 50;

export function GridInput({ spec, value, onChange, name }: Props) {
  const g = (value as Grid) ?? { columns: [], rows: [] };
  const [w, h] = [g.columns.length, g.rows.length];
  const [most, setMost] = useState(PAGE);
  const [text, setText] = useState<string | null>(null);
  const room = gridRoom(spec);
  const least = Math.max(spec.minColumns ?? 1, spec.square ? (spec.min ?? 0) : 0);
  const [refused, setRefused] = useState<string>();
  const put = (next: Grid) => onChange(next);
  const load = (t: string, headed = false) => {
    const r = fitting(t, (over) => gridFromText(spec, t, g, headed, over));
    if (r.error !== undefined) return r.error;
    if (!r.value) return 'That holds no table.';
    setRefused(undefined);
    put(r.value);
  };
  const notice = refused && (
    <p className="fx-error" role="alert">
      {refused}
    </p>
  );
  const drop = (i: number) =>
    put({
      columns: spec.square ? g.columns.filter((_, j) => j !== i) : g.columns,
      rows: g.rows
        .filter((_, k) => k !== i)
        .map((r) => (spec.square ? r.filter((_, j) => j !== i) : r)),
      ...(g.labels ? { labels: g.labels.filter((_, k) => k !== i) } : {}),
    });
  const grow = (dr: number, dc: number) =>
    put(spec.square ? resizeGrid(spec, g, w + 1, w + 1) : resizeGrid(spec, g, h + dr, w + dc));
  const canRow = h < room.rows(w);
  const canCol = w < room.cols && (w + 1) * h <= LIMITS.gridCells;
  const file = <OpenFile name={name} label={spec.label} take={load} />;

  if (text !== null)
    return (
      <div className="fx-matrix">
        <textarea
          className="fx-input fx-code"
          rows={10}
          aria-label={`${spec.label} as text`}
          spellCheck={false}
          maxLength={LIMITS.gridFile}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const bad = e.target.value.trim() ? load(e.target.value, true) : undefined;
            setRefused(bad && `${bad} The grid keeps its last values that fit.`);
          }}
        />
        {notice}
        <div className="fx-acts">
          <Action
            label="Edit as grid"
            run={() => {
              setRefused(undefined);
              setText(null);
            }}
          />
          <OpenFile
            name={name}
            label={spec.label}
            take={(t) => {
              const bad = load(t);
              if (!bad) setText(null);
              return bad;
            }}
          />
        </div>
      </div>
    );

  const nameInput = (v: string, label: string, set: (t: string) => void) => (
    <input
      type="text"
      className="fx-input fx-name"
      aria-label={label}
      maxLength={LIMITS.gridName}
      autoComplete="off"
      value={v}
      onChange={(e) => set(e.target.value)}
    />
  );
  return (
    <div className="fx-matrix">
      <div className="fx-scroll">
        <table>
          <thead>
            <tr>
              {g.labels && <td />}
              {g.columns.map((c, j) => (
                <th key={j} scope="col">
                  {nameInput(c, `Column ${j + 1} name`, (t) =>
                    put({ ...g, columns: g.columns.map((x, k) => (k === j ? t : x)) }),
                  )}
                </th>
              ))}
              <td />
            </tr>
          </thead>
          <tbody>
            {g.rows.slice(0, most).map((r, i) => (
              <tr key={i}>
                {g.labels && (
                  <th scope="row">
                    {nameInput(g.labels[i], `Row ${i + 1} name`, (t) =>
                      put({ ...g, labels: g.labels!.map((x, k) => (k === i ? t : x)) }),
                    )}
                  </th>
                )}
                {r.map((c, j) => (
                  <td key={j}>
                    <CellInput
                      of={spec.of}
                      value={c}
                      label={`${g.columns[j] || `Column ${j + 1}`}, row ${i + 1}`}
                      onChange={(v) =>
                        put({
                          ...g,
                          rows: g.rows.map((x, k) =>
                            k === i ? x.map((y, m) => (m === j ? v : y)) : x,
                          ),
                        })
                      }
                      onPaste={(e) => {
                        const t = e.clipboardData.getData('text');
                        if (!isSpread(t)) return;
                        e.preventDefault();
                        const cells = pasted(t, true);
                        let bad: string | undefined;
                        // A whole sheet pasted into the corner replaces the grid.
                        if (i === 0 && j === 0 && !spec.of && cells.length > 1)
                          bad = load(t) || undefined;
                        else {
                          const r = fitting(t, (over) => pasteGrid(spec, g, cells, i, j, over));
                          bad = r.error;
                          if (r.error === undefined) put(r.value);
                        }
                        setRefused(bad && `${bad} Nothing was pasted.`);
                      }}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="fx-x"
                    aria-label={`Remove row ${i + 1}`}
                    disabled={h <= (spec.square ? least : (spec.min ?? 0))}
                    onClick={() => drop(i)}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="fx-acts">
        {h > most && (
          <button type="button" className="fx-link" onClick={() => setMost(most + PAGE * 2)}>
            Show more rows ({most} of {h})
          </button>
        )}
        <button type="button" className="fx-link" disabled={!canRow} onClick={() => grow(1, 0)}>
          {spec.square ? 'Add row and column' : 'Add row'}
        </button>
        {!spec.square && (
          <>
            <button type="button" className="fx-link" disabled={!canCol} onClick={() => grow(0, 1)}>
              Add column
            </button>
            <button
              type="button"
              className="fx-link"
              disabled={w <= least}
              onClick={() => put(resizeGrid(spec, g, h, w - 1))}
            >
              Remove last column
            </button>
          </>
        )}
        <Action
          label="Edit as text"
          run={() => {
            setRefused(undefined);
            setText(gridCsv(g, '\t'));
          }}
        />
        {file}
      </div>
      {notice}
    </div>
  );
}
