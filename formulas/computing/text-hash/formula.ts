import { check, defineFormula, f, refuse } from 'formulast';
import { fromBase64, toBase64, toHex, utf8 } from 'formulast/lib/bytes';
import { md5, sha1, sha256, sha384, sha512 } from '../_shared/w1-enc-hash';

const MOST = 5000;

type Algo = 'sha256' | 'sha512' | 'sha384' | 'sha1' | 'md5';
const ALGOS: Record<Algo, [string, number, (b: readonly number[]) => number[]]> = {
  sha256: ['SHA-256', 32, sha256],
  sha512: ['SHA-512', 64, sha512],
  sha384: ['SHA-384', 48, sha384],
  sha1: ['SHA-1', 20, sha1],
  md5: ['MD5', 16, md5],
};
const ORDER = Object.keys(ALGOS) as Algo[];

function hasLoneSurrogate(s: string) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0xd800 || c > 0xdfff) continue;
    const d = s.charCodeAt(i + 1);
    if (c > 0xdbff || !(d >= 0xdc00 && d <= 0xdfff)) return true;
    i++;
  }
  return false;
}

function readHex(text: string): number[] {
  const out: number[] = [];
  for (const raw of text.split(/[\s,:]+/)) {
    if (!raw) continue;
    const t = raw.replace(/^0x/i, '');
    check(/^[0-9a-fA-F]+$/.test(t), `"${raw.slice(0, 20)}" is not hexadecimal.`, 'input');
    check(
      t.length % 2 === 0,
      `"${raw.slice(0, 20)}" has an odd number of hex digits. Write two digits per byte.`,
      'input',
    );
    for (let i = 0; i < t.length; i += 2) out.push(parseInt(t.slice(i, i + 2), 16));
  }
  return out;
}

/** Reads an expected digest in hex or base64, with an optional algorithm prefix. */
function readExpected(text: string, algo: Algo): string {
  let t = text.trim();
  const pre = /^(sha-?(?:1|256|384|512)|md5)[-:=]\s*/i.exec(t);
  if (pre) {
    const named = pre[1].toLowerCase().replace('-', '') as Algo;
    check(
      named === algo,
      `The expected digest is marked ${ALGOS[named][0]}. Choose that algorithm or remove the prefix.`,
      'expected',
    );
    t = t.slice(pre[0].length);
  }
  const [name, size] = ALGOS[algo];
  const hex = t.replace(/^0x/i, '').replace(/[\s:]/g, '');
  const isHex = /^[0-9a-fA-F]+$/.test(hex);
  if (isHex && hex.length === size * 2) return hex.toLowerCase();
  let seen = isHex && hex.length % 2 === 0 ? hex.length / 2 : 0;
  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(t) && !(isHex && ORDER.some((a) => ALGOS[a][1] === seen))) {
    const b = fromBase64(t);
    if (b) {
      const bare = t.replace(/=+$/, '');
      const canonical = toBase64(b, /[-_]/.test(t)).replace(/=+$/, '');
      if (bare === canonical && (!t.includes('=') || t.length % 4 === 0)) {
        if (b.length === size) return toHex(b);
        seen = b.length;
      }
    }
  }
  const other = ORDER.find((a) => ALGOS[a][1] === seen);
  if (other)
    refuse(
      `That digest has the length of ${ALGOS[other][0]}. Choose ${ALGOS[other][0]} or paste a ${name} digest.`,
      'expected',
    );
  return refuse(`Paste a ${name} digest: ${size * 2} hex digits or its base64 form.`, 'expected');
}

export default defineFormula({
  title: 'Text hash',
  summary: 'Computes SHA-2, SHA-1, and MD5 digests of text or bytes and checks an expected digest.',
  about:
    'Finds the SHA-256, SHA-512, SHA-384, SHA-1, and MD5 digests of a piece of text, encoded as UTF-8 exactly as entered. Spaces and a trailing newline change the result, and text is not Unicode-normalized. Choose hex input to hash raw bytes, written as pairs of digits that may be separated by spaces, commas, or colons, with an optional 0x prefix. Up to 5,000 bytes are accepted. Paste an expected digest in hex or base64 (standard or URL-safe, with or without padding, optionally prefixed as in sha256- or sha256:) to see whether it matches. Base64 output uses the standard alphabet with padding. MD5 and SHA-1 are broken for security purposes. Keyed hashes (HMAC) and password hashing are not offered.',
  tags: [
    'sha256',
    'sha512',
    'md5',
    'sha1',
    'sha384',
    'hash',
    'checksum',
    'digest',
    'verify checksum',
    'how to hash a string',
  ],
  sources: [
    {
      title: 'FIPS 180-4, Secure Hash Standard',
      url: 'https://csrc.nist.gov/pubs/fips/180-4/upd1/final',
    },
    {
      title: 'RFC 1321, The MD5 Message-Digest Algorithm',
      url: 'https://www.rfc-editor.org/rfc/rfc1321',
    },
    {
      title: 'RFC 4648, Base16 and Base64 encodings',
      url: 'https://www.rfc-editor.org/rfc/rfc4648',
    },
  ],
  inputs: {
    input: f.code({
      label: 'Input',
      maxLength: MOST,
      help: 'Hashed exactly as entered, including spaces and newlines. Empty input is allowed.',
    }),
    algorithm: f.choice({
      label: 'Algorithm',
      default: 'sha256',
      options: {
        sha256: 'SHA-256',
        sha512: 'SHA-512',
        sha384: 'SHA-384',
        sha1: 'SHA-1 (legacy)',
        md5: 'MD5 (legacy)',
      },
    }),
    expected: f.optional(
      f.text({
        label: 'Expected digest',
        maxLength: 300,
        help: 'Optional. Hex or base64 digest to compare against.',
      }),
    ),
    encoding: f.choice({
      label: 'Read input as',
      default: 'text',
      advanced: true,
      options: { text: 'Text (UTF-8)', hex: 'Hex bytes' },
    }),
    output: f.choice({
      label: 'Show digest as',
      default: 'hex',
      advanced: true,
      options: { hex: 'Hex (lowercase)', upper: 'Hex (uppercase)', base64: 'Base64' },
    }),
  },
  outputs: {
    verdict: f.optional(f.text({ label: 'Comparison' })),
    digest: f.text({ label: 'Digest' }),
    matches: f.hidden(f.optional(f.boolean({ label: 'Matches expected digest' }))),
    bytes: f.integer({ label: 'Input size', unit: 'bytes' }),
    note: f.optional(f.text({ label: 'Note' })),
    copyable: f.code({ label: 'Digest to copy' }),
    all: f.table({
      label: 'All digests',
      columns: {
        name: f.text({ label: 'Algorithm' }),
        hex: f.text({ label: 'Hex' }),
        base64: f.text({ label: 'Base64' }),
      },
    }),
  },
  compute: ({ input, algorithm, expected, encoding, output }) => {
    let data: number[];
    if (encoding === 'hex') data = readHex(input);
    else {
      check(
        !hasLoneSurrogate(input),
        'The text holds an unpaired surrogate, which has no UTF-8 form.',
        'input',
      );
      data = utf8(input);
    }
    check(
      data.length <= MOST,
      `That text takes ${data.length} bytes in UTF-8. The limit is 5,000 bytes.`,
      'input',
    );
    const want = expected?.trim() ? readExpected(expected, algorithm) : null;
    const digests = ORDER.map((a) => ALGOS[a][2](data));
    const mine = digests[ORDER.indexOf(algorithm)];
    const hex = toHex(mine);
    const digest =
      output === 'base64' ? toBase64(mine) : output === 'upper' ? hex.toUpperCase() : hex;
    const matches = want === null ? null : want === hex;
    const name = ALGOS[algorithm][0];
    return {
      verdict: matches === null ? null : `${name} ${matches ? 'matches' : 'does not match'}`,
      digest,
      matches,
      bytes: data.length,
      note:
        algorithm === 'md5' || algorithm === 'sha1'
          ? `${name} is vulnerable to collisions. Use SHA-256 or stronger where tampering matters.`
          : null,
      copyable: digest,
      all: ORDER.map((a, i) => ({
        name: ALGOS[a][0],
        hex: toHex(digests[i]),
        base64: toBase64(digests[i]),
      })),
    };
  },
  checks: {
    'Verdict agrees with the match flag': (o) =>
      (o.matches === null) === (o.verdict === null) && o.all.length === 5,
  },
  probes: [{ input: 'é'.repeat(2500) }, { input: '€'.repeat(1666) }],
  examples: [
    {
      title: 'SHA-256 of "abc" (FIPS 180-4)',
      inputs: { input: 'abc' },
      outputs: {
        digest: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
        bytes: 3,
      },
    },
    {
      title: 'Verify a SHA-512 digest',
      inputs: {
        input:
          'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
        algorithm: 'sha512',
        expected:
          '8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909',
      },
      outputs: { matches: true, bytes: 112 },
    },
    {
      title: 'SHA-1 mismatch from a trailing space',
      inputs: {
        input: 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq ',
        algorithm: 'sha1',
        expected: '84983e441c3bd26ebaae4aa1f95129e5e54670f1',
      },
      outputs: { matches: false, bytes: 57 },
    },
    {
      title: 'MD5 test vector (RFC 1321)',
      inputs: { input: 'message digest', algorithm: 'md5' },
      outputs: { digest: 'f96b697d7cb7938d525a2f31aaf161d0' },
    },
    {
      title: 'SHA-384 in base64',
      inputs: { input: 'abc', algorithm: 'sha384', output: 'base64' },
      outputs: { digest: 'ywB1P0WjXou1oD1pmsZQBycsMqsO3tFjGotgWkP/W+2AhgcroefMI1i67KE0yCWn' },
    },
    {
      title: 'Raw bytes given in hex',
      inputs: { input: '00 ff 10', encoding: 'hex' },
      outputs: {
        digest: '2da45f2cd1f9c8e69a67abf7a6b26c282533d0a7686787a9533265418680d4d2',
        bytes: 3,
      },
    },
  ],
  refusals: [
    { inputs: { input: 'abc', expected: '900150983cd24fb0d6963f7d28e17f72' }, message: 'MD5' },
    { inputs: { input: 'abc', encoding: 'hex' }, message: 'odd number' },
  ],
});
