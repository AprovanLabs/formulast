import {
  formatValue,
  initialInputs,
  isScalar,
  pointerOf,
  resolved,
  type Values,
  withDefaults,
} from 'formulast';
import { categoryOf, fromQuery, type Loaded, toQuery } from 'formulast/runtime';
import { useEffect, useMemo, useState } from 'react';
import { Rows } from './Catalog';
import { loadFormula, type Site, useLoad } from './data';
import { warm } from './engine';
import { FormulaFrame } from './FormulaFrame';
import { Link } from './router';

export function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="button"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })
      }
    >
      {done ? 'Copied' : label}
    </button>
  );
}

export function Code({ text }: { text: string }) {
  return (
    <div className="code">
      <pre>{text}</pre>
      <Copy text={text} />
    </div>
  );
}

export function Failed({ retry }: { retry: () => void }) {
  return (
    <div className="empty" role="alert">
      <p>Couldn’t reach Formulast. Check your connection and try again.</p>
      <button type="button" className="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function FormulaPage({ site, id }: { site: Site; id: string }) {
  const got = useLoad(id, () => loadFormula(id, site.version));
  const entry = site.formulas.find((e) => e.id === id)!;
  useEffect(() => {
    warm();
    document.title = `${entry.title} · Formulast`;
  }, [entry]);
  return (
    <article className="formula">
      <header className="intro">
        <Link className="crumb" href={`/c/${entry.category}`}>
          {categoryOf(entry.category)?.title}
        </Link>
        <h1>{entry.title}</h1>
        <p className="lede">{entry.summary}</p>
      </header>
      {got.error ? (
        <Failed retry={got.retry} />
      ) : got.data ? (
        <Body site={site} f={got.data} />
      ) : (
        <p className="muted wait">Loading…</p>
      )}
    </article>
  );
}

/** Inputs that differ from what the formula opens with. */
function changed(f: Loaded, now: Values): Values {
  const start = initialInputs(f);
  return Object.fromEntries(
    Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(start[k])),
  );
}

function Body({ site, f }: { site: Site; f: Loaded }) {
  const [start, setStart] = useState(() => ({
    inputs: fromQuery(f.inputs, location.search, initialInputs(f)),
    revision: 0,
  }));
  const [now, setNow] = useState<Values>(() => ({ ...initialInputs(f), ...start.inputs }));
  const [tab, setTab] = useState<'embed' | 'agent'>('embed');
  const diff = useMemo(() => changed(f, now), [f, now]);
  const query = toQuery(f.inputs, diff);
  const path = `/formulas/${f.id}`;
  const link = `${location.origin}${path}${query ? `?${query}` : ''}`;
  const related = f.related.map((id) => site.formulas.find((e) => e.id === id)).filter((e) => !!e);

  useEffect(() => {
    const t = setTimeout(() => {
      if (location.pathname.replace(/\/$/, '') === path)
        history.replaceState(null, '', query && query.length < 4000 ? `${path}?${query}` : path);
    }, 300);
    return () => clearTimeout(t);
  }, [query, path]);

  const open = (inputs: Values) => {
    setStart((s) => ({ inputs, revision: s.revision + 1 }));
    setNow({ ...initialInputs(f), ...inputs });
  };
  const attr = query.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const embed = `<div data-formulast="${f.id}" data-title="${f.title.replace(/"/g, '&quot;')}"${query ? ` data-inputs="${attr}"` : ''}></div>\n<script src="${location.origin}/embed.js" async></script>`;
  const call = JSON.stringify({ tool_name: f.tool, arguments: now }, null, 2);
  const active = f.examples.findIndex((e) => {
    const want = withDefaults(f.inputs, e.inputs);
    return (
      JSON.stringify(want) ===
      JSON.stringify(Object.fromEntries(Object.keys(want).map((k) => [k, now[k]])))
    );
  });

  return (
    <>
      <fieldset className="examples" aria-label="Examples">
        <span className="muted">Examples</span>
        {f.examples.map((e, i) => (
          <button
            key={e.title}
            type="button"
            aria-pressed={i === active}
            onClick={() => open(withDefaults(f.inputs, e.inputs))}
          >
            {e.title}
          </button>
        ))}
        <span className="spacer" />
        <Copy text={link} label="Copy link" />
      </fieldset>
      <div className="stage">
        <FormulaFrame
          formula={f}
          origin={site.frames}
          inputs={start.inputs}
          revision={start.revision}
          onChange={setNow}
        />
      </div>

      <div className="below">
        <div className="prose">
          <section>
            <h2>About</h2>
            {f.about.split(/\n\n+/).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
          {f.equation && (
            <section>
              <h2>Formula</h2>
              <pre className="equation">{f.equation}</pre>
            </section>
          )}
          <section>
            <h2>Worked examples</h2>
            <ul className="worked">
              {f.examples.map((e) => {
                const given = withDefaults(f.inputs, e.inputs);
                const s = resolved(f, given);
                return (
                  <li key={e.title}>
                    <strong>{e.title}</strong>
                    <span className="muted">{brief(s.inputs, e.inputs)}</span>
                    <span>{brief(s.outputs, e.outputs, pointerOf(f))}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          {f.sources?.length ? (
            <section>
              <h2>Sources</h2>
              <ul className="plain">
                {f.sources.map((s) => (
                  <li key={s.title}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noreferrer">
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <aside>
          <div className="tabs" role="tablist">
            {(['embed', 'agent'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
              >
                {t === 'embed' ? 'Embed' : 'Use from an agent'}
              </button>
            ))}
          </div>
          {tab === 'embed' ? (
            <div role="tabpanel">
              <p>Paste this into any web page. It opens with the values you entered.</p>
              <Code text={embed} />
              <p className="links">
                <a
                  href={`/embed/${f.id}${query ? `?${query}` : ''}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open embed
                </a>
                <a href={`/api/formulas/${f.id}/widget`} download>
                  Download widget file
                </a>
              </p>
            </div>
          ) : (
            <div role="tabpanel">
              <p>
                Connect to <code>{location.origin}/mcp</code> and send this to{' '}
                <code>call_tool</code>.
              </p>
              <Code text={call} />
              <p className="links">
                <Link href="/agents">How to connect</Link>
              </p>
            </div>
          )}
          {related.length > 0 && (
            <section className="related">
              <h2>Related</h2>
              <Rows items={related} />
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function brief(specs: Loaded['inputs'], v: Partial<Values>, skip?: string) {
  return Object.entries(v)
    .filter(([k, x]) => specs[k] && k !== skip && x !== null)
    .slice(0, 4)
    .map(([k, x]) => {
      const s = specs[k];
      if (isScalar(s)) return `${s.label}: ${formatValue(s, x)}`;
      const n = (x as unknown[]).length;
      return `${s.label}: ${n} ${s.kind === 'table' ? (n === 1 ? 'row' : 'rows') : 'values'}`;
    })
    .join(' · ');
}
