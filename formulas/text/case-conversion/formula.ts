import { check, defineFormula, f } from 'formulast';

const STYLES = {
  camel: 'camelCase',
  pascal: 'PascalCase',
  snake: 'snake_case',
  constant: 'CONSTANT_CASE',
  kebab: 'kebab-case',
  dot: 'dot.case',
  title: 'Title Case',
  sentence: 'Sentence case',
  lower: 'lowercase',
  upper: 'UPPERCASE',
  slug: 'url-slug',
} as const;
type Style = keyof typeof STYLES;

const SMALL = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'in',
  'nor',
  'of',
  'on',
  'or',
  'the',
  'to',
  'vs',
  'via',
]);

/** Splits identifiers and prose into words. */
function split(s: string): string[] {
  return s
    .replace(/['’]/g, '')
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
}

const cap = (w: string) => {
  const n = (w.codePointAt(0) ?? 0) > 0xffff ? 2 : 1;
  return w.slice(0, n).toUpperCase() + w.slice(n);
};

function convert(line: string, w: string[], style: Style): string {
  if (style === 'lower') return line.toLowerCase();
  if (style === 'upper') return line.toUpperCase();
  switch (style) {
    case 'camel':
      return w.map((x, i) => (i ? cap(x) : x)).join('');
    case 'pascal':
      return w.map(cap).join('');
    case 'snake':
      return w.join('_');
    case 'constant':
      return w.join('_').toUpperCase();
    case 'kebab':
      return w.join('-');
    case 'dot':
      return w.join('.');
    case 'title':
      return w.map((x, i) => (i > 0 && i < w.length - 1 && SMALL.has(x) ? x : cap(x))).join(' ');
    case 'sentence': {
      return cap(w.join(' '));
    }
    default:
      return w
        .join('-')
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .replace(/ß/g, 'ss')
        .replace(/æ/g, 'ae')
        .replace(/œ/g, 'oe')
        .replace(/ø/g, 'o')
        .replace(/ł/g, 'l')
        .replace(/đ/g, 'd');
  }
}

export default defineFormula({
  title: 'Case conversion',
  summary: 'Rewrites text as camelCase, snake_case, kebab-case, Title Case, and other styles.',
  about:
    'Convert names between programming conventions or tidy a heading. Words are split at spaces, punctuation, and changes of case, so parseHTTPResponse becomes parse, http, response. Each line is converted on its own. Lowercase and uppercase keep the original punctuation; the other styles drop it. Title Case leaves short English joining words in lowercase. The URL slug also strips accents from Latin letters.',
  tags: [
    'camelcase',
    'snake case',
    'kebab case',
    'pascal case',
    'title case',
    'uppercase',
    'lowercase',
    'slug',
    'case converter',
    'how to convert to snake case',
  ],
  inputs: {
    text: f.text({ label: 'Text', multiline: true, maxLength: 2000 }),
    style: f.choice<Style>({ label: 'Convert to', default: 'snake', options: STYLES }),
  },
  outputs: {
    result: f.text({ label: 'Converted' }),
    camelCase: f.text({ label: 'camelCase' }),
    pascalCase: f.text({ label: 'PascalCase' }),
    snakeCase: f.text({ label: 'snake_case' }),
    constantCase: f.text({ label: 'CONSTANT_CASE' }),
    kebabCase: f.text({ label: 'kebab-case' }),
    titleCase: f.text({ label: 'Title Case' }),
    sentenceCase: f.text({ label: 'Sentence case' }),
  },
  compute: ({ text, style }) => {
    check(text.trim(), 'Enter some text to convert.', 'text');
    const lines = text.split(/\r?\n/);
    const words = lines.map((l) => split(l).map((x) => x.toLowerCase()));
    const all = (s: Style) => lines.map((l, i) => convert(l, words[i], s)).join('\n');
    return {
      result: all(style),
      camelCase: all('camel'),
      pascalCase: all('pascal'),
      snakeCase: all('snake'),
      constantCase: all('constant'),
      kebabCase: all('kebab'),
      titleCase: all('title'),
      sentenceCase: all('sentence'),
    };
  },
  examples: [
    {
      title: 'Field name',
      inputs: { text: 'maxRetryCountPerRequest', style: 'snake' },
      outputs: {
        result: 'max_retry_count_per_request',
        pascalCase: 'MaxRetryCountPerRequest',
        constantCase: 'MAX_RETRY_COUNT_PER_REQUEST',
        kebabCase: 'max-retry-count-per-request',
        titleCase: 'Max Retry Count Per Request',
        sentenceCase: 'Max retry count per request',
      },
    },
    {
      title: 'Acronyms',
      inputs: { text: 'parseHTTPResponse v2', style: 'kebab' },
      outputs: { result: 'parse-http-response-v2', camelCase: 'parseHttpResponseV2' },
    },
    {
      title: 'Book title',
      inputs: { text: 'the lord of the rings', style: 'title' },
      outputs: { result: 'The Lord of the Rings' },
    },
    {
      title: 'Slug with accents',
      inputs: { text: 'Crème brûlée: the chef’s guide!', style: 'slug' },
      outputs: { result: 'creme-brulee-the-chefs-guide' },
    },
    {
      title: 'Several lines',
      inputs: { text: 'first_name\nlast_name', style: 'camel' },
      outputs: { result: 'firstName\nlastName' },
    },
  ],
});
