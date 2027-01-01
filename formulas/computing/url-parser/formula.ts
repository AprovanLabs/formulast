import { check, defineFormula, f, type JsonObject } from 'formulast';
import {
  DEFAULT_PORTS,
  decode,
  encode,
  normalize,
  parse,
  resolve,
  splitAuthority,
  write,
} from './uri';

const MAX_PARAMS = 200;

interface Param {
  raw: string;
  name: string;
  value: string;
  bare: boolean;
  ok: boolean;
}

function param(raw: string, plus: boolean): Param {
  const e = raw.indexOf('=');
  const n = e < 0 ? raw : raw.slice(0, e);
  const v = e < 0 ? '' : raw.slice(e + 1);
  const name = decode(n, plus);
  const value = decode(v, plus);
  return {
    raw,
    name: name ?? n,
    value: value ?? v,
    bare: e < 0,
    ok: name !== null && value !== null,
  };
}

const SPECIAL = new Set(['http', 'https', 'ws', 'wss', 'ftp', 'file']);

export default defineFormula({
  title: 'URL parser',
  summary:
    'Splits a URL into its parts and query parameters, resolves relative links, normalizes, and edits the query.',
  about:
    'Follows RFC 3986 strictly. A relative reference needs a base URL to be resolved or normalized. Normalizing lowercases the scheme and host, uppercases escapes, decodes escaped unreserved characters, removes . and .. segments, and for http, https, ws, wss, and ftp drops an empty or default port and writes an empty path as /. Queries split on & and the first =. Setting a parameter replaces its first occurrence and drops repeats; untouched parameters keep their text. Browsers (WHATWG) differ: they accept spaces, backslashes, and Unicode, treat http:g as relative to an http base, read %2e%2e as .., rewrite IPv4 and IPv6 hosts, drop default ports and add / even without normalizing, and leave %41 encoded. International hosts must already be in punycode. Up to 200 query parameters.',
  tags: [
    'url parser',
    'uri',
    'query string',
    'query parameters',
    'rfc 3986',
    'url normalization',
    'resolve relative url',
    'parse url',
    'web',
    'how to parse a url',
  ],
  equation: 'scheme://userinfo@host:port/path?query#fragment',
  sources: [
    {
      title: 'RFC 3986, Uniform Resource Identifier (URI): Generic Syntax',
      url: 'https://www.rfc-editor.org/rfc/rfc3986',
    },
    { title: 'WHATWG URL Standard', url: 'https://url.spec.whatwg.org/' },
  ],
  inputs: {
    url: f.text({
      label: 'URL or reference',
      maxLength: 4000,
      help: 'A full URL, or a relative reference such as ../img/a.png when a base URL is given.',
    }),
    base: f.optional(
      f.text({
        label: 'Base URL',
        maxLength: 2000,
        help: 'Optional. The absolute URL to resolve the reference against.',
      }),
    ),
    normalize: f.boolean({
      label: 'Normalize (RFC 3986)',
      default: false,
      help: 'Rewrites the URL in canonical form. Off keeps the text as given, apart from resolving against a base.',
    }),
    edits: f.table({
      label: 'Edit query parameters',
      max: 50,
      default: [],
      help: 'Applied in order. Type plain text; it is encoded for you. Names are case-sensitive.',
      columns: {
        action: f.choice({
          label: 'Action',
          options: { set: 'Set', add: 'Add', remove: 'Remove' },
          default: 'set',
        }),
        name: f.text({ label: 'Name', maxLength: 200 }),
        value: f.optional(f.text({ label: 'Value', maxLength: 500 })),
      },
    }),
    plusAsSpace: f.boolean({
      label: 'Read + as a space in the query',
      default: true,
      advanced: true,
      help: 'On follows HTML form encoding, as browsers and most servers do. Off keeps + literally. Only affects how parameters are read.',
    }),
    encodeInvalid: f.boolean({
      label: 'Encode disallowed characters',
      default: false,
      advanced: true,
      help: 'Percent-encodes spaces, Unicode, and symbols such as [ ] | in the path, query, fragment, and user info. The host stays strict.',
    }),
  },
  outputs: {
    result: f.text({ label: 'Resulting URL' }),
    parts: f.table({
      label: 'Parts',
      columns: { part: f.text({ label: 'Part' }), value: f.text({ label: 'Value' }) },
    }),
    params: f.table({
      label: 'Query parameters',
      max: MAX_PARAMS,
      help: 'Decoded as UTF-8. By default + reads as a space, as in HTML forms; change that under more options.',
      columns: {
        name: f.text({ label: 'Name' }),
        value: f.text({ label: 'Decoded value' }),
        raw: f.text({ label: 'As written' }),
      },
    }),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note' }) }),
    copy: f.code({ label: 'URL to copy', maxLength: 50000 }),
    components: f.hidden(
      f.json({
        label: 'Components',
        shape: 'object',
        help: 'null means absent and "" means present but empty. pathSegments are decoded.',
      }),
    ),
  },
  compute: ({ url, base, normalize: norm, edits, plusAsSpace, encodeInvalid }) => {
    const text = url.trim();
    const baseText = base?.trim() ?? '';
    check(text || baseText, 'Enter a URL.', 'url');
    const notes: string[] = [];
    const given = parse(text, 'url', encodeInvalid);
    let u = given;
    if (baseText) {
      const b = parse(baseText, 'base', encodeInvalid);
      check(b.scheme !== null, 'The base URL needs a scheme, such as https://.', 'base');
      if (b.fragment !== null)
        notes.push('The fragment of the base URL is ignored, as RFC 3986 specifies.');
      if (
        given.scheme !== null &&
        given.authority === null &&
        SPECIAL.has(given.scheme.toLowerCase()) &&
        given.scheme.toLowerCase() === b.scheme!.toLowerCase()
      )
        notes.push(
          `RFC 3986 keeps “${given.scheme}:” references absolute. Browsers resolve this one against the base.`,
        );
      u = resolve(b, given);
    } else if (given.scheme === null) {
      check(
        !norm,
        'A relative reference can only be normalized after resolving it. Add a base URL.',
        'base',
      );
      notes.push(
        'This is a relative reference with no scheme. Add a base URL to resolve it, or start with https://.',
      );
    }
    if (encodeInvalid && write(given) !== text)
      notes.push('Disallowed characters were percent-encoded.');
    if (norm) u = normalize(u);

    let params = (u.query ?? '')
      .split('&')
      .filter(Boolean)
      .map((p) => param(p, plusAsSpace));
    check(params.length <= MAX_PARAMS, `The query has more than ${MAX_PARAMS} parameters.`, 'url');
    let changed = false;
    edits.forEach((e, i) => {
      check(e.name !== '', `Edit ${i + 1} needs a parameter name.`, 'edits');
      const make = () => param(`${encode(e.name)}=${encode(e.value ?? '')}`, plusAsSpace);
      const at = params.findIndex((p) => p.name === e.name);
      if (e.action === 'remove') {
        check(
          !e.value,
          `Edit ${i + 1} removes “${e.name.slice(0, 40)}”, so leave its value empty.`,
          'edits',
        );
        if (at < 0) notes.push(`No parameter named “${e.name.slice(0, 40)}” to remove.`);
        else {
          params = params.filter((p) => p.name !== e.name);
          changed = true;
        }
      } else if (e.action === 'set' && at >= 0) {
        params[at] = make();
        params = params.filter((p, j) => j === at || p.name !== e.name);
        changed = true;
      } else {
        params.push(make());
        changed = true;
      }
    });
    check(
      params.length <= MAX_PARAMS,
      `The query would have more than ${MAX_PARAMS} parameters.`,
      'edits',
    );
    if (changed) u = { ...u, query: params.length ? params.map((p) => p.raw).join('&') : null };

    const result = write(u);
    check(result.length <= 20000, 'The resulting URL is longer than 20,000 characters.', 'edits');
    const a = u.authority === null ? null : splitAuthority(u.authority);
    const scheme = u.scheme?.toLowerCase() ?? '';
    if (SPECIAL.has(scheme) && scheme !== 'file') {
      if (!a?.host)
        notes.push(
          `Browsers require a host for ${scheme} URLs and read this one differently or reject it.`,
        );
      else if (!norm) {
        if (
          a.port !== null &&
          (a.port === '' || Number(a.port) === Number(DEFAULT_PORTS.get(scheme)))
        )
          notes.push(
            a.port === '' || a.port === DEFAULT_PORTS.get(scheme)
              ? 'Browsers drop this default or empty port. Normalizing does too.'
              : 'Browsers drop this default port. Normalizing keeps it because of its leading zeros.',
          );
        if (u.path === '') notes.push('Browsers write the empty path as /. Normalizing does too.');
      }
      if (
        a &&
        /^[0-9.]+$|^0x/i.test(a.host) &&
        !/^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(a.host)
      )
        notes.push('Browsers read this numeric host as an IPv4 address and rewrite or reject it.');
    }
    if (a?.port && Number(a.port) > 65535)
      notes.push('The port is above 65535, which browsers reject.');
    if (/(^|\/)(\.|%2e){1,2}(\/|$)/i.test(u.path))
      notes.push('The path still has . or .. segments, which browsers remove for web URLs.');
    if (params.some((p) => !p.ok))
      notes.push('Some query escapes are not valid UTF-8, so that text is shown undecoded.');
    if (params.some((p) => p.raw.includes(';')))
      notes.push('Semicolons are kept inside values; only & separates parameters.');

    const parts: { part: string; value: string }[] = [];
    const add = (part: string, value: string | null) => {
      if (value !== null) parts.push({ part, value: value === '' ? '(empty)' : value });
    };
    add('Scheme', u.scheme);
    if (a) {
      add('User info', a.userinfo);
      add('Host', a.host);
      add('Port', a.port);
    }
    add('Path', u.path);
    add('Query', u.query);
    add('Fragment', u.fragment);

    const segs = u.path === '' ? [] : (u.path[0] === '/' ? u.path.slice(1) : u.path).split('/');
    const components: JsonObject = {
      scheme: u.scheme,
      authority: u.authority,
      userinfo: a?.userinfo ?? null,
      host: a?.host ?? null,
      port: a?.port ? Number(a.port) : null,
      path: u.path,
      query: u.query,
      fragment: u.fragment,
      pathSegments: segs.map((s) => decode(s, false) ?? s),
      params: params.map((p) => ({ name: p.name, value: p.bare ? null : p.value })),
    };
    return {
      result,
      parts,
      params: params.map((p) => ({ name: p.name, value: p.value, raw: p.raw })),
      notes: notes.slice(0, 60),
      copy: result,
      components,
    };
  },
  checks: {
    'Result is stable when parsed again': (o) => write(parse(o.result, 'url', false)) === o.result,
  },
  probes: [
    { url: `https://example.com/${'a/../%41/'.repeat(400)}`, normalize: true },
    {
      url: `https://example.com/?${'k=%C3%A9+x&'.repeat(200)}`,
      edits: [{ action: 'set', name: 'k', value: 'v' }],
    },
    { url: `/${'é'.repeat(3000)}`, base: 'https://example.com/', encodeInvalid: true },
  ],
  examples: [
    {
      title: 'Tidy a link and edit its query',
      inputs: {
        url: 'HTTPS://Shop.Example.COM:443/catalog/../search?q=red+shoes&utm_source=mail&page=2#results',
        normalize: true,
        edits: [
          { action: 'remove', name: 'utm_source' },
          { action: 'set', name: 'page', value: '3' },
        ],
      },
      outputs: {
        result: 'https://shop.example.com/search?q=red+shoes&page=3#results',
        params: [
          { name: 'q', value: 'red shoes' },
          { name: 'page', value: '3' },
        ],
      },
    },
    {
      title: 'Split a URL into parts',
      inputs: { url: 'foo://example.com:8042/over/there?name=ferret#nose' },
      outputs: {
        components: {
          scheme: 'foo',
          host: 'example.com',
          port: 8042,
          path: '/over/there',
          query: 'name=ferret',
          fragment: 'nose',
        },
      },
    },
    {
      title: 'Resolve a relative reference',
      inputs: { url: '../g', base: 'http://a/b/c/d;p?q' },
      outputs: { result: 'http://a/b/g' },
    },
    {
      title: 'Normalize escapes and dot segments',
      inputs: { url: 'eXAMPLE://a/./b/../b/%63/%7bfoo%7d', normalize: true },
      outputs: { result: 'example://a/b/c/%7Bfoo%7D' },
    },
    {
      title: 'IPv6 host and repeated parameters',
      inputs: {
        url: 'http://[2001:db8::7]:8080/c=GB?object=Class&object=Group',
        edits: [{ action: 'add', name: 'object', value: 'A&B' }],
      },
      outputs: { result: 'http://[2001:db8::7]:8080/c=GB?object=Class&object=Group&object=A%26B' },
    },
  ],
  refusals: [
    { inputs: { url: 'https://example.com/my file' }, message: 'a space' },
    { inputs: { url: '../up', normalize: true }, message: 'base URL' },
  ],
});
