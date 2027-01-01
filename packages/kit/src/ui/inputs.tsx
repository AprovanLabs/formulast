import { useId, useLayoutEffect, useRef, useState } from 'react';
import { problem } from '../core/evaluate';
import { LIMITS, maxItems, maxText, type Row, type Spec, type Value } from '../core/fields';
import { currencySign } from '../core/format';
import {
  BARE,
  blank,
  fitting,
  isSpread,
  nowFor,
  pasted,
  pasteTable,
  readFor,
  readNumbers,
  writeFor,
} from './edit';
import { Action } from './host';
import {
  aria,
  GridInput,
  JsonInput,
  OpenFile,
  type Props,
  takeJson,
  useDraft,
  ZoneInput,
} from './more';

const show = (v: unknown) => (v === null || v === undefined || Number.isNaN(v) ? '' : String(v));

function NumberInput({
  spec,
  value,
  onChange,
  id,
  label,
  invalid,
  describedBy,
  placeholder,
}: Props) {
  const read = (t: string) => (t.trim() === '' && spec.optional ? null : readFor(spec, t));
  const write = (v: number | null) => writeFor(spec, v);
  const [text, set] = useDraft<number | null>(value as number | null, write, read);
  const timed = spec.format === 'duration';
  const put = (t: string) => {
    set(t);
    onChange(read(t) as Value);
  };
  return (
    <span className="fx-affix" data-invalid={invalid || undefined}>
      {spec.format === 'money' && <span className="fx-pre">{currencySign(spec).trim()}</span>}
      <input
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        inputMode={timed || (spec.min !== undefined && spec.min < 0) ? 'text' : 'decimal'}
        autoComplete="off"
        value={text}
        placeholder={placeholder ?? (spec.optional ? 'Optional' : timed ? '1 h 30 min' : undefined)}
        onChange={(e) => put(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          const now = read(text);
          if (now === null || Number.isNaN(now)) return;
          e.preventDefault();
          const step =
            (spec.step ?? (timed ? (BARE[spec.unit ?? 'min'] ?? 60) : 1)) * (e.shiftKey ? 10 : 1);
          let next = Number((now + (e.key === 'ArrowUp' ? step : -step)).toPrecision(12));
          next = Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, next));
          put(write(next));
        }}
      />
      {(spec.format === 'percent' || (spec.unit && !timed)) && (
        <span className="fx-post">{spec.format === 'percent' ? '%' : spec.unit}</span>
      )}
    </span>
  );
}

function ScalarInput(p: Props) {
  const { spec, value, onChange } = p;
  const common = aria(p);
  switch (spec.kind) {
    case 'number':
      return <NumberInput {...p} />;
    case 'boolean':
      return (
        <input
          {...common}
          type="checkbox"
          className="fx-check"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
      );
    case 'choice':
      return (
        <select
          {...common}
          className="fx-input"
          value={show(value)}
          onChange={(e) => onChange(e.target.value === '' && spec.optional ? null : e.target.value)}
        >
          {spec.optional && <option value="">None</option>}
          {!spec.optional && value === null && <option value="">Choose…</option>}
          {Object.entries(spec.options!).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      );
    case 'zone':
      return <ZoneInput {...p} />;
    case 'date':
    case 'time':
    case 'datetime':
      return (
        <input
          {...common}
          type={spec.kind === 'datetime' ? 'datetime-local' : spec.kind}
          className="fx-input"
          max={
            spec.kind === 'date'
              ? '9999-12-31'
              : spec.kind === 'datetime'
                ? '9999-12-31T23:59:59'
                : undefined
          }
          step={spec.kind !== 'date' && /:\d\d:\d\d/.test(show(value)) ? 1 : undefined}
          value={show(value)}
          onChange={(e) => onChange(e.target.value === '' && spec.optional ? null : e.target.value)}
        />
      );
    default: {
      const props = {
        ...common,
        className: 'fx-input',
        maxLength: maxText(spec),
        value: show(value),
        placeholder: p.placeholder ?? (spec.optional ? 'Optional' : undefined),
        spellCheck: false,
        autoComplete: 'off',
        onChange: (e: { target: { value: string } }) =>
          onChange(e.target.value === '' && spec.optional ? null : e.target.value),
      };
      if (spec.syntax !== undefined)
        return (
          <textarea rows={spec.syntax === 'text' ? 6 : 8} {...props} className="fx-input fx-code" />
        );
      return spec.multiline ? <textarea rows={4} {...props} /> : <input type="text" {...props} />;
    }
  }
}

function ListInput({ spec, value, onChange, id, invalid, describedBy }: Props) {
  const numbers = spec.of!.kind === 'number' && spec.of!.format !== 'duration';
  const timed = spec.of!.format === 'duration';
  const read = (t: string): (number | string)[] =>
    numbers
      ? readNumbers(t)
      : t
          .split(timed ? /[\n,;]+/ : '\n')
          .map((x) => x.trim())
          .filter(Boolean)
          .map((x) => (timed ? readFor(spec.of!, x) : x));
  const [text, set] = useDraft<(number | string)[]>(
    (value as any[]) ?? [],
    (v) => (timed ? v.map((x) => writeFor(spec.of!, x)) : v).join(numbers ? ', ' : '\n'),
    read,
  );
  return (
    <textarea
      id={id}
      className="fx-input"
      rows={numbers ? 3 : 4}
      spellCheck={false}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={text}
      onChange={(e) => {
        set(e.target.value);
        onChange(read(e.target.value));
      }}
    />
  );
}

/** The unit of a column, shown once in its heading. */
const unitOf = (c: Spec) =>
  c.format === 'percent'
    ? '%'
    : c.format === 'money'
      ? currencySign(c).trim() + (c.unit ? (c.unit[0] === '/' ? c.unit : ` ${c.unit}`) : '')
      : c.format === 'duration'
        ? undefined
        : c.unit;
const heading = (c: Spec) => {
  const u = unitOf(c);
  return u && !c.label.includes(`(${u})`) ? `${c.label} (${u})` : c.label;
};
const bare = (c: Spec): Spec =>
  c.kind === 'number' && c.format !== 'duration' ? { ...c, unit: undefined, format: undefined } : c;

/** Room a cell needs, in characters, so its longest value shows in full. */
function room(c: Spec, rows: Record<string, Value>[], k: string) {
  if (c.kind === 'boolean') return 3;
  if (c.kind === 'date') return 13;
  if (c.kind === 'time') return 12;
  if (c.kind === 'datetime') return 21;
  if (c.kind === 'zone') return 18;
  if (c.format === 'duration') return 11;
  const texts = c.kind === 'choice' ? Object.values(c.options!) : rows.map((r) => show(r[k]));
  const longest = Math.max(c.optional ? 8 : 0, ...texts.map((t) => t.length));
  if (c.kind === 'choice') return Math.min(18, longest + 3);
  return c.kind === 'number'
    ? Math.min(14, Math.max(5, longest + 1))
    : Math.min(16, Math.max(8, longest));
}

function TableInput({ spec, value, onChange }: Props) {
  const rows = (value as Record<string, Value>[]) ?? [];
  const every = Object.entries(spec.columns!);
  const cols = every.filter(([, c]) => !c.off);
  const helped = cols.filter(([, c]) => c.help);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(Infinity);
  const [refused, setRefused] = useState<string>();
  // Measured once per opening, so typing never reflows the table.
  const [needs] = useState(() => Object.fromEntries(every.map(([k, c]) => [k, room(c, rows, k)])));
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setWidth(el.clientWidth);
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const need = cols.reduce((t, [k]) => t + needs[k] * 9.5 + 26, 28);
  // A date and time can't be cut short, so it takes a line of its own when half a row is too narrow.
  const clock = cols.find(([, c]) => c.kind === 'datetime');
  const stack = (cols.length > 2 || (!!clock && cols.length > 1)) && width < need;
  const wide = !!clock && (width - 44) / 2 < needs[clock[0]] * 9.5 + 20;
  const at: Record<string, string> = {};
  if (wide) {
    let side = 1;
    for (const [k, c] of cols) {
      if (c.kind === 'datetime') {
        at[k] = 'both';
        side = 1;
      } else {
        at[k] = String(side);
        side = 3 - side;
      }
    }
  }
  return (
    <div className="fx-grid" ref={box} data-stack={stack || undefined}>
      <div className="fx-scroll">
        <table>
          <thead>
            <tr>
              {cols.map(([k, c]) => (
                <th key={k} scope="col" title={c.help}>
                  {heading(c)}
                </th>
              ))}
              <th aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map(([k, c]) => (
                  <td
                    key={k}
                    data-kind={c.kind}
                    data-at={at[k]}
                    onPaste={(e) => {
                      const t = e.clipboardData.getData('text');
                      if (!isSpread(t)) return;
                      e.preventDefault();
                      const j = cols.findIndex(([o]) => o === k);
                      const r = fitting(t, (over) =>
                        pasteTable(spec, rows as Row[], pasted(t), i, j, over),
                      );
                      setRefused(r.error && `${r.error} Nothing was pasted.`);
                      if (r.error === undefined) onChange(r.value);
                    }}
                  >
                    <span className="fx-cell" aria-hidden="true">
                      {heading(c)}
                    </span>
                    <div style={{ '--room': `${needs[k]}ch` } as any}>
                      <ScalarInput
                        spec={bare(c)}
                        value={r[k]}
                        label={`${c.label}, row ${i + 1}`}
                        invalid={!!problem(c, r[k])}
                        onChange={(v) =>
                          onChange(rows.map((x, j) => (j === i ? { ...x, [k]: v } : x)) as Value)
                        }
                      />
                    </div>
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="fx-x"
                    aria-label={`Remove row ${i + 1}`}
                    disabled={rows.length <= (spec.min ?? 0)}
                    onClick={() => onChange(rows.filter((_, j) => j !== i) as Value)}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="fx-link"
        disabled={rows.length >= maxItems(spec)}
        onClick={() =>
          onChange([
            ...rows,
            rows.length
              ? { ...rows[rows.length - 1] }
              : Object.fromEntries(every.map(([k, c]) => [k, blank(c)])),
          ] as Value)
        }
      >
        Add row
      </button>
      {refused && (
        <p className="fx-error" role="alert">
          {refused}
        </p>
      )}
      {helped.length > 0 && (
        <dl className="fx-help fx-colhelp">
          {helped.map(([k, c]) => (
            <div key={k}>
              <dt>{c.label}:</dt> <dd>{c.help}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function FieldInput({
  spec,
  value,
  onChange,
  error,
  placeholder,
  name,
}: Props & { error?: string }) {
  const id = useId();
  const note = `${id}-n`;
  const hint =
    spec.help ??
    (spec.kind === 'list'
      ? spec.of!.format === 'duration'
        ? 'One duration per line, such as 1 h 30 min.'
        : spec.of!.kind === 'number'
          ? `Separate numbers with commas or spaces${spec.of!.unit ? `, in ${spec.of!.unit}` : ''}.`
          : 'One item per line.'
      : spec.kind === 'grid'
        ? 'Paste cells from a spreadsheet to fill many at once.'
        : undefined);
  const props = {
    spec,
    value,
    onChange,
    id,
    name,
    placeholder,
    invalid: !!error,
    describedBy: hint || error ? note : undefined,
  };
  const foot = (hint || error) && (
    <div id={note} className={error ? 'fx-error' : 'fx-help'}>
      {error ?? hint}
    </div>
  );
  if (spec.kind === 'table' || spec.kind === 'grid')
    return (
      <fieldset className="fx-field fx-wide">
        <legend className="fx-label">{spec.label}</legend>
        {spec.kind === 'grid' ? <GridInput {...props} /> : <TableInput {...props} />}
        {foot}
      </fieldset>
    );
  if (spec.kind === 'boolean')
    return (
      <div className="fx-field">
        <label className="fx-inline" htmlFor={id}>
          <ScalarInput {...props} />
          <span>{spec.label}</span>
        </label>
        {foot}
      </div>
    );
  const clock = spec.kind === 'date' || spec.kind === 'time' || spec.kind === 'datetime';
  const label = (
    <label className="fx-label" htmlFor={id}>
      {spec.label}
    </label>
  );
  const input =
    spec.kind === 'list' ? (
      <ListInput {...props} />
    ) : spec.kind === 'json' ? (
      <JsonInput {...props} />
    ) : (
      <ScalarInput {...props} />
    );
  return (
    <div
      className={`fx-field${spec.kind === 'list' || spec.kind === 'json' || spec.multiline ? ' fx-wide' : ''}`}
    >
      {clock ? (
        <div className="fx-head">
          {label}
          <Action
            label={spec.kind === 'date' ? 'Today' : 'Now'}
            name={spec.label}
            run={() => onChange(nowFor(spec))}
          />
        </div>
      ) : (
        label
      )}
      {spec.format === 'seed' ? (
        <div className="fx-with">
          {input}
          <Action
            label="Reroll"
            name={spec.label}
            run={() => {
              const r = crypto.getRandomValues(new Uint32Array(1))[0] % LIMITS.seedMax;
              onChange(r >= Number(value) ? r + 1 : r);
            }}
          />
        </div>
      ) : (
        input
      )}
      {(spec.syntax !== undefined || spec.kind === 'json') && (
        <div className="fx-acts">
          <OpenFile
            name={name}
            label={spec.label}
            take={(t) => (spec.kind === 'json' ? takeJson(t, onChange) : onChange(t))}
          />
        </div>
      )}
      {foot}
    </div>
  );
}
