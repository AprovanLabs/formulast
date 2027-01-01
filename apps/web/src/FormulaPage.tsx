import {
  formatValue,
  type Grid,
  holdsNull,
  initialInputs,
  isScalar,
  leadOf,
  pointerOf,
  resolved,
  type Values,
  withDefaults,
} from 'formulast';
import { categoryOf, changedQuery, type Loaded, linkInputs, subjectOf } from 'formulast/runtime';
import { useEffect, useRef, useState } from 'react';
import { indexOf, loadFormula, type Site, useLoad } from './data';
import { warm } from './engine';
import { FormulaFrame } from './FormulaFrame';
import { Icon } from './icons';
import { Code, Copy, Failed, plural, Rows, Tile, useTitle, Waiting } from './parts';
import { Link } from './router';
import { WhatIfBar } from './whatif/Bar';

export function FormulaPage({ site, id }: { site: Site; id: string }) {
  const got = useLoad(id, () => loadFormula(id, site.version));
  const entry = indexOf(site).byId.get(id)!;
  useTitle(entry.title);
  useEffect(warm, []);
  return (
    <article className="formula" data-subject={subjectOf(entry.category).id}>
      <header className="band tinted slim">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/c/${entry.category}`} className="crumb">
              <Tile category={entry.category} size={26} />
              {categoryOf(entry.category)?.title}
            </Link>
          </nav>
          <h1>{entry.title}</h1>
          <p className="lede">{entry.summary}</p>
        </div>
      </header>
      <div className="wrap formula-in">
        {got.error ? (
          <Failed retry={got.retry} />
        ) : got.data ? (
          <Body site={site} f={got.data} />
        ) : (
          <div className="stage">
            <Waiting />
          </div>
        )}
      </div>
    </article>
  );
}

function Body({ site, f }: { site: Site; f: Loaded }) {
  const [start, setStart] = useState(() => ({
    inputs: linkInputs(f, location.search),
    revision: 0,
  }));
  const [now, setNow] = useState<Values>(() => ({ ...initialInputs(f), ...start.inputs }));
  const [tab, setTab] = useState<'embed' | 'agent'>('embed');
  const stage = useRef<HTMLDivElement>(null);
  const query = changedQuery(f, now);
  const path = `/formulas/${f.id}`;
  const link = `${location.origin}${path}${query ? `?${query}` : ''}`;
  const ix = indexOf(site);
  const related = f.related.map((id) => ix.byId.get(id)).filter((e) => !!e);
  const peers = ix.in.get(f.category)?.length ?? 0;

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
      <div className="stage" ref={stage}>
        <div className="stage-bar">
          <fieldset className="examples" aria-label="Examples">
            <span className="examples-label">Examples</span>
            {f.examples.map((e, i) => (
              <button
                key={e.title}
                type="button"
                className="chip"
                aria-pressed={i === active}
                onClick={() => open(withDefaults(f.inputs, e.inputs))}
              >
                {e.title}
              </button>
            ))}
          </fieldset>
          <Copy text={link} label="Copy link" icon="link" />
        </div>
        <FormulaFrame
          formula={f}
          origin={site.frames}
          inputs={start.inputs}
          revision={start.revision}
          onChange={setNow}
        />
        <WhatIfBar
          formula={f}
          inputs={now}
          load={(inputs) => {
            open(inputs);
            const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
            stage.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
          }}
        />
      </div>

      <div className="below">
        <div className="prose">
          <section>
            <h2>How it works</h2>
            {f.about.split(/\n\n+/).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
          {f.equation && (
            <section>
              <h2>The formula</h2>
              <pre className="equation">{f.equation}</pre>
            </section>
          )}
          <section>
            <h2>Worked examples</h2>
            <p className="muted">This calculator is tested against each of these.</p>
            <ul className="worked">
              {f.examples.map((e) => {
                const given = withDefaults(f.inputs, e.inputs);
                const s = resolved(f, given, e.outputs);
                const lead = leadOf(f, given, e.outputs);
                const ins = pairs(s.inputs, e.inputs);
                const outs = pairs(s.outputs, e.outputs, pointerOf(f), lead);
                return (
                  <li key={e.title}>
                    <div className="worked-head">
                      <h3>{e.title}</h3>
                      <button
                        type="button"
                        className="link"
                        aria-label={`Load example: ${e.title}`}
                        onClick={() => {
                          open(given);
                          const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
                          stage.current?.scrollIntoView({
                            behavior: still ? 'auto' : 'smooth',
                            block: 'start',
                          });
                        }}
                      >
                        Load
                      </button>
                    </div>
                    <div className="worked-io">
                      <dl>
                        {ins.map(([k, v], i) => (
                          <div key={i}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                      <Icon name="arrow" size={18} />
                      <dl className="worked-out">
                        {!outs.length && f.checks?.length ? (
                          <div>
                            <dt>Checked</dt>
                            <dd>{f.checks[0]}</dd>
                          </div>
                        ) : null}
                        {outs.map(([k, v], i) => (
                          <div key={i}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          {f.sources?.length ? (
            <section>
              <h2>Sources</h2>
              <ul className="sources">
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
        <aside className="reuse" aria-label="Use elsewhere">
          <h2>Use it elsewhere</h2>
          <div className="tabs" role="tablist">
            {(['embed', 'agent'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`tab-${t}`}
                aria-controls="reuse-panel"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                  const next = t === 'embed' ? 'agent' : 'embed';
                  setTab(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }}
              >
                <Icon name={t === 'embed' ? 'code' : 'agent'} size={17} />
                {t === 'embed' ? 'Embed' : 'Use from an agent'}
              </button>
            ))}
          </div>
          {tab === 'embed' ? (
            <div role="tabpanel" id="reuse-panel" aria-labelledby="tab-embed">
              <p>Paste this into any web page. It opens with the values you entered.</p>
              <Code text={embed} />
              <p className="links">
                <a
                  href={`/embed/${f.id}${query ? `?${query}` : ''}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="open" size={16} />
                  Open embed
                </a>
                <a href={`/api/formulas/${f.id}/widget`} download>
                  <Icon name="down" size={16} />
                  Download widget file
                </a>
              </p>
            </div>
          ) : (
            <div role="tabpanel" id="reuse-panel" aria-labelledby="tab-agent">
              <p>
                Connect to <code>{location.origin}/mcp</code> and send this to{' '}
                <code>call_tool</code>.
              </p>
              <Code text={call} />
              <p className="links">
                <Link href="/agents">
                  How to connect
                  <Icon name="arrow" size={16} />
                </Link>
              </p>
            </div>
          )}
        </aside>
      </div>

      {(related.length > 0 || peers > 1) && (
        <section className="related block">
          <div className="block-head">
            <h2>Related calculators</h2>
            {peers > 1 && (
              <Link className="button" href={`/c/${f.category}`}>
                All {plural(peers, 'formula')} in {categoryOf(f.category)?.title}
                <Icon name="arrow" size={17} />
              </Link>
            )}
          </div>
          {related.length > 0 && <Rows items={related} showCategory />}
        </section>
      )}
    </>
  );
}

function pairs(
  specs: Loaded['inputs'],
  v: Partial<Values>,
  skip?: string,
  lead?: string,
): [string, string][] {
  const keys = Object.keys(v).filter(
    (k) => specs[k] && k !== skip && (v[k] !== null || holdsNull(specs[k])) && !specs[k].hidden,
  );
  if (lead && keys.includes(lead)) keys.unshift(...keys.splice(keys.indexOf(lead), 1));
  return keys.slice(0, 3).map((k) => {
    const s = specs[k];
    const x = v[k];
    if (isScalar(s)) {
      const t = formatValue(s, x);
      return [s.label, t.length > 80 ? `${t.slice(0, 79)}…` : t];
    }
    if (s.kind === 'json') return [s.label, 'JSON'];
    if (s.kind === 'grid') {
      const g = x as Partial<Grid>;
      return [s.label, g.rows ? plural(g.rows.length, 'row') : 'Grid'];
    }
    const n = (x as unknown[]).length;
    return [s.label, s.kind === 'table' ? plural(n, 'row') : plural(n, 'value')];
  });
}
