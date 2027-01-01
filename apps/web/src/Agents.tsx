import { isScalar } from 'formulast';
import { trialsOf } from 'formulast/runtime';
import { loadFormula, type Site, useLoad } from './data';
import { Icon } from './icons';
import { Code, plural, useTitle } from './parts';
import { Link } from './router';

const STEPS = [
  ['search_tools', 'Find', 'Find formulas by keyword, such as “monthly loan payment”.'],
  ['tool_info', 'Read', 'Read a formula’s inputs, units, assumptions, and worked examples.'],
  ['call_tool', 'Run', 'Run it with your inputs and get exact results back.'],
  ['list_tools', 'List', 'List every formula, optionally grouped by category.'],
];

const round = (v: unknown) => (typeof v === 'number' ? Number(v.toFixed(4)) : v);

/** A real call and its answer, taken from the catalog. */
function Sample({ site }: { site: Site }) {
  const entry = trialsOf(site.formulas, 1)[0]?.entry;
  const got = useLoad(entry?.id ?? '', () =>
    entry ? loadFormula(entry.id, site.version) : Promise.reject(new Error('none')),
  );
  const f = got.data;
  if (!f?.initial.ok) return null;
  const out = Object.fromEntries(
    Object.entries(f.initial.outputs)
      .filter(([k, v]) => f.outputs[k] && isScalar(f.outputs[k]) && v !== null)
      .slice(0, 4)
      .map(([k, v]) => [k, round(v)]),
  );
  return (
    <div className="beyond-code">
      <Code
        title="call_tool"
        text={JSON.stringify({ tool_name: f.tool, arguments: f.examples[0].inputs }, null, 2)}
      />
      <Code
        title={`Part of the result: ${f.examples[0].title}`}
        text={JSON.stringify({ data: out }, null, 2)}
      />
    </div>
  );
}

export function Agents({ site }: { site?: Site }) {
  useTitle('For agents');
  const url = `${location.origin}/mcp`;
  return (
    <>
      <div className="hero agents-hero">
        <div className="wrap hero-in">
          <div className="hero-copy">
            <p className="kicker">MCP server · No account or key</p>
            <h1>Give your AI agent a calculator</h1>
            <p className="lede">
              {site
                ? `Each of these ${plural(site.formulas.length, 'formula')}`
                : 'Every formula here'}{' '}
              is also a tool your agent can call. Results come from tested code, so the same inputs
              always give the same answer.
            </p>
            <Code title="Add this address as a remote MCP server" text={url} />
          </div>
          {site && <Sample site={site} />}
        </div>
      </div>
      <div className="wrap">
        <section className="block">
          <div className="block-head">
            <div>
              <h2>Four tools cover everything</h2>
              <p className="muted">
                Your agent’s context stays small however large the library grows.
              </p>
            </div>
          </div>
          <ol className="steps">
            {STEPS.map(([name, verb, text]) => (
              <li key={name}>
                <h3>{verb}</h3>
                <code>{name}</code>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <div className="below agents-below">
          <section className="prose">
            <h2>Connect with JSON</h2>
            <p>For clients configured with a JSON file, add this entry.</p>
            <Code
              text={JSON.stringify({ mcpServers: { formulast: { type: 'http', url } } }, null, 2)}
            />
            <p>Each formula’s page shows a ready-made call under “Use from an agent”.</p>
            <Link className="button primary" href="/formulas">
              Browse formulas
              <Icon name="arrow" size={17} />
            </Link>
          </section>
          <section className="reuse">
            <h2>Conventions</h2>
            <dl className="rules">
              <div>
                <dt>Percentages</dt>
                <dd>In points, so 6 means 6%.</dd>
              </div>
              <div>
                <dt>Dates</dt>
                <dd>Written YYYY-MM-DD.</dd>
              </div>
              <div>
                <dt>Results</dt>
                <dd>
                  Every result is <code>{'{ data, meta }'}</code>, with units and a link in{' '}
                  <code>meta</code>.
                </dd>
              </div>
              <div>
                <dt>What if</dt>
                <dd>
                  Add <code>what_if</code> to <code>call_tool</code> to compare scenarios, sweep
                  inputs, work backward from a result, or run a batch.
                </dd>
              </div>
              <div>
                <dt>Mistakes</dt>
                <dd>
                  Unknown or out-of-range inputs are refused with a message saying what to fix.
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
