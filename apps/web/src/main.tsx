import '@fontsource-variable/bricolage-grotesque/wght.css';
import 'formulast/tokens.css';
import './app.css';
import { initialInputs } from 'formulast';
import { categoryOf, fromQuery } from 'formulast/runtime';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Agents } from './Agents';
import { CategoryPage, HomePage, IndexPage } from './Catalog';
import { frameOrigin, indexOf, loadFormula, loadSite, Missing, type Site, useLoad } from './data';
import { warm } from './engine';
import { FormulaFrame } from './FormulaFrame';
import { FormulaPage } from './FormulaPage';
import { Icon, Mark } from './icons';
import { Failed, SearchBox, Suggestions, searchHref, Tile, useTitle, Waiting } from './parts';
import { go, Link, useUrl } from './router';

function NotFound({ site }: { site: Site }) {
  useTitle('Not found');
  return (
    <div className="wrap">
      <div className="empty lost">
        <span className="empty-mark" aria-hidden="true">
          ?
        </span>
        <h1>Page not found</h1>
        <p>There’s no formula or page at this address.</p>
        <Link className="button primary" href="/">
          Browse all formulas
        </Link>
        <Suggestions site={site} />
      </div>
    </div>
  );
}

/** Search from the header, with the best matches in a list below. */
function QuickFind({ site }: { site: Site }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const q = text.trim();
  const hits = useMemo(() => (q ? indexOf(site).search.find(q) : []), [site, q]);
  const top = hits.slice(0, 6);
  const shown = open && !!q;

  useEffect(() => {
    if (!shown) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [shown]);

  const leave = (to: string) => {
    setText('');
    setOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
    go(to);
  };

  return (
    <div className="quick" ref={box}>
      <SearchBox
        size="small"
        value={text}
        placeholder="Search calculators"
        role="combobox"
        aria-expanded={shown}
        aria-controls={shown ? 'quick-list' : undefined}
        aria-autocomplete="list"
        aria-activedescendant={shown && at >= 0 ? `quick-${at}` : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(v) => {
          setText(v);
          setAt(-1);
          setOpen(true);
        }}
        onSubmit={() => {
          if (!q) return;
          leave(at >= 0 && top[at] ? `/formulas/${top[at].id}` : searchHref(q));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setAt((i) => Math.max(-1, Math.min(top.length - 1, i + step)));
          } else if (e.key === 'Escape' && shown) {
            e.preventDefault();
            setOpen(false);
          }
        }}
      >
        {shown && (
          <div className="quick-pop">
            <div id="quick-list" role="listbox" aria-label="Matches">
              {top.map((e, i) => (
                <div
                  key={e.id}
                  id={`quick-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === at}
                  onPointerDown={(ev) => ev.preventDefault()}
                  onClick={() => leave(`/formulas/${e.id}`)}
                  onKeyDown={() => {}}
                >
                  <Tile category={e.category} size={32} />
                  <span>
                    <strong>{e.title}</strong>
                    <small>{categoryOf(e.category)?.title}</small>
                  </span>
                </div>
              ))}
            </div>
            {hits.length ? (
              <button
                type="button"
                className="quick-all"
                tabIndex={-1}
                onPointerDown={(ev) => ev.preventDefault()}
                onClick={() => leave(searchHref(q))}
              >
                {hits.length === 1 ? 'See the result' : `See all ${hits.length} results`}
                <Icon name="arrow" size={16} />
              </button>
            ) : (
              <p className="quick-none">Nothing matches “{q}”. Try other words.</p>
            )}
          </div>
        )}
      </SearchBox>
    </div>
  );
}

function App() {
  const url = useUrl();
  const site = useLoad('site', loadSite);
  const path = url.pathname.replace(/(.)\/$/, '$1');
  const [, kind, id, extra] = path.split('/');
  const q = (url.searchParams.get('q') ?? '').trim();
  const listing = path === '/' || path === '/formulas' || (kind === 'c' && !extra);
  let body = null;
  if (path === '/agents') body = <Agents site={site.data} />;
  else if (site.error)
    body = (
      <div className="wrap">
        <Failed retry={site.retry} />
      </div>
    );
  else if (site.data) {
    const s = site.data;
    if (path === '/') body = <HomePage site={s} query={q} />;
    else if (path === '/formulas') body = <IndexPage site={s} query={q} />;
    else if (kind === 'c' && !extra && categoryOf(id))
      body = <CategoryPage key={id} site={s} category={id} query={q} />;
    else if (kind === 'formulas' && !extra && indexOf(s).byId.has(id))
      body = <FormulaPage key={id} site={s} id={id} />;
    else body = <NotFound site={s} />;
  } else
    body = (
      <div className="wrap">
        <Waiting />
      </div>
    );
  const here = (on: boolean) => (on ? ('page' as const) : undefined);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top" data-quick={!listing || undefined}>
        <div className="wrap">
          <Link href="/" className="brand">
            <Mark />
            Formulast
          </Link>
          {!listing && site.data && <QuickFind key={path} site={site.data} />}
          <nav aria-label="Main">
            <Link href="/formulas" aria-current={here(path === '/formulas')}>
              All formulas
            </Link>
            <Link href="/agents" aria-current={here(path === '/agents')}>
              For agents
            </Link>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {body}
      </main>
      <footer className="foot">
        <div className="wrap">
          <div>
            <Link href="/" className="brand">
              <Mark size={24} />
              Formulast
            </Link>
            <p>Tested calculators for people and agents. Open source under the MIT license.</p>
          </div>
          <nav aria-label="Footer">
            <Link href="/">Home</Link>
            <Link href="/formulas">A to Z index</Link>
            <Link href="/agents">Connect an agent</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}

function Embed({ id }: { id: string }) {
  const box = useRef<HTMLDivElement>(null);
  const got = useLoad(id, async () => {
    warm();
    const origin = frameOrigin();
    if (origin) return { f: await loadFormula(id), origin };
    const site = await loadSite();
    return { f: await loadFormula(id, site.version), origin: site.frames };
  });
  useEffect(() => {
    if (parent === window) return;
    const tell = () =>
      parent.postMessage(
        {
          type: 'formulast:height',
          id,
          height: Math.ceil(box.current!.getBoundingClientRect().height),
        },
        '*',
      );
    const o = new ResizeObserver(tell);
    o.observe(box.current!);
    return () => o.disconnect();
  }, [id]);
  return (
    <div className="embed" ref={box}>
      {got.data ? (
        <>
          <FormulaFrame
            formula={got.data.f}
            origin={got.data.origin}
            inputs={fromQuery(got.data.f.inputs, location.search, initialInputs(got.data.f))}
            embed
          />
          <a className="credit" href={`/formulas/${id}`} target="_blank" rel="noreferrer">
            <Mark size={16} />
            Formulast
          </a>
        </>
      ) : got.error instanceof Missing ? (
        <p className="muted embed-note">This formula isn’t available.</p>
      ) : got.error ? (
        <Failed retry={got.retry} />
      ) : (
        <p className="muted embed-note">Loading…</p>
      )}
    </div>
  );
}

const embed = /^\/embed\/([a-z0-9-]+)\/?$/.exec(location.pathname);
if (embed) document.documentElement.classList.add('embedded');
createRoot(document.getElementById('root')!).render(embed ? <Embed id={embed[1]} /> : <App />);
