import { check, defineFormula, f, refuse } from 'formulast';

const MAXINT = 0x7fffffff;

function adapt(delta: number, n: number, first: boolean) {
  let d = Math.floor(first ? delta / 700 : delta / 2);
  d += Math.floor(d / n);
  let k = 0;
  while (d > 455) {
    d = Math.floor(d / 35);
    k += 36;
  }
  return k + Math.floor((36 * d) / (d + 38));
}
const digit = (d: number) => String.fromCharCode(d < 26 ? 97 + d : 22 + d);
const thresh = (k: number, bias: number) => (k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias);

function encode(s: string): string {
  const cps = Array.from(s, (c) => c.codePointAt(0)!);
  let out = cps
    .filter((c) => c < 128)
    .map((c) => String.fromCharCode(c))
    .join('');
  const b = out.length;
  let h = b;
  if (b) out += '-';
  let n = 128;
  let delta = 0;
  let bias = 72;
  while (h < cps.length) {
    let m = Infinity;
    for (const c of cps) if (c >= n && c < m) m = c;
    delta += (m - n) * (h + 1);
    check(delta <= MAXINT, 'This text is too long to encode.', 'input');
    n = m;
    for (const c of cps) {
      if (c < n) delta++;
      if (c !== n) continue;
      let q = delta;
      for (let k = 36; ; k += 36) {
        const t = thresh(k, bias);
        if (q < t) break;
        out += digit(t + ((q - t) % (36 - t)));
        q = Math.floor((q - t) / (36 - t));
      }
      out += digit(q);
      bias = adapt(delta, h + 1, h === b);
      delta = 0;
      h++;
    }
    delta++;
    n++;
  }
  return out;
}

function decode(s: string): string {
  const bad = () => refuse(`“${s.slice(0, 40)}” isn’t valid Punycode.`, 'input');
  const cut = Math.max(0, s.lastIndexOf('-'));
  const out: number[] = [];
  for (let j = 0; j < cut; j++) {
    const c = s.charCodeAt(j);
    if (c >= 128) bad();
    out.push(c);
  }
  let n = 128;
  let i = 0;
  let bias = 72;
  for (let p = cut > 0 ? cut + 1 : 0; p < s.length; ) {
    const old = i;
    let w = 1;
    for (let k = 36; ; k += 36) {
      if (p >= s.length) bad();
      const c = s.charCodeAt(p++) | 32;
      const raw = s.charCodeAt(p - 1);
      const d = raw >= 48 && raw <= 57 ? raw - 22 : c >= 97 && c <= 122 ? c - 97 : bad();
      i += d * w;
      if (i > MAXINT) bad();
      const t = thresh(k, bias);
      if (d < t) break;
      w *= 36 - t;
      if (w > MAXINT) bad();
    }
    const len = out.length + 1;
    bias = adapt(i - old, len, old === 0);
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) bad();
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

const ascii = (s: string) => !/[^\p{ASCII}]/u.test(s);

export default defineFormula({
  title: 'Punycode',
  summary: 'Converts internationalized domain names between Unicode and their ASCII xn-- form.',
  about:
    'The domain name system carries only ASCII, so names with other characters are written in Punycode, one dot-separated label at a time, behind the prefix xn--. This converts a domain in either direction. Before encoding, each label is normalized and lowercased, which matches browsers for ordinary names. Full IDNA processing applies further mapping and validity rules that are skipped here, so unusual characters may convert differently. Decoding lookalike domains helps reveal phishing. Raw mode applies the bare algorithm to any string without a prefix.',
  tags: [
    'punycode',
    'idn',
    'idna',
    'xn--',
    'internationalized domain',
    'unicode domain',
    'homograph',
    'how to decode xn-- domain',
  ],
  sources: [
    {
      title: 'RFC 3492, Punycode: A Bootstring encoding of Unicode for IDNA',
      url: 'https://www.rfc-editor.org/rfc/rfc3492',
    },
    {
      title: 'Unicode Technical Standard #46, Unicode IDNA Compatibility Processing',
      url: 'https://www.unicode.org/reports/tr46/',
    },
  ],
  inputs: {
    input: f.text({ label: 'Domain or text', maxLength: 500 }),
    mode: f.choice({
      label: 'Conversion',
      default: 'toAscii',
      options: {
        toAscii: 'Domain to ASCII',
        toUnicode: 'Domain to Unicode',
        encode: 'Raw Punycode encode',
        decode: 'Raw Punycode decode',
      },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    asciiForm: f.optional(f.text({ label: 'ASCII form' })),
    unicodeForm: f.optional(f.text({ label: 'Unicode form' })),
    lengths: f.optional(f.text({ label: 'DNS length check' })),
    labels: f.table({
      label: 'Labels',
      columns: {
        unicode: f.text({ label: 'Unicode' }),
        encoded: f.text({ label: 'ASCII' }),
        length: f.integer({ label: 'ASCII length' }),
      },
    }),
  },
  compute: ({ input, mode }) => {
    if (mode === 'encode' || mode === 'decode') {
      check(input.length > 0, 'Enter some text.', 'input');
      return {
        result: mode === 'encode' ? encode(input) : decode(input),
        asciiForm: null,
        unicodeForm: null,
        lengths: null,
        labels: [],
      };
    }
    let host = input.trim().replace(/[。．｡]/g, '.');
    host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0];
    host = host.slice(host.lastIndexOf('@') + 1).replace(/:\d*$/, '');
    host = host.normalize('NFC').toLowerCase().normalize('NFC');
    const dot = host.endsWith('.') ? '.' : '';
    if (dot) host = host.slice(0, -1);
    check(host.length > 0, 'Enter a domain name.', 'input');
    check(
      !/[\s\p{C}:[\]]/u.test(host.replace(/[\u200c\u200d]/g, '')),
      'Enter a single domain name without spaces.',
      'input',
    );
    const labels = host.split('.').map((l) => {
      check(l.length > 0, 'The domain has an empty label.', 'input');
      let unicode = l;
      let encoded = l;
      if (!ascii(l)) encoded = `xn--${encode(l)}`;
      else if (l.startsWith('xn--')) {
        unicode = decode(l.slice(4));
        check(!ascii(unicode), `“${l.slice(0, 40)}” isn’t valid Punycode.`, 'input');
      }
      return { unicode, encoded, length: encoded.length };
    });
    const a = labels.map((l) => l.encoded).join('.');
    const u = labels.map((l) => l.unicode).join('.');
    return {
      result: (mode === 'toAscii' ? a : u) + dot,
      asciiForm: a + dot,
      unicodeForm: u + dot,
      lengths: labels.some((l) => l.length > 63)
        ? 'A label is longer than 63 characters'
        : a.length > 253
          ? 'The name is longer than 253 characters'
          : 'Within limits',
      labels,
    };
  },
  examples: [
    {
      title: 'German domain',
      inputs: { input: 'münchen.de' },
      outputs: { result: 'xn--mnchen-3ya.de' },
    },
    {
      title: 'Decode a Japanese domain',
      inputs: { input: 'xn--wgv71a119e.jp', mode: 'toUnicode' },
      outputs: { result: '日本語.jp' },
    },
    {
      title: 'Several encoded labels',
      inputs: { input: 'пример.испытание' },
      outputs: { result: 'xn--e1afmkfd.xn--80akhbyknj4f' },
    },
    {
      title: 'From a pasted link',
      inputs: { input: 'https://Bücher.example.com/shop' },
      outputs: { result: 'xn--bcher-kva.example.com' },
    },
    {
      title: 'RFC 3492 sample, Chinese',
      inputs: { input: '他们为什么不说中文', mode: 'encode' },
      outputs: { result: 'ihqwcrb4cv8a8dqg056pqjye' },
    },
    {
      title: 'RFC 3492 sample, mixed',
      inputs: { input: '3B-ww4c5e180e575a65lsy2b', mode: 'decode' },
      outputs: { result: '3年B組金八先生' },
    },
  ],
  refusals: [
    { inputs: { input: 'xn--99999999.com', mode: 'toUnicode' }, message: 'valid Punycode' },
  ],
});
