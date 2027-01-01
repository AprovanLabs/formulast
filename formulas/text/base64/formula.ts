import { check, defineFormula, f, refuse } from 'formulast';
import { fromUtf8, parseHex, toHex, utf8 } from '../_shared/bytes';

const STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const SAFE = `${STD.slice(0, 62)}-_`;

function encode(b: number[], abc: string, pad: boolean) {
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    const left = b.length - i;
    out += abc[n >> 18] + abc[(n >> 12) & 63];
    out += left > 1 ? abc[(n >> 6) & 63] : pad ? '=' : '';
    out += left > 2 ? abc[n & 63] : pad ? '=' : '';
  }
  return out;
}

function decode(text: string): number[] {
  const t = text
    .trim()
    .replace(/^data:[^,]*;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const body = t.replace(/={1,2}$/, '');
  const bad = /[^A-Za-z0-9+/]/.exec(body);
  if (bad) refuse(`“${bad[0]}” is not a Base64 character.`, 'input');
  check(body.length % 4 !== 1, 'This Base64 is cut short: its length is impossible.', 'input');
  check(
    body.length === t.length || t.length % 4 === 0,
    'The padding at the end does not fit this length.',
    'input',
  );
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < body.length; i++) {
    acc = ((acc << 6) | STD.indexOf(body[i])) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
  }
  return out;
}

export default defineFormula({
  title: 'Base64 encoding',
  summary: 'Encodes text or bytes as Base64 and decodes Base64 back again.',
  about:
    'Base64 writes arbitrary bytes using 64 safe characters, turning every 3 bytes into 4 characters. Text is treated as UTF-8. The URL-safe alphabet swaps + and / for - and _ and is what JSON Web Tokens use. Decoding accepts either alphabet, with or without padding, and skips a leading data URL header. When decoded bytes are not valid text they are shown as hex. Base64 is an encoding and hides nothing.',
  tags: [
    'base64',
    'base64url',
    'encode',
    'decode',
    'encoding',
    'atob',
    'btoa',
    'data url',
    'how to decode base64',
  ],
  equation: 'encoded length = 4 × ceil(bytes ÷ 3)',
  sources: [
    {
      title: 'RFC 4648, The Base16, Base32, and Base64 Data Encodings',
      url: 'https://www.rfc-editor.org/rfc/rfc4648',
    },
  ],
  inputs: {
    input: f.text({ label: 'Input', multiline: true, maxLength: 8000 }),
    direction: f.choice({
      label: 'Direction',
      default: 'encode',
      options: { encode: 'Encode to Base64', decode: 'Decode from Base64' },
    }),
    form: f.choice({
      label: 'Plain data is',
      default: 'text',
      options: { text: 'UTF-8 text', hex: 'Hex bytes' },
    }),
    variant: f.choice({
      label: 'Alphabet',
      when: { direction: 'encode' },
      default: 'standard',
      options: {
        standard: 'Standard, padded',
        url: 'URL-safe, unpadded',
        urlPadded: 'URL-safe, padded',
      },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    shownAs: f.text({ label: 'Result is' }),
    bytes: f.integer({ label: 'Decoded size', unit: 'bytes' }),
    encodedLength: f.integer({ label: 'Encoded length', unit: 'characters' }),
  },
  compute: ({ input, direction, form, variant }) => {
    check(input.length > 0, 'Enter something to convert.', 'input');
    if (direction === 'encode') {
      const b = form === 'hex' ? parseHex(input, 'input') : utf8(input);
      const result = encode(b, variant === 'standard' ? STD : SAFE, variant !== 'url');
      return {
        result,
        shownAs: variant === 'standard' ? 'Base64' : 'Base64url',
        bytes: b.length,
        encodedLength: result.length,
      };
    }
    const b = decode(input);
    const text = form === 'text' ? fromUtf8(b) : null;
    return {
      result: text ?? toHex(b),
      shownAs:
        text !== null ? 'UTF-8 text' : form === 'hex' ? 'Hex bytes' : 'Hex bytes (not valid UTF-8)',
      bytes: b.length,
      encodedLength: input.trim().length,
    };
  },
  examples: [
    {
      title: 'Encode a greeting',
      inputs: { input: 'Hello, world! 👋' },
      outputs: { result: 'SGVsbG8sIHdvcmxkISDwn5GL', bytes: 18, encodedLength: 24 },
    },
    { title: 'RFC 4648 vector', inputs: { input: 'foobar' }, outputs: { result: 'Zm9vYmFy' } },
    { title: 'RFC 4648 with padding', inputs: { input: 'foob' }, outputs: { result: 'Zm9vYg==' } },
    {
      title: 'Decode',
      inputs: { input: 'Q2Fmw6kgY3LDqG1l', direction: 'decode' },
      outputs: { result: 'Café crème', shownAs: 'UTF-8 text' },
    },
    {
      title: 'URL-safe bytes',
      inputs: { input: 'fbff', form: 'hex', variant: 'url' },
      outputs: { result: '-_8' },
    },
    {
      title: 'Binary content',
      inputs: { input: 'iVBORw0KGgo=', direction: 'decode' },
      outputs: { result: '89504e470d0a1a0a', shownAs: 'Hex bytes (not valid UTF-8)' },
    },
  ],
  refusals: [
    { inputs: { input: 'abc$d', direction: 'decode' }, message: 'not a Base64 character' },
    { inputs: { input: 'abcde', direction: 'decode' }, message: 'cut short' },
  ],
});
