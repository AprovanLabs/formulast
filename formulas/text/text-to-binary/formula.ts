import { check, defineFormula, f, refuse } from 'formulast';
import { fromUtf8, parseHex, utf8 } from '../_shared/bytes';

const BASES = {
  binary: { radix: 2, width: 8, ok: /^[01]+$/, name: 'Binary' },
  hex: { radix: 16, width: 2, ok: /^[0-9a-f]+$/i, name: 'Hexadecimal' },
  decimal: { radix: 10, width: 1, ok: /^[0-9]+$/, name: 'Decimal' },
  octal: { radix: 8, width: 3, ok: /^[0-7]+$/, name: 'Octal' },
};
const SEPS = { space: ' ', comma: ', ', none: '', line: '\n' };

function decode(text: string, base: keyof typeof BASES): number[] {
  if (base === 'hex') return parseHex(text.replace(/\\x/gi, ' '), 'input');
  const { radix, ok, name } = BASES[base];
  const clean =
    base === 'binary'
      ? text.replace(/\b0b/gi, '')
      : base === 'octal'
        ? text.replace(/\b0o/gi, '')
        : text;
  const parts = clean.split(/[\s,;]+/).filter((p) => p);
  const out: number[] = [];
  for (const p of parts) {
    if (!ok.test(p)) refuse(`“${p.slice(0, 20)}” isn’t a ${name.toLowerCase()} number.`, 'input');
    if (base === 'binary' && p.length > 8) {
      check(p.length % 8 === 0, 'Unseparated binary needs a multiple of 8 digits.', 'input');
      for (let i = 0; i < p.length; i += 8) out.push(parseInt(p.slice(i, i + 8), 2));
      continue;
    }
    const v = parseInt(p, radix);
    check(
      p.length <= 12 && v <= 255,
      `${p.slice(0, 20)} is too large for one byte (at most ${(255).toString(radix)}).`,
      'input',
    );
    out.push(v);
  }
  return out;
}

export default defineFormula({
  title: 'Text to binary and hex',
  summary: 'Converts text to binary, hexadecimal, decimal, or octal bytes and back again.',
  about:
    'Computers store text as bytes. This shows the UTF-8 bytes of any text in the number base you pick, or turns such bytes back into text. Plain English letters take one byte each and match their ASCII codes, while accented letters, other scripts, and emoji take two to four. When decoding, separate bytes with spaces, commas, or line breaks. Binary and hex also work as one unbroken string. Prefixes such as 0x, 0b, and \\x are accepted.',
  tags: [
    'binary translator',
    'text to binary',
    'binary to text',
    'text to hex',
    'hex to text',
    'ascii to binary',
    'utf-8',
    'encoding',
    'how to write my name in binary',
  ],
  sources: [
    {
      title: 'RFC 3629, UTF-8, a transformation format of ISO 10646',
      url: 'https://www.rfc-editor.org/rfc/rfc3629',
    },
  ],
  inputs: {
    direction: f.choice({
      label: 'Direction',
      default: 'encode',
      options: { encode: 'Text to bytes', decode: 'Bytes to text' },
    }),
    base: f.choice({
      label: 'Number base',
      default: 'binary',
      options: { binary: 'Binary', hex: 'Hexadecimal', decimal: 'Decimal', octal: 'Octal' },
    }),
    input: f.text({
      label: 'Text',
      multiline: true,
      maxLength: 10000,
      follows: { direction: { decode: { label: 'Bytes' } } },
    }),
    separator: f.choice({
      label: 'Separator',
      default: 'space',
      when: { direction: 'encode' },
      options: { space: 'Space', comma: 'Comma', none: 'None', line: 'Line break' },
    }),
    upper: f.boolean({
      label: 'Uppercase hex',
      default: true,
      advanced: true,
      when: { direction: 'encode', base: 'hex' },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    bytes: f.integer({ label: 'Bytes' }),
    characters: f.integer({ label: 'Characters' }),
  },
  compute: ({ direction, base, input, separator, upper }) => {
    check(input.length > 0, 'Enter something to convert.', 'input');
    if (direction === 'encode') {
      check(
        separator !== 'none' || base === 'binary' || base === 'hex',
        'Decimal and octal bytes need a separator.',
        'separator',
      );
      const b = utf8(input);
      const { radix, width } = BASES[base];
      check(
        b.length * (Math.max(width, 3) + SEPS[separator].length) <= 100000,
        'This text is too long to show in that base. Shorten it or use hex.',
        'input',
      );
      let result = b.map((v) => v.toString(radix).padStart(width, '0')).join(SEPS[separator]);
      if (base === 'hex' && upper) result = result.toUpperCase();
      return { result, bytes: b.length, characters: Array.from(input).length };
    }
    const b = decode(input, base);
    check(b.length > 0, 'Enter at least one byte.', 'input');
    const result = fromUtf8(b);
    check(result !== null, 'These bytes aren’t valid UTF-8 text.', 'input');
    return { result, bytes: b.length, characters: Array.from(result).length };
  },
  examples: [
    {
      title: 'Text to binary',
      inputs: { input: 'Hello, world!' },
      outputs: {
        result:
          '01001000 01100101 01101100 01101100 01101111 00101100 00100000 01110111 01101111 01110010 01101100 01100100 00100001',
        bytes: 13,
      },
    },
    {
      title: 'Binary to text',
      inputs: {
        direction: 'decode',
        input: '01001000 01101001 00100000 01110100 01101000 01100101 01110010 01100101',
      },
      outputs: { result: 'Hi there' },
    },
    {
      title: 'Accented text to hex',
      inputs: { input: 'Café ☕', base: 'hex' },
      outputs: { result: '43 61 66 C3 A9 20 E2 98 95', bytes: 9, characters: 6 },
    },
    {
      title: 'Unbroken lowercase hex',
      inputs: { input: 'foobar', base: 'hex', separator: 'none', upper: false },
      outputs: { result: '666f6f626172' },
    },
    {
      title: 'Decimal ASCII codes',
      inputs: { direction: 'decode', base: 'decimal', input: '72, 101, 108, 108, 111' },
      outputs: { result: 'Hello' },
    },
    {
      title: 'Octal bytes',
      inputs: { input: 'OK', base: 'octal', separator: 'comma' },
      outputs: { result: '117, 113' },
    },
    {
      title: 'Unbroken binary',
      inputs: { direction: 'decode', input: '010110010110010101110011' },
      outputs: { result: 'Yes' },
    },
  ],
  refusals: [
    { inputs: { direction: 'decode', base: 'decimal', input: '72 300' }, message: 'too large' },
    { inputs: { direction: 'decode', base: 'hex', input: 'ff' }, message: 'valid UTF-8' },
  ],
});
