import {
  categoryOf,
  changedQuery,
  type Picked,
  questionsOf,
  subjectOf,
  trialsOf,
} from 'formulast/runtime';
import { type ReactNode, useMemo, useState } from 'react';
import { indexOf, loadFormula, type Site, useLoad } from './data';
import { FormulaFrame } from './FormulaFrame';
import { Icon } from './icons';
import { Code, captionOf, plural, Suggestions, Tile } from './parts';
import { go, Link } from './router';

const trials = (site: Site) => trialsOf(site.formulas, 4);

function Trial({ site, picks }: { site: Site; picks: Picked[] }) {
  const [at, setAt] = useState(0);
  const { entry } = picks[at];
  const got = useLoad(entry.id, () => loadFormula(entry.id, site.version));
  const [now, setNow] = useState<{ id: string; query: string }>();
  const query = now?.id === entry.id ? now.query : '';
  return (
    <section className="trial" aria-label="Try a calculator">
      <div className="trial-top">
        <span className="live">Try one now</span>
        <fieldset className="trial-tabs" aria-label="Calculator to try">
          {picks.map((p, i) => (
            <button key={p.entry.id} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>
              {p.ask}
            </button>
          ))}
        </fieldset>
      </div>
      <div className="trial-card">
        <div className="trial-head">
          <Icon name={entry.category} size={20} />
          <h2>{entry.title}</h2>
          <Link href={`/formulas/${entry.id}${query ? `?${query}` : ''}`}>
            Full calculator
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        <div className="trial-body">
          {got.data ? (
            <FormulaFrame
              key={entry.id}
              formula={got.data}
              origin={site.frames}
              inputs={{}}
              compact
              onChange={(v) => {
                const f = got.data!;
                const s = changedQuery(f, v);
                setNow({ id: f.id, query: s.length < 2000 ? s : '' });
              }}
            />
          ) : got.error ? (
            <p className="trial-wait">
              This calculator didn’t load.{' '}
              <button type="button" className="link" onClick={got.retry}>
                Try again
              </button>
            </p>
          ) : (
            <p className="trial-wait">Loading…</p>
          )}
        </div>
      </div>
    </section>
  );
}

export function Hero({
  site,
  searching,
  children,
}: {
  site: Site;
  searching: boolean;
  children: ReactNode;
}) {
  const picks = useMemo(() => trials(site), [site]);
  const ix = indexOf(site);
  return (
    <div className="hero" data-searching={searching || undefined}>
      <div className="wrap hero-in">
        <div className="hero-copy">
          {searching ? (
            <h1 className="hidden">Search results</h1>
          ) : (
            <>
              <p className="kicker">
                {plural(site.formulas.length, 'free calculator')} · No sign-up
              </p>
              <h1>What do you want to work out?</h1>
              <p className="lede">
                Formulast is a library of calculators for money, home, health, science, and more.
                Search for what you need, enter your numbers, and see the answer instantly.
              </p>
            </>
          )}
          {children}
          {!searching && <Suggestions site={site} />}
          {!searching && ix.subjects.length > 1 && (
            <nav className="jump" aria-label="Subjects">
              {ix.subjects.map(({ subject }) => (
                <a key={subject.id} href={`#s-${subject.id}`} data-subject={subject.id}>
                  {subject.title}
                </a>
              ))}
            </nav>
          )}
        </div>
        {!searching && picks.length > 0 && <Trial site={site} picks={picks} />}
      </div>
    </div>
  );
}

const SHELF = 8;

export function Home({ site }: { site: Site }) {
  const ix = indexOf(site);
  const questions = useMemo(
    () =>
      questionsOf(
        site.formulas,
        SHELF * 3,
        trials(site).map((t) => t.entry.id),
      ),
    [site],
  );
  const [turn, setTurn] = useState(0);
  const turns = Math.max(1, Math.floor(questions.length / SHELF));
  const shelf = questions.slice(turn * SHELF, turn * SHELF + SHELF);
  const sample = questions[0]?.entry ?? site.formulas[0];

  if (!site.formulas.length)
    return (
      <div className="wrap">
        <div className="empty">
          <h2>No formulas yet</h2>
          <p>The catalog is empty for now. Check back soon.</p>
        </div>
      </div>
    );

  return (
    <>
      <div className="wrap">
        <ul className="promise">
          <li>
            <Icon name="shield" size={22} />
            <span>
              <strong>Tested answers.</strong> Every formula is checked against worked examples.
            </span>
          </li>
          <li>
            <Icon name="bolt" size={22} />
            <span>
              <strong>Instant and private.</strong> Calculations run in your browser.
            </span>
          </li>
          <li>
            <Icon name="code" size={22} />
            <span>
              <strong>Open to inspect.</strong> Each page explains how the answer is worked out.
            </span>
          </li>
        </ul>

        {shelf.length > 0 && (
          <section className="block">
            <div className="block-head">
              <h2>Popular questions</h2>
              {turns > 1 && (
                <button
                  type="button"
                  className="button"
                  onClick={() => setTurn((turn + 1) % turns)}
                >
                  <Icon name="shuffle" size={17} />
                  Show others
                </button>
              )}
            </div>
            <ul className="asks">
              {shelf.map(({ entry: e, ask }) => (
                <li key={e.id}>
                  <Link href={`/formulas/${e.id}`} data-subject={subjectOf(e.category).id}>
                    <span className="ask-cat">
                      <Tile category={e.category} size={30} />
                      {categoryOf(e.category)?.title}
                    </span>
                    <span className="ask-q">{ask}</span>
                    {e.preview ? (
                      <span className="ask-a">
                        <strong>{e.preview.value}</strong>
                        <span>{captionOf(e.preview)}</span>
                      </span>
                    ) : (
                      <span className="ask-a">
                        <span>{e.summary}</span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="block" id="browse">
          <div className="block-head">
            <div>
              <h2>Browse by subject</h2>
              <p className="muted">
                {plural(site.formulas.length, 'calculator')} across{' '}
                {plural(ix.in.size, 'category', 'categories')}
              </p>
            </div>
            <div className="actions">
              <button
                type="button"
                className="button"
                onClick={() => {
                  const e = site.formulas[Math.floor(Math.random() * site.formulas.length)];
                  go(`/formulas/${e.id}`);
                }}
              >
                Surprise me
              </button>
              <Link className="button primary" href="/formulas">
                See all A to Z
                <Icon name="arrow" size={17} />
              </Link>
            </div>
          </div>
          <nav className="subjects" aria-label="Categories">
            {ix.subjects.map(({ subject, categories, count }) => (
              <section
                key={subject.id}
                id={`s-${subject.id}`}
                className="group"
                data-subject={subject.id}
              >
                <header>
                  <h3>{subject.title}</h3>
                  <p>{subject.summary}</p>
                  <span className="group-count">{plural(count, 'calculator')}</span>
                </header>
                <ul>
                  {categories.map((c) => {
                    const items = ix.in.get(c.id)!;
                    return (
                      <li key={c.id}>
                        <Link href={`/c/${c.id}`}>
                          <Tile category={c.id} size={38} />
                          <span className="group-text">
                            <span className="group-title">{c.title}</span>
                            <span className="group-eg" aria-hidden="true">
                              {items
                                .slice(0, 3)
                                .map((e) => e.title)
                                .join(', ')}
                            </span>
                          </span>
                          <span className="count">{items.length}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
        </section>
      </div>

      <section className="beyond">
        <div className="wrap beyond-in">
          <div>
            <h2>Take any calculator with you</h2>
            <p className="lede">
              The same tested formula works on your own website and inside AI assistants.
            </p>
            <ul className="ways">
              <li>
                <Icon name="link" size={22} />
                <div>
                  <h3>Share a link</h3>
                  <p>Every calculator’s link keeps the numbers you entered.</p>
                </div>
              </li>
              <li>
                <Icon name="code" size={22} />
                <div>
                  <h3>Embed it on your site</h3>
                  <p>Copy two lines of HTML from any calculator page.</p>
                </div>
              </li>
              <li>
                <Icon name="agent" size={22} />
                <div>
                  <h3>Give it to an AI agent</h3>
                  <p>Connect once and your assistant can use the whole library.</p>
                </div>
              </li>
            </ul>
            <div className="actions">
              <Link className="button sun" href="/agents">
                Connect an agent
                <Icon name="arrow" size={17} />
              </Link>
              {sample && (
                <Link className="button ghost" href={`/formulas/${sample.id}`}>
                  Open an example
                </Link>
              )}
            </div>
          </div>
          <div className="beyond-code">
            <Code title="Agent connection (MCP)" text={`${location.origin}/mcp`} />
            {sample && (
              <Code
                title={`Embed: ${sample.title}`}
                text={`<div data-formulast="${sample.id}"></div>\n<script src="${location.origin}/embed.js" async></script>`}
              />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
