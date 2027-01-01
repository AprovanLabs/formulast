import { CATEGORIES, categoryOf, createSearch, type Entry, type Search } from 'formulast/runtime';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Site } from './data';
import { go, Link } from './router';

const searches = new WeakMap<Site, Search>();
const searchOf = (site: Site) => {
  let s = searches.get(site);
  if (!s) {
    s = createSearch(site.formulas);
    searches.set(site, s);
  }
  return s;
};
const PAGE = 60;

export function Rows({ items, showCategory }: { items: Entry[]; showCategory?: boolean }) {
  return (
    <ul className="rows">
      {items.map((e) => (
        <li key={e.id}>
          <Link href={`/formulas/${e.id}`}>
            <span className="row-title">{e.title}</span>
            <span className="row-sum">{e.summary}</span>
            {showCategory && <span className="row-cat">{categoryOf(e.category)?.title}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CatalogPage({
  site,
  category,
  query,
}: {
  site: Site;
  category?: string;
  query: string;
}) {
  const [text, setText] = useState(query);
  const [shown, setShown] = useState(PAGE);
  const input = useRef<HTMLInputElement>(null);
  const base = category ? `/c/${category}` : '/';
  const cat = category ? categoryOf(category) : undefined;

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of site.formulas) m.set(e.category, (m.get(e.category) ?? 0) + 1);
    return m;
  }, [site]);
  const cats = CATEGORIES.filter((c) => counts.has(c.id));
  const q = text.trim();
  const hits = useMemo(() => searchOf(site).find(q, category), [site, q, category]);
  const href = (path: string) => (q ? `${path}?q=${encodeURIComponent(q)}` : path);

  useEffect(() => {
    document.title = cat ? `${cat.title} · Formulast` : 'Formulast';
  }, [cat]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, select')) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const change = (v: string) => {
    setText(v);
    setShown(PAGE);
    go(v.trim() ? `${base}?q=${encodeURIComponent(v.trim())}` : base, true);
  };

  const grouped = !q && !category;
  return (
    <div className="catalog">
      <header className="intro">
        <h1>{cat ? cat.title : 'Formulas you can trust'}</h1>
        <p className="lede">
          {cat
            ? cat.summary
            : 'Tested calculators for everyday and specialist questions. Use them here, embed them on your site, or give them to an agent.'}
        </p>
        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (q && hits[0]) go(`/formulas/${hits[0].id}`);
            }}
          >
            <input
              ref={input}
              type="search"
              className="search"
              aria-label="Search formulas"
              placeholder={
                cat
                  ? `Search ${cat.title.toLowerCase()}`
                  : `Search ${site.formulas.length} formulas`
              }
              value={text}
              maxLength={200}
              autoComplete="off"
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && change('')}
            />
          </form>
        </search>
      </header>
      <div className="browse">
        <nav className="cats" aria-label="Categories">
          <select
            aria-label="Category"
            value={category ?? ''}
            onChange={(e) => go(href(e.target.value ? `/c/${e.target.value}` : '/'))}
          >
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({counts.get(c.id)})
              </option>
            ))}
          </select>
          <ul>
            <li>
              <Link href={href('/')} aria-current={!category ? 'page' : undefined}>
                <span>All formulas</span>
                <span className="count">{site.formulas.length}</span>
              </Link>
            </li>
            {cats.map((c) => (
              <li key={c.id}>
                <Link
                  href={href(`/c/${c.id}`)}
                  aria-current={category === c.id ? 'page' : undefined}
                >
                  <span>{c.title}</span>
                  <span className="count">{counts.get(c.id)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="results">
          {grouped ? (
            cats.map((c) => {
              const items = hits.filter((e) => e.category === c.id);
              return (
                <section key={c.id} className="group">
                  <h2>
                    <Link href={`/c/${c.id}`}>{c.title}</Link>
                    {items.length > 6 && (
                      <Link className="more" href={`/c/${c.id}`}>
                        All {items.length}
                      </Link>
                    )}
                  </h2>
                  <Rows items={items.slice(0, 6)} />
                </section>
              );
            })
          ) : (
            <>
              <p className="muted tally" role="status">
                {hits.length === 1 ? '1 formula' : `${hits.length} formulas`}
                {q && ` for “${q}”`}
              </p>
              {hits.length ? (
                <Rows items={hits.slice(0, shown)} showCategory={!category} />
              ) : (
                <div className="empty">
                  <p>Nothing matches that search. Try fewer or more general words.</p>
                  {category && q && (
                    <Link href={`/?q=${encodeURIComponent(q)}`}>Search all categories</Link>
                  )}
                </div>
              )}
              {hits.length > shown && (
                <button type="button" className="button" onClick={() => setShown(shown + PAGE)}>
                  Show more
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
