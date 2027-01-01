import {
  byName,
  categoryOf,
  type Entry,
  questionsOf,
  subjectOf,
  topicsOf,
} from 'formulast/runtime';
import { useEffect, useMemo, useRef, useState } from 'react';
import { indexOf, type Site } from './data';
import { Hero, Home } from './Home';
import { Icon } from './icons';
import { plural, Rows, SearchBox, Suggestions, searchHref, Tile, useTitle } from './parts';
import { go, Link } from './router';

const PAGE = 48;

/** The text in a search box, kept in step with the address. */
function useQuery(query: string, base: string) {
  const [text, setText] = useState(query);
  // Follow the address when it changes from outside, as with the site's own links.
  useEffect(() => {
    setText((t) => (t.trim() === query ? t : query));
  }, [query]);
  const change = (v: string) => {
    setText(v);
    go(searchHref(v, base), true);
  };
  return { text, q: text.trim(), change };
}

function More({ left, onMore }: { left: number; onMore: () => void }) {
  if (left <= 0) return null;
  return (
    <div className="more-row">
      <button type="button" className="button" onClick={onMore}>
        Show more ({left.toLocaleString('en')} left)
      </button>
    </div>
  );
}

function usePaged(key: string) {
  const [at, set] = useState({ key, n: PAGE });
  const n = at.key === key ? at.n : PAGE;
  return [n, () => set({ key, n: n + PAGE })] as const;
}

function NoMatch({ site, q, category }: { site: Site; q: string; category?: string }) {
  const elsewhere = category ? indexOf(site).search.find(q).length : 0;
  const picks = useMemo(() => questionsOf(site.formulas, 4), [site]);
  return (
    <div className="empty">
      <span className="empty-mark" aria-hidden="true">
        ∅
      </span>
      <h2>Nothing matches “{q}”</h2>
      <p>
        {elsewhere
          ? `There ${elsewhere === 1 ? 'is 1 match' : `are ${elsewhere} matches`} in other categories.`
          : 'Check the spelling, or try fewer or more general words.'}
      </p>
      {category ? (
        <Link className="button primary" href={searchHref(q)}>
          Search all categories
        </Link>
      ) : (
        <Suggestions site={site} />
      )}
      {!elsewhere && picks.length > 0 && (
        <div className="empty-picks">
          <h3>Or start with one of these</h3>
          <Rows items={picks.map((p) => p.entry)} showCategory />
        </div>
      )}
    </div>
  );
}

/** Categories in their subjects, beside a list. */
function Side({
  site,
  current,
  q,
  counts,
}: {
  site: Site;
  current?: string;
  q: string;
  counts?: Map<string, number>;
}) {
  const ix = indexOf(site);
  const count = (id: string) => (counts ? (counts.get(id) ?? 0) : (ix.in.get(id)?.length ?? 0));
  const total = counts ? [...counts.values()].reduce((a, b) => a + b, 0) : site.formulas.length;
  const all = q ? '/' : '/formulas';
  const side = useRef<HTMLDivElement>(null);
  // Keep the current category in view inside the list without moving the page.
  useEffect(() => {
    const box = side.current;
    const on = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && on && current) box.scrollTop = Math.max(0, on.offsetTop - box.clientHeight / 2);
  }, [current]);
  return (
    <nav className="cats" aria-label="Categories">
      <select
        aria-label="Category"
        value={current ?? ''}
        onChange={(e) => go(searchHref(q, e.target.value ? `/c/${e.target.value}` : all))}
      >
        <option value="">All categories ({total})</option>
        {ix.subjects.map(({ subject, categories }) => {
          const shown = categories.filter((c) => count(c.id) || c.id === current);
          return shown.length ? (
            <optgroup key={subject.id} label={subject.title}>
              {shown.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({count(c.id)})
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
      <div className="side" ref={side}>
        <Link href={searchHref(q, all)} aria-current={!current ? 'page' : undefined}>
          <span>{q ? 'All results' : 'All formulas'}</span>
          <span className="count">{total}</span>
        </Link>
        {ix.subjects.map(({ subject, categories }) => {
          const shown = categories.filter((c) => count(c.id) || c.id === current);
          if (!shown.length) return null;
          return (
            <div key={subject.id} data-subject={subject.id}>
              <h2>{subject.title}</h2>
              <ul>
                {shown.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={searchHref(q, `/c/${c.id}`)}
                      aria-current={current === c.id ? 'page' : undefined}
                    >
                      <Icon name={c.id} size={17} />
                      <span>{c.title}</span>
                      <span className="count">{count(c.id)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

function tally(items: Entry[]) {
  const m = new Map<string, number>();
  for (const e of items) m.set(e.category, (m.get(e.category) ?? 0) + 1);
  return m;
}

function Results({ site, q, hits }: { site: Site; q: string; hits: Entry[] }) {
  const [n, more] = usePaged(q);
  const counts = useMemo(() => tally(hits), [hits]);
  return (
    <div className="wrap browse" data-alone={!hits.length || undefined}>
      {hits.length > 0 && <Side site={site} q={q} counts={counts} />}
      <div className="results">
        <p className="tally" role="status">
          <strong>{plural(hits.length, 'result')}</strong> for “{q}”
        </p>
        {hits.length ? (
          <Rows items={hits.slice(0, n)} showCategory query={q} lead />
        ) : (
          <NoMatch site={site} q={q} />
        )}
        <More left={hits.length - n} onMore={more} />
      </div>
    </div>
  );
}

/** The home page, which turns into search results while there is a query. */
export function HomePage({ site, query }: { site: Site; query: string }) {
  const { text, q, change } = useQuery(query, '/');
  const hits = useMemo(() => (q ? indexOf(site).search.find(q) : []), [site, q]);
  useTitle(q ? `${q}` : undefined);
  return (
    <>
      <Hero site={site} searching={!!q}>
        <SearchBox
          size="big"
          value={text}
          onChange={change}
          placeholder={`Search ${plural(site.formulas.length, 'calculator')}`}
          onSubmit={() => hits[0] && go(`/formulas/${hits[0].id}`)}
        />
      </Hero>
      {q ? <Results site={site} q={q} hits={hits} /> : <Home site={site} />}
    </>
  );
}

const letterOf = (e: Entry) => {
  const c = e.title.normalize('NFKD').charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};
const INDEX_PAGE = 600;

/** Every formula from A to Z. */
export function IndexPage({ site, query }: { site: Site; query: string }) {
  const { text, q, change } = useQuery(query, '/formulas');
  const ix = indexOf(site);
  const [letter, setLetter] = useState('');
  const [n, setN] = useState(INDEX_PAGE);
  useTitle(q || 'All formulas');
  const all = useMemo(() => byName(site.formulas), [site]);
  const letters = useMemo(() => [...new Set(all.map(letterOf))].sort(), [all]);
  const hits = useMemo(() => (q ? ix.search.find(q) : []), [ix, q]);
  const list = letter ? all.filter((e) => letterOf(e) === letter) : all;
  const groups = new Map<string, Entry[]>();
  for (const e of list.slice(0, n)) {
    const l = letterOf(e);
    const g = groups.get(l);
    if (g) g.push(e);
    else groups.set(l, [e]);
  }
  return (
    <>
      <header className="band">
        <div className="wrap band-in">
          <div>
            <h1>All formulas</h1>
            <p className="lede">
              {plural(site.formulas.length, 'calculator')} in{' '}
              {plural(ix.in.size, 'category', 'categories')}, from A to Z.
            </p>
          </div>
          <SearchBox
            size="mid"
            value={text}
            onChange={change}
            placeholder="Search every formula"
            onSubmit={() => hits[0] && go(`/formulas/${hits[0].id}`)}
          />
        </div>
      </header>
      {q ? (
        <Results site={site} q={q} hits={hits} />
      ) : (
        <div className="wrap browse">
          <Side site={site} q="" />
          <div className="results">
            <fieldset className="letters" aria-label="First letter">
              <button type="button" aria-pressed={!letter} onClick={() => setLetter('')}>
                All
              </button>
              {letters.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={letter === l}
                  onClick={() => setLetter(letter === l ? '' : l)}
                >
                  {l}
                </button>
              ))}
            </fieldset>
            <div className="az">
              {[...groups].map(([l, items]) => (
                <section key={l}>
                  <h2>{l}</h2>
                  <ul>
                    {items.map((e) => (
                      <li key={e.id} data-subject={subjectOf(e.category).id}>
                        <Link href={`/formulas/${e.id}`} title={categoryOf(e.category)?.title}>
                          {e.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <More left={list.length - n} onMore={() => setN(n + INDEX_PAGE)} />
          </div>
        </div>
      )}
    </>
  );
}

export function CategoryPage({
  site,
  category,
  query,
}: {
  site: Site;
  category: string;
  query: string;
}) {
  const cat = categoryOf(category)!;
  const subject = subjectOf(category);
  const ix = indexOf(site);
  const items = ix.in.get(category) ?? [];
  const { text, q, change } = useQuery(query, `/c/${category}`);
  const [topic, setTopic] = useState('');
  const [az, setAz] = useState(false);
  useTitle(cat.title);

  const topics = useMemo(() => topicsOf(items), [items]);
  const chosen = topics.find((t) => t.id === topic);
  const found = useMemo(() => (q ? ix.search.find(q) : []), [ix, q]);
  const hits = useMemo(() => {
    if (q) return ix.search.find(q, category);
    const some = chosen ? items.filter((e) => chosen.ids.has(e.id)) : items;
    return az ? byName(some) : some;
  }, [ix, q, category, chosen, items, az]);
  const counts = useMemo(() => {
    if (!q) return undefined;
    const m = tally(found);
    if (hits.length) m.set(category, hits.length);
    return m;
  }, [q, found, hits, category]);
  const [n, more] = usePaged(`${q}|${topic}|${az}`);
  const siblings = ix.subjects.find((s) => s.subject === subject)?.categories ?? [];

  return (
    <>
      <header className="band tinted" data-subject={subject.id}>
        <div className="wrap band-in">
          <div className="band-head">
            <Tile category={category} size={64} />
            <div>
              <nav className="crumbs" aria-label="Breadcrumb">
                <Link href="/">Home</Link>
                <span aria-hidden="true">/</span>
                <span>{subject.title}</span>
              </nav>
              <h1>{cat.title}</h1>
              <p className="lede">{cat.summary}</p>
            </div>
          </div>
          {items.length > 0 && (
            <SearchBox
              size="mid"
              value={text}
              onChange={change}
              placeholder={`Search ${plural(items.length, 'formula')} here`}
              onSubmit={() => q && hits[0] && go(`/formulas/${hits[0].id}`)}
            />
          )}
        </div>
      </header>
      <div className="wrap browse">
        <Side site={site} current={category} q={q} counts={counts} />
        <div className="results">
          {!items.length ? (
            <div className="empty">
              <span className="empty-mark" aria-hidden="true">
                ∅
              </span>
              <h2>No formulas here yet</h2>
              <p>This category is still being filled in.</p>
              <Link className="button primary" href="/formulas">
                Browse all formulas
              </Link>
            </div>
          ) : (
            <>
              {!q && topics.length > 0 && (
                <fieldset className="topics" aria-label="Topics">
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={!chosen}
                    onClick={() => setTopic('')}
                  >
                    All
                  </button>
                  {topics.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="chip"
                      aria-pressed={chosen === t}
                      onClick={() => setTopic(chosen === t ? '' : t.id)}
                    >
                      {t.title} <span className="count">{t.ids.size}</span>
                    </button>
                  ))}
                </fieldset>
              )}
              <div className="bar">
                <p className="tally" role="status">
                  <strong>{plural(hits.length, q ? 'result' : 'formula')}</strong>
                  {q && ` for “${q}”`}
                  {q && hits.length > 0 && found.length > hits.length && (
                    <>
                      {' · '}
                      <Link href={searchHref(q)}>{found.length} in all categories</Link>
                    </>
                  )}
                </p>
                {!q && items.length > 4 && (
                  <label className="sort">
                    Sort
                    <select
                      value={az ? 'az' : 'top'}
                      onChange={(e) => setAz(e.target.value === 'az')}
                    >
                      <option value="top">Popular first</option>
                      <option value="az">A to Z</option>
                    </select>
                  </label>
                )}
              </div>
              {hits.length ? (
                <Rows items={hits.slice(0, n)} query={q} />
              ) : (
                <NoMatch site={site} q={q} category={category} />
              )}
              <More left={hits.length - n} onMore={more} />
              {!q && siblings.length > 1 && (
                <section className="nearby">
                  <h2>More in {subject.title}</h2>
                  <ul>
                    {siblings
                      .filter((c) => c.id !== category)
                      .map((c) => (
                        <li key={c.id}>
                          <Link href={`/c/${c.id}`}>
                            <Tile category={c.id} size={34} />
                            {c.title}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
