import '@fontsource-variable/inter/wght.css';
import './app.css';
import { initialInputs } from 'formulast';
import { categoryOf, fromQuery } from 'formulast/runtime';
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { CatalogPage } from './Catalog';
import { frameOrigin, loadFormula, loadSite, Missing, useLoad } from './data';
import { warm } from './engine';
import { FormulaFrame } from './FormulaFrame';
import { Code, Failed, FormulaPage } from './FormulaPage';
import { Link, useUrl } from './router';

function NotFound() {
  useEffect(() => {
    document.title = 'Not found · Formulast';
  }, []);
  return (
    <div className="intro narrow">
      <h1>Page not found</h1>
      <p className="lede">There’s no formula or page at this address.</p>
      <Link href="/">Browse all formulas</Link>
    </div>
  );
}

function Agents() {
  useEffect(() => {
    document.title = 'For agents · Formulast';
  }, []);
  const url = `${location.origin}/mcp`;
  return (
    <div className="narrow prose">
      <header className="intro">
        <h1>Formulas for agents</h1>
        <p className="lede">
          Every formula here is also a tool your agent can call. Results come from tested code, so
          the same inputs always give the same answer.
        </p>
      </header>
      <section>
        <h2>Connect</h2>
        <p>Add this address as a remote MCP server. No account or key is needed.</p>
        <Code text={url} />
        <p>For clients configured with JSON:</p>
        <Code
          text={JSON.stringify({ mcpServers: { formulast: { type: 'http', url } } }, null, 2)}
        />
      </section>
      <section>
        <h2>Tools</h2>
        <dl className="tools">
          <dt>search_tools</dt>
          <dd>Find formulas by keyword, such as “monthly loan payment”.</dd>
          <dt>tool_info</dt>
          <dd>Read a formula’s inputs, units, assumptions, and worked examples.</dd>
          <dt>call_tool</dt>
          <dd>Run it with your inputs.</dd>
          <dt>list_tools</dt>
          <dd>List every formula, optionally grouped by category.</dd>
        </dl>
      </section>
      <section>
        <h2>Conventions</h2>
        <ul>
          <li>Percentages are in points, so 6 means 6%.</li>
          <li>Dates are written YYYY-MM-DD.</li>
          <li>Unknown or out-of-range inputs are refused with a message saying what to fix.</li>
          <li>Each formula’s page shows a ready-made call under “Use from an agent”.</li>
        </ul>
      </section>
    </div>
  );
}

function App() {
  const url = useUrl();
  const site = useLoad('site', loadSite);
  const path = url.pathname.replace(/(.)\/$/, '$1');
  const [, kind, id, extra] = path.split('/');
  let body = null;
  if (path === '/agents') body = <Agents />;
  else if (site.error) body = <Failed retry={site.retry} />;
  else if (site.data) {
    const s = site.data;
    const q = url.searchParams.get('q') ?? '';
    if (path === '/' || path === '/formulas') body = <CatalogPage key="/" site={s} query={q} />;
    else if (kind === 'c' && !extra && categoryOf(id))
      body = <CatalogPage key={id} site={s} category={id} query={q} />;
    else if (kind === 'formulas' && !extra && s.formulas.some((e) => e.id === id))
      body = <FormulaPage key={id} site={s} id={id} />;
    else body = <NotFound />;
  } else body = <p className="muted wait">Loading…</p>;
  return (
    <>
      <header className="top">
        <div className="wrap">
          <Link href="/" className="brand">
            <img src="/favicon.svg" alt="" width="22" height="22" />
            Formulast
          </Link>
          <nav aria-label="Main">
            <Link href="/" aria-current={path !== '/agents' ? 'page' : undefined}>
              Formulas
            </Link>
            <Link href="/agents" aria-current={path === '/agents' ? 'page' : undefined}>
              For agents
            </Link>
          </nav>
        </div>
      </header>
      <main className="wrap">{body}</main>
      <footer className="wrap foot">Formulast · Open source under the MIT license</footer>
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
            Formulast
          </a>
        </>
      ) : got.error instanceof Missing ? (
        <p className="muted">This formula isn’t available.</p>
      ) : got.error ? (
        <Failed retry={got.retry} />
      ) : (
        <p className="muted">Loading…</p>
      )}
    </div>
  );
}

const embed = /^\/embed\/([a-z0-9-]+)\/?$/.exec(location.pathname);
createRoot(document.getElementById('root')!).render(embed ? <Embed id={embed[1]} /> : <App />);
