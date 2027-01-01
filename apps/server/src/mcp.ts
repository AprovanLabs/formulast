import { ENGINE, type Executor } from '@aprovan/rules-sandbox/host';
import { type McpRequestContext, McpServer } from '@modelcontextprotocol/server';
import { leadOf, resolved, type Spec, type Values, withDefaults } from 'formulast';
import {
  type Entry,
  fitting,
  type Loaded,
  objectSchema,
  type RunFailure,
  runFormula,
  runQuery,
  toolName,
} from 'formulast/runtime';
import { BUDGET } from './config';
import type { Store } from './store';
import { brief, compile, validator } from './validate';
import { analyse, unitsFor, WHAT_IF_HELP, WHAT_IF_SCHEMA } from './whatif';

const STATUS = {
  invalid_argument: 400,
  not_found: 404,
  rate_limited: 429,
  internal: 500,
  unavailable: 503,
};
type Code = keyof typeof STATUS;

export class ToolError extends Error {
  constructor(
    readonly code: Code,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(brief(message));
  }
  body() {
    return {
      error: { code: this.code, message: this.message, status: STATUS[this.code], ...this.extra },
    };
  }
}

const CODES: Record<RunFailure, Code> = {
  invalid: 'invalid_argument',
  limit: 'invalid_argument',
  busy: 'unavailable',
  internal: 'internal',
};

const nameOf = (e: Entry) => toolName(e.category, e.id);

const unitOf = (s: Spec) =>
  s.format === 'percent' ? '%' : s.format === 'duration' ? 's' : (s.currency ?? s.unit);

/** The unit of each output of one run, with table columns as `table.column`. */
function unitsOf(outputs: Record<string, Spec>) {
  const out: Record<string, string> = {};
  const put = (k: string, s: Spec) => {
    const u = unitOf(s);
    if (u) out[k] = u;
  };
  for (const [k, s] of Object.entries(outputs)) {
    put(k, s.of ?? s);
    for (const [c, col] of Object.entries(s.columns ?? {})) put(`${k}.${c}`, col);
  }
  return out;
}

export function descriptor(f: Loaded, origin: string) {
  const [namespace, operation] = f.tool.split('.');
  const inputSchema = objectSchema(f.inputs, true);
  const count = f.solve?.count;
  const solve =
    f.solve &&
    (typeof count === 'object'
      ? `Of ${f.solve.inputs.join(', ')}, give exactly ${Object.entries(count)
          .flatMap(([k, m]) =>
            Object.entries(m).flatMap(([v, n]) => (n ? [`${n} when ${k} is ${v}`] : [])),
          )
          .join(', ')}.`
      : `Give exactly ${count} of: ${f.solve.inputs.join(', ')}.`);
  const stages =
    f.steps &&
    `Inputs in order: ${f.steps.map((st) => `${st.title} (${st.inputs.join(', ')})`).join('; ')}.`;
  if (solve || stages) inputSchema.description = [solve, stages].filter(Boolean).join(' ');
  const description = [
    `${f.title}. ${f.summary}`,
    f.about,
    f.equation && `Formula:\n${f.equation}`,
    f.caution && `Caution: ${f.caution}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    name: f.tool,
    namespace,
    operation,
    title: f.title,
    summary: f.summary,
    description,
    effect: 'observation',
    inputSchema,
    outputSchema: objectSchema(f.outputs, false),
    examples: f.examples
      .slice(0, 3)
      .map((e) => ({ title: e.title, arguments: e.inputs, result: e.outputs })),
    ...(f.sources?.length ? { sources: f.sources } : {}),
    url: `${origin}/formulas/${f.id}`,
  };
}

const str = (description: string, maxLength = 200) => ({ type: 'string', maxLength, description });
const obj = (properties: object, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const PROVIDER = str("Only this category, such as 'finance'.", 40);
const TOOL = str("The tool name from search_tools, such as 'finance.loanPayment'.", 120);

interface Tool {
  name: string;
  title: string;
  description: string;
  input: object;
  data: object;
  /** `exec` replaces the executor the tools were made with. */
  run(
    args: any,
    exec?: Executor,
  ):
    | Promise<{ data: unknown; meta?: Record<string, unknown> }>
    | { data: unknown; meta?: Record<string, unknown> };
}

export function toolsFor(store: Store, exec: Executor, origin: string): Tool[] {
  const categories = [...new Set(store.catalog.formulas.map((e) => e.category))];
  const category = (p?: string) => {
    if (!p) return undefined;
    if (!categories.includes(p))
      throw new ToolError(
        'invalid_argument',
        `Unknown provider "${p}". Use one of: ${categories.join(', ')}.`,
      );
    return p;
  };
  const lookup = (name: string) => {
    const e = store.find(name);
    if (e) return store.get(e.id)!.loaded;
    const guess = store.search
      .find(name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[._]/g, ' '))
      .slice(0, 3)
      .map(nameOf);
    throw new ToolError(
      'not_found',
      `Unknown tool "${name}".${guess.length ? ` Did you mean ${guess.join(', ')}?` : ' Use search_tools to find one.'}`,
    );
  };

  return [
    {
      name: 'list_tools',
      title: 'List formulas',
      description: `List formula tool names without schemas. Filter by provider (category) or group by it. Categories: ${categories.join(', ')}.`,
      input: obj({
        provider: PROVIDER,
        group_by: {
          type: 'string',
          enum: ['provider'],
          description: "Pass 'provider' to group names by category.",
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: BUDGET.listLimit,
          description: `Most names to return (default ${BUDGET.listLimit}).`,
        },
        offset: { type: 'integer', minimum: 0, description: 'Names to skip, for paging.' },
      }),
      data: { anyOf: [{ type: 'array', items: { type: 'string' } }, { type: 'object' }] },
      run({ provider, group_by, limit = BUDGET.listLimit, offset = 0 }) {
        const all = store.search.find('', category(provider));
        const page = all.slice(offset, offset + limit);
        const meta = {
          total: all.length,
          ...(offset + limit < all.length ? { nextOffset: offset + limit } : {}),
        };
        if (!group_by) return { data: page.map(nameOf), meta };
        const groups: Record<string, string[]> = {};
        for (const e of page) {
          groups[e.category] ??= [];
          groups[e.category].push(nameOf(e));
        }
        return { data: groups, meta };
      },
    },
    {
      name: 'search_tools',
      title: 'Search formulas',
      description:
        'Find formulas by keyword or a short question, best match first. Returns names and summaries.',
      input: obj(
        {
          query: str("What to calculate, such as 'monthly mortgage payment'."),
          provider: PROVIDER,
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: BUDGET.searchLimit,
            description: 'Most results to return (default 10).',
          },
        },
        ['query'],
      ),
      data: { type: 'array', items: { type: 'object' } },
      run({ query, provider, limit = 10 }) {
        const hits = store.search.find(query, category(provider));
        return {
          data: hits.slice(0, limit).map((e) => ({
            name: nameOf(e),
            summary: `${e.title}: ${e.summary}`,
            effect: 'observation',
          })),
          meta: { total: hits.length },
        };
      },
    },
    {
      name: 'tool_info',
      title: 'Describe a formula',
      description:
        'Get the input and output schemas, units, assumptions, and worked examples of one formula. Read this before call_tool.',
      input: obj({ tool_name: TOOL }, ['tool_name']),
      data: { type: 'object' },
      run: ({ tool_name }) => ({ data: descriptor(lookup(tool_name), origin) }),
    },
    {
      name: 'call_tool',
      title: 'Run a formula',
      description:
        'Run one formula with the given arguments. Returns the outputs in `data` and their units in `meta`. The same arguments always give the same result. Percentages are in points: 6 means 6%. ' +
        WHAT_IF_HELP,
      input: obj(
        {
          tool_name: TOOL,
          arguments: { type: 'object', description: 'Inputs named in inputSchema from tool_info.' },
          what_if: WHAT_IF_SCHEMA,
        },
        ['tool_name', 'arguments'],
      ),
      data: { type: 'object' },
      async run({ tool_name, arguments: args, what_if }, on = exec) {
        const f = lookup(tool_name);
        if (what_if !== undefined) {
          const w = await analyse(on, f, args, what_if);
          if (!w.ok) throw new ToolError(CODES[w.kind], w.error, w.field ? { field: w.field } : {});
          const r = w.result;
          // An analysis can finish though some shared inputs are unusable.
          const given = fitting(f.inputs, args) as Values;
          const shown: Values =
            r.type === 'seek' && r.status === 'found' ? { ...given, [r.input]: r.value! } : given;
          const q = runQuery(f, shown);
          const units = unitsFor(f, given, r, w.used, unitsOf, w.reads);
          return {
            data: r,
            meta: {
              tool: f.tool,
              ...(Object.keys(units).length ? { units } : {}),
              runs: w.runs,
              engine: ENGINE,
              url: `${origin}/formulas/${f.id}${q && q.length < 2000 ? `?${q}` : ''}`,
              ...(f.caution ? { caution: f.caution } : {}),
            },
          };
        }
        const r = await runFormula(on, f.program, args);
        if (!r.ok) throw new ToolError(CODES[r.kind], r.error, r.field ? { field: r.field } : {});
        const q = runQuery(f, args);
        const inputs = withDefaults(f.inputs, args as Values);
        const units = unitsOf(resolved(f, inputs, r.outputs).outputs);
        const headline = f.headline && leadOf(f, inputs, r.outputs);
        return {
          data: r.outputs,
          meta: {
            tool: f.tool,
            ...(Object.keys(units).length ? { units } : {}),
            ...(headline ? { headline } : {}),
            engine: ENGINE,
            url: `${origin}/formulas/${f.id}${q && q.length < 2000 ? `?${q}` : ''}`,
            ...(f.caution ? { caution: f.caution } : {}),
          },
        };
      },
    },
  ];
}

const INSTRUCTIONS =
  'Formulast runs vetted, deterministic formulas. Use search_tools to find one, tool_info to read its inputs, units, and examples, then call_tool to compute. Add what_if to call_tool to compare, sweep, seek a goal, or batch. Every result is { data, meta }. Prefer it over doing the arithmetic yourself. Percent inputs and outputs are in points (6 means 6%).';

/** Runs one tool call on behalf of a request. */
export type Caller = (run: (exec: Executor) => ReturnType<Tool['run']>) => ReturnType<Tool['run']>;

/** Builds a factory for MCP servers. Schemas compile once. */
export function mcpFactory(
  store: Store,
  exec: Executor,
  origin: string,
  callerOf?: (request: Request) => Caller | undefined,
) {
  const tools = toolsFor(store, exec, origin).map((t) => ({
    ...t,
    inputSchema: compile(t.input),
    outputSchema: compile({
      type: 'object',
      properties: { data: t.data, meta: { type: 'object' } },
      required: ['data', 'meta'],
    }),
  }));
  return (ctx?: McpRequestContext) => {
    const call: Caller = (ctx?.requestInfo && callerOf?.(ctx.requestInfo)) || ((run) => run(exec));
    const server = new McpServer(
      { name: 'formulast', version: '0.1.0' },
      // The tools never change while the server runs, so no client holds a stream open for changes.
      {
        instructions: INSTRUCTIONS,
        capabilities: { tools: { listChanged: false } },
        jsonSchemaValidator: validator,
      },
    );
    for (const t of tools)
      server.registerTool(
        t.name,
        {
          title: t.title,
          description: t.description,
          inputSchema: t.inputSchema,
          outputSchema: t.outputSchema,
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
        },
        async (args: Record<string, unknown>) => {
          try {
            const { data, meta = {} } = await call((on) => t.run(args, on));
            const result = { data, meta: { ...meta, catalog: store.catalog.version } };
            // One block holding the whole result, because some clients keep only the text
            // and parse it as a single JSON value.
            return {
              content: [{ type: 'text' as const, text: JSON.stringify(result) }],
              structuredContent: result,
            };
          } catch (e) {
            const err =
              e instanceof ToolError ? e : new ToolError('internal', 'Something went wrong.');
            if (!(e instanceof ToolError)) console.error(e);
            return {
              isError: true,
              content: [{ type: 'text' as const, text: JSON.stringify(err.body()) }],
            };
          }
        },
      );
    return server;
  };
}
