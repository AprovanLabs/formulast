import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { problem } from '../core/evaluate';
import { maxItems, maxText, type Spec, type Value } from '../core/fields';
import { readNumber, readNumbers } from './edit';

const show = (v: unknown) => (v === null || v === undefined || Number.isNaN(v) ? '' : String(v));

interface Props {
  spec: Spec;
  value: Value | undefined;
  onChange: (v: Value) => void;
  id?: string;
  label?: string;
  invalid?: boolean;
  describedBy?: string;
  placeholder?: string;
}

/** Keeps typed text while it still means the current value. */
function useDraft<T>(value: T, write: (v: T) => string, read: (t: string) => T) {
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
  const read = (t: string) => (t.trim() === '' && spec.optional ? null : readNumber(t));
  const [text, set] = useDraft<number | null>(value as number | null, show, read);
  const put = (t: string) => {
    set(t);
    onChange(read(t) as Value);
  };
  return (
    <span className="fx-affix" data-invalid={invalid || undefined}>
      {spec.format === 'money' && <span className="fx-pre">$</span>}
      <input
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        inputMode={spec.min !== undefined && spec.min < 0 ? 'text' : 'decimal'}
        autoComplete="off"
        value={text}
        placeholder={placeholder ?? (spec.optional ? 'Optional' : undefined)}
        onChange={(e) => put(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          const now = read(text);
          if (now === null || Number.isNaN(now)) return;
          e.preventDefault();
          const step = (spec.step ?? 1) * (e.shiftKey ? 10 : 1);
          let next = Number((now + (e.key === 'ArrowUp' ? step : -step)).toPrecision(12));
          next = Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, next));
          put(String(next));
        }}
      />
      {(spec.format === 'percent' || spec.unit) && (
        <span className="fx-post">{spec.format === 'percent' ? '%' : spec.unit}</span>
      )}
    </span>
  );
}

function ScalarInput(p: Props) {
  const { spec, value, onChange, id, label, invalid, describedBy } = p;
  const common = {
    id,
    'aria-label': label,
    'aria-invalid': invalid || undefined,
    'aria-describedby': describedBy,
  };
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
          {Object.entries(spec.options!).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      );
    case 'date':
      return (
        <input
          {...common}
          type="date"
          className="fx-input"
          max="9999-12-31"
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
      return spec.multiline ? <textarea rows={4} {...props} /> : <input type="text" {...props} />;
    }
  }
}

function ListInput({ spec, value, onChange, id, invalid, describedBy }: Props) {
  const numbers = spec.of!.kind === 'number';
  const read = (t: string): (number | string)[] =>
    numbers
      ? readNumbers(t)
      : t
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean);
  const [text, set] = useDraft<(number | string)[]>(
    (value as any[]) ?? [],
    (v) => v.join(numbers ? ', ' : '\n'),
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

const blank = (s: Spec): Value =>
  s.default !== undefined
    ? s.default
    : s.optional
      ? null
      : s.kind === 'number'
        ? Math.min(s.max ?? 0, Math.max(s.min ?? 0, 0))
        : s.kind === 'boolean'
          ? false
          : s.kind === 'choice'
            ? Object.keys(s.options!)[0]
            : s.kind === 'date'
              ? '2027-01-01'
              : '';

/** The unit of a column, shown once in its heading. */
const unitOf = (c: Spec) => (c.format === 'percent' ? '%' : c.format === 'money' ? '$' : c.unit);
const heading = (c: Spec) => {
  const u = unitOf(c);
  return u && !c.label.includes(`(${u})`) ? `${c.label} (${u})` : c.label;
};
const bare = (c: Spec): Spec =>
  c.kind === 'number' ? { ...c, unit: undefined, format: undefined } : c;

/** Room a cell needs, in characters, so its longest value shows in full. */
function room(c: Spec, rows: Record<string, Value>[], k: string) {
  if (c.kind === 'boolean') return 3;
  if (c.kind === 'date') return 13;
  const texts = c.kind === 'choice' ? Object.values(c.options!) : rows.map((r) => show(r[k]));
  const longest = Math.max(c.optional ? 8 : 0, ...texts.map((t) => t.length));
  if (c.kind === 'choice') return Math.min(18, longest + 3);
  return c.kind === 'number'
    ? Math.min(14, Math.max(5, longest + 1))
    : Math.min(16, Math.max(8, longest));
}

function TableInput({ spec, value, onChange }: Props) {
  const rows = (value as Record<string, Value>[]) ?? [];
  const cols = Object.entries(spec.columns!);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(Infinity);
  // Measured once per opening, so typing never reflows the table.
  const [needs] = useState(() => Object.fromEntries(cols.map(([k, c]) => [k, room(c, rows, k)])));
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setWidth(el.clientWidth);
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const need = cols.reduce((t, [k]) => t + needs[k] * 9.5 + 26, 28);
  const stack = cols.length > 2 && width < need;
  return (
    <div className="fx-grid" ref={box} data-stack={stack || undefined}>
      <div className="fx-scroll">
        <table>
          <thead>
            <tr>
              {cols.map(([k, c]) => (
                <th key={k} scope="col">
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
                  <td key={k} data-kind={c.kind}>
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
              : Object.fromEntries(cols.map(([k, c]) => [k, blank(c)])),
          ] as Value)
        }
      >
        Add row
      </button>
    </div>
  );
}

export function FieldInput({
  spec,
  value,
  onChange,
  error,
  placeholder,
}: Props & { error?: string }) {
  const id = useId();
  const note = `${id}-n`;
  const hint =
    spec.help ??
    (spec.kind === 'list'
      ? spec.of!.kind === 'number'
        ? `Separate numbers with commas or spaces${spec.of!.unit ? `, in ${spec.of!.unit}` : ''}.`
        : 'One item per line.'
      : undefined);
  const props = {
    spec,
    value,
    onChange,
    id,
    placeholder,
    invalid: !!error,
    describedBy: hint || error ? note : undefined,
  };
  const foot = (hint || error) && (
    <div id={note} className={error ? 'fx-error' : 'fx-help'}>
      {error ?? hint}
    </div>
  );
  if (spec.kind === 'table')
    return (
      <fieldset className="fx-field fx-wide">
        <legend className="fx-label">{spec.label}</legend>
        <TableInput {...props} />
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
  return (
    <div className={`fx-field${spec.kind === 'list' || spec.multiline ? ' fx-wide' : ''}`}>
      <label className="fx-label" htmlFor={id}>
        {spec.label}
      </label>
      {spec.kind === 'list' ? <ListInput {...props} /> : <ScalarInput {...props} />}
      {foot}
    </div>
  );
}
