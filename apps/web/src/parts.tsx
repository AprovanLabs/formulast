import { categoryOf, type Entry, type Preview, SUGGESTIONS, subjectOf } from 'formulast/runtime';
import {
  type KeyboardEvent as KeyPress,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { indexOf, type Site } from './data';
import { Icon } from './icons';
import { Link } from './router';

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

export const searchHref = (q: string, base = '/') =>
  q.trim() ? `${base}?q=${encodeURIComponent(q.trim())}` : base;

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · Formulast` : 'Formulast: calculators for everything';
  }, [title]);
}

/** A category's drawing on a tile in its subject's color. */
export function Tile({ category, size = 40 }: { category: string; size?: number }) {
  return (
    <span
      className="tile"
      data-subject={subjectOf(category).id}
      style={{ width: size, height: size }}
    >
      <Icon name={category} size={Math.round(size * 0.55)} />
    </span>
  );
}

export function Copy({
  text,
  label = 'Copy',
  icon,
  className = 'button',
}: {
  text: string;
  label?: string;
  icon?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })
      }
    >
      {icon && <Icon name={done ? 'check' : icon} size={17} />}
      <span aria-live="polite">{done ? 'Copied' : label}</span>
    </button>
  );
}

export function Code({ text, title }: { text: string; title?: string }) {
  return (
    <div className="code" data-line={!text.includes('\n') && !title ? true : undefined}>
      {title && <div className="code-title">{title}</div>}
      <pre>{text}</pre>
      <Copy text={text} />
    </div>
  );
}

export function Failed({ retry }: { retry: () => void }) {
  return (
    <div className="empty" role="alert">
      <span className="empty-mark" aria-hidden="true">
        ≠
      </span>
      <p>Couldn’t reach Formulast. Check your connection and try again.</p>
      <button type="button" className="button primary" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function Waiting() {
  return (
    <p className="wait" role="status">
      Loading…
    </p>
  );
}

/** Text with the words of a search marked. */
function Marked({ text, query }: { text: string; query?: string }) {
  const ws = (query ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !SKIP.has(w));
  if (!ws.length) return text;
  const re = new RegExp(`\\b(${ws.slice(0, 8).join('|')})`, 'gi');
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}
const SKIP = new Set('the and for how what much many does can with from calculate'.split(' '));

/** What a preview's value describes, without labels that say nothing. */
export function captionOf(p: Preview) {
  return /^(result|answer|value|output|converted( value)?)$/i.test(p.label)
    ? p.example
    : `${p.label} · ${p.example}`;
}

/** Formulas as a list of cards. */
export function Rows({
  items,
  showCategory,
  query,
  lead,
}: {
  items: Entry[];
  showCategory?: boolean;
  query?: string;
  /** Sets the first one apart as the best match. */
  lead?: boolean;
}) {
  return (
    <ul className="rows">
      {items.map((e, i) => (
        <li key={e.id} data-lead={(lead && i === 0) || undefined}>
          <Link href={`/formulas/${e.id}`} data-subject={subjectOf(e.category).id}>
            {showCategory && <Tile category={e.category} size={lead && i === 0 ? 52 : 40} />}
            <span className="row-text">
              {lead && i === 0 && <span className="row-flag">Top result</span>}
              <span className="row-title">
                <Marked text={e.title} query={query} />
              </span>
              <span className="row-sum">
                <Marked text={e.summary} query={query} />
              </span>
              {!(lead && i === 0) && (showCategory || e.preview) && (
                <span className="row-foot">
                  {showCategory && <span className="row-cat">{categoryOf(e.category)?.title}</span>}
                  {e.preview && (
                    <span className="row-eg" aria-hidden="true">
                      <span>{e.preview.example}</span>
                      <b>{e.preview.value}</b>
                    </span>
                  )}
                </span>
              )}
              {lead && i === 0 && <span className="row-cat">{categoryOf(e.category)?.title}</span>}
            </span>
            {lead &&
              i === 0 &&
              (e.preview ? (
                <span className="row-sample" aria-hidden="true">
                  <span>{e.preview.example}</span>
                  <strong>{e.preview.value}</strong>
                  <span>{e.preview.label}</span>
                </span>
              ) : (
                <span className="row-go">
                  <Icon name="arrow" size={22} />
                </span>
              ))}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SearchBox({
  value,
  onChange,
  onSubmit,
  placeholder,
  size,
  shortcut = true,
  children,
  ...aria
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder: string;
  size: 'big' | 'mid' | 'small';
  shortcut?: boolean;
  children?: ReactNode;
  [k: `aria-${string}`]: string | boolean | undefined;
  role?: string;
  onKeyDown?: (e: KeyPress<HTMLInputElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const own = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shortcut) return;
    const key = (e: KeyboardEvent) => {
      const typing = ((e.composedPath()[0] ?? e.target) as HTMLElement).closest(
        'input, textarea, select',
      );
      if ((e.key === '/' && !typing) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        own.current?.focus();
        own.current?.select();
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [shortcut]);
  const { onKeyDown, ...rest } = aria;
  return (
    <search className="find" data-size={size}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Icon name="search" size={size === 'big' ? 24 : 19} />
        <input
          ref={own}
          type="search"
          className="search"
          aria-label="Search formulas"
          placeholder={placeholder}
          value={value}
          maxLength={200}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            onKeyDown?.(e);
            if (!e.defaultPrevented && e.key === 'Escape') onChange('');
          }}
          {...rest}
        />
        {value ? (
          <button
            type="button"
            className="clear"
            aria-label="Clear search"
            onClick={() => {
              onChange('');
              own.current?.focus();
            }}
          >
            <Icon name="close" size={18} />
          </button>
        ) : (
          shortcut && <kbd title="Press / to search">/</kbd>
        )}
      </form>
      {children}
    </search>
  );
}

/** Suggested searches that find something in this catalog. */
function suggestionsOf(site: Site) {
  const { search } = indexOf(site);
  return SUGGESTIONS.filter((s) => search.find(s).length).slice(0, 4);
}

export function Suggestions({ site, label = 'Try' }: { site: Site; label?: string }) {
  const list = useMemo(() => suggestionsOf(site), [site]);
  if (!list.length) return null;
  return (
    <p className="suggest">
      <span>{label}</span>
      {list.map((s) => (
        <Link key={s} className="chip" href={searchHref(s)}>
          {s}
        </Link>
      ))}
    </p>
  );
}
