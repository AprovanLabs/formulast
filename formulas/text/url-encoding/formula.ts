import { check, defineFormula, f, refuse } from 'formulast';
import { fromUtf8, utf8 } from '../_shared/bytes';

const UNRESERVED = /[A-Za-z0-9\-._~]/;
const FORM = /[A-Za-z0-9*\-._]/;
const FULL = /[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=]/;

function encode(text: string, keep: RegExp, plus: boolean) {
  let out = '';
  for (const ch of text) {
    if (keep.test(ch)) out += ch;
    else if (plus && ch === ' ') out += '+';
    else for (const b of utf8(ch)) out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

function decode(text: string, plus: boolean, keepReserved: boolean): string {
  const t = plus ? text.replace(/\+/g, ' ') : text;
  if (/%(?![0-9a-fA-F]{2})/.test(t))
    refuse('A % must be followed by two hex digits, as in %20.', 'input');
  return t.replace(/(%[0-9a-fA-F]{2})+/g, (run) => {
    const bytes = run
      .slice(1)
      .split('%')
      .map((h) => parseInt(h, 16));
    const s = fromUtf8(bytes);
    if (s === null) refuse(`${run.slice(0, 24)} is not valid UTF-8.`, 'input');
    if (!keepReserved) return s;
    return s.replace(/[:/?#[\]@!$&'()*+,;=]/g, (c) => encode(c, UNRESERVED, false));
  });
}

function params(text: string) {
  const q = text.indexOf('?');
  let query = q >= 0 ? text.slice(q + 1) : text;
  if (q < 0 && !query.includes('=')) return [];
  query = query.split('#')[0];
  const loose = (s: string) => {
    try {
      return decode(s, true, false);
    } catch {
      return s;
    }
  };
  return query
    .split('&')
    .filter(Boolean)
    .slice(0, 100)
    .map((p) => {
      const i = p.indexOf('=');
      return i < 0
        ? { name: loose(p), value: '' }
        : { name: loose(p.slice(0, i)), value: loose(p.slice(i + 1)) };
    });
}

export default defineFormula({
  title: 'URL encoding',
  summary: 'Percent-encodes text for use in a URL, decodes it, and lists query parameters.',
  about:
    'Percent-encoding replaces characters that have special meaning in a URL with % and their UTF-8 bytes in hex. Encode a single value, such as one query parameter, in component mode, which escapes everything except letters, digits, and - . _ ~. Form mode writes spaces as +, the way HTML forms submit. Whole-URL mode leaves the structural characters like / ? & = alone. When decoding, any query string is also broken into its parameters.',
  tags: [
    'url encode',
    'url decode',
    'percent encoding',
    'uri',
    'query string',
    'encodeuricomponent',
    'escape',
    'urlencode',
    'how to encode a url',
  ],
  sources: [
    {
      title: 'RFC 3986, Uniform Resource Identifier (URI): Generic Syntax',
      url: 'https://www.rfc-editor.org/rfc/rfc3986',
    },
    {
      title: 'WHATWG URL Standard, application/x-www-form-urlencoded',
      url: 'https://url.spec.whatwg.org/#application/x-www-form-urlencoded',
    },
  ],
  inputs: {
    input: f.text({ label: 'Input', multiline: true, maxLength: 5000 }),
    direction: f.choice({
      label: 'Direction',
      default: 'encode',
      options: { encode: 'Encode', decode: 'Decode' },
    }),
    mode: f.choice({
      label: 'Mode',
      default: 'component',
      options: {
        component: 'Single component (RFC 3986)',
        form: 'Form data (space as +)',
        full: 'Whole URL',
      },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    length: f.integer({ label: 'Result length', unit: 'characters' }),
    query: f.table({
      label: 'Query parameters',
      columns: { name: f.text({ label: 'Name' }), value: f.text({ label: 'Value' }) },
    }),
  },
  compute: ({ input, direction, mode }) => {
    check(input.length > 0, 'Enter something to convert.', 'input');
    const plus = mode === 'form';
    const result =
      direction === 'encode'
        ? encode(input, mode === 'form' ? FORM : mode === 'full' ? FULL : UNRESERVED, plus)
        : decode(input, plus, mode === 'full');
    return {
      result,
      length: [...result].length,
      query: direction === 'decode' ? params(input) : [],
    };
  },
  examples: [
    {
      title: 'Search phrase',
      inputs: { input: 'fish & chips in Zürich?' },
      outputs: { result: 'fish%20%26%20chips%20in%20Z%C3%BCrich%3F' },
    },
    {
      title: 'Form encoding',
      inputs: { input: 'a b+c=d/é~', mode: 'form' },
      outputs: { result: 'a+b%2Bc%3Dd%2F%C3%A9%7E' },
    },
    {
      title: 'Whole URL',
      inputs: { input: 'https://example.com/my files/résumé.pdf?x=1', mode: 'full' },
      outputs: { result: 'https://example.com/my%20files/r%C3%A9sum%C3%A9.pdf?x=1' },
    },
    {
      title: 'Decode a query string',
      inputs: {
        input: 'https://example.com/search?q=red%20shoes&size=42&note=50%25%20off',
        direction: 'decode',
      },
      outputs: {
        result: 'https://example.com/search?q=red shoes&size=42&note=50% off',
        query: [
          { name: 'q', value: 'red shoes' },
          { name: 'size', value: '42' },
          { name: 'note', value: '50% off' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { input: '100%', direction: 'decode' }, message: 'two hex digits' },
    { inputs: { input: '%FF', direction: 'decode' }, message: 'not valid UTF-8' },
  ],
});
