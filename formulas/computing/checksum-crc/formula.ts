import { defineFormula, f } from 'formulast';
import { hex, parseHex, utf8 } from '../_shared/bytes';

// [name, width, polynomial, init, reflected, xorout]
type Crc = [string, number, number, number, boolean, number];
const CRCS = {
  crc32: ['CRC-32 (zip, Ethernet, PNG)', 32, 0x04c11db7, 0xffffffff, true, 0xffffffff],
  crc32c: ['CRC-32C (Castagnoli, iSCSI)', 32, 0x1edc6f41, 0xffffffff, true, 0xffffffff],
  crc32mpeg: ['CRC-32/MPEG-2', 32, 0x04c11db7, 0xffffffff, false, 0],
  crc16arc: ['CRC-16/ARC', 16, 0x8005, 0, true, 0],
  crc16modbus: ['CRC-16/MODBUS', 16, 0x8005, 0xffff, true, 0],
  crc16ccitt: ['CRC-16/CCITT-FALSE (IBM-3740)', 16, 0x1021, 0xffff, false, 0],
  crc16xmodem: ['CRC-16/XMODEM', 16, 0x1021, 0, false, 0],
  crc16kermit: ['CRC-16/KERMIT', 16, 0x1021, 0, true, 0],
  crc16x25: ['CRC-16/X-25', 16, 0x1021, 0xffff, true, 0xffff],
  crc8: ['CRC-8/SMBUS', 8, 0x07, 0, false, 0],
  crc8maxim: ['CRC-8/MAXIM (1-Wire)', 8, 0x31, 0, true, 0],
} satisfies Record<string, Crc>;
type Algo = keyof typeof CRCS | 'adler32' | 'fletcher16';

const NAMES: Record<Algo, string> = {
  ...(Object.fromEntries(Object.entries(CRCS).map(([k, v]) => [k, v[0]])) as Record<
    keyof typeof CRCS,
    string
  >),
  adler32: 'Adler-32 (zlib)',
  fletcher16: 'Fletcher-16',
};

const reflect = (v: number, w: number) => {
  let r = 0;
  for (let i = 0; i < w; i++) r = ((r << 1) | ((v >>> i) & 1)) >>> 0;
  return r;
};

function crc([, w, poly, init, refl, xorout]: Crc, data: number[]): number {
  const mask = w === 32 ? 0xffffffff : (1 << w) - 1;
  const table = new Array<number>(256);
  const rp = refl ? reflect(poly, w) : 0;
  for (let i = 0; i < 256; i++) {
    let c: number;
    if (refl) {
      c = i;
      for (let b = 0; b < 8; b++) c = c & 1 ? ((c >>> 1) ^ rp) >>> 0 : c >>> 1;
    } else {
      const top = 2 ** (w - 1);
      c = (i << (w - 8)) >>> 0;
      for (let b = 0; b < 8; b++) c = ((c & top ? (c << 1) ^ poly : c << 1) & mask) >>> 0;
    }
    table[i] = c;
  }
  let c = refl ? reflect(init, w) : init;
  if (refl)
    for (let i = 0; i < data.length; i++) c = ((c >>> 8) ^ table[(c ^ data[i]) & 255]) >>> 0;
  else
    for (let i = 0; i < data.length; i++)
      c = (((c << 8) ^ table[((c >>> (w - 8)) ^ data[i]) & 255]) & mask) >>> 0;
  return (c ^ xorout) >>> 0;
}

function adler(data: number[]) {
  let a = 1;
  let b = 0;
  for (const d of data) {
    a = (a + d) % 65521;
    b = (b + a) % 65521;
  }
  return b * 65536 + a;
}

function fletcher(data: number[]) {
  let a = 0;
  let b = 0;
  for (const d of data) {
    a = (a + d) % 255;
    b = (b + a) % 255;
  }
  return (b << 8) | a;
}

const widthOf = (a: Algo) => (a === 'adler32' ? 32 : a === 'fletcher16' ? 16 : CRCS[a][1]);
const compute = (a: Algo, d: number[]) =>
  a === 'adler32' ? adler(d) : a === 'fletcher16' ? fletcher(d) : crc(CRCS[a], d);

export default defineFormula({
  title: 'CRC checksum',
  summary: 'Computes CRC-32, CRC-16, CRC-8, Adler-32, and Fletcher checksums of text or raw bytes.',
  about:
    'A cyclic redundancy check catches accidental corruption in files, network frames, and serial protocols. Many variants share a width but differ in polynomial, starting value, and bit order, so the table lists every supported variant to help identify an unknown one. Text is encoded as UTF-8; choose hex for binary data. Names follow the CRC RevEng catalogue. Checksums detect accidents only and offer no protection against deliberate tampering.',
  tags: [
    'crc',
    'crc32',
    'crc16',
    'checksum',
    'modbus',
    'ccitt',
    'adler32',
    'fletcher',
    'crc32c',
    'what is the crc of this data',
  ],
  sources: [
    {
      title: 'Williams, Catalogue of parametrised CRC algorithms',
      url: 'https://reveng.sourceforge.io/crc-catalogue/all.htm',
    },
    {
      title: 'RFC 1950, ZLIB Compressed Data Format Specification',
      url: 'https://www.rfc-editor.org/rfc/rfc1950',
    },
  ],
  inputs: {
    encoding: f.choice({
      label: 'Read data as',
      default: 'text',
      options: { text: 'UTF-8 text', hex: 'Hex bytes' },
    }),
    data: f.text({
      label: 'Data',
      maxLength: 4000,
      multiline: true,
      follows: {
        encoding: { hex: { label: 'Data in hex', help: 'For example 01 03 00 00 00 0A.' } },
      },
    }),
    algorithm: f.choice<Algo>({ label: 'Algorithm', default: 'crc32', options: NAMES }),
    expected: f.optional(
      f.text({
        label: 'Expected checksum (hex)',
        maxLength: 12,
        help: 'Optional. Checks for a match.',
      }),
    ),
  },
  outputs: {
    checksum: f.text({ label: 'Checksum' }),
    decimal: f.integer({ label: 'Decimal', grouping: false }),
    littleEndian: f.text({ label: 'Bytes, little-endian' }),
    length: f.integer({ label: 'Input length', unit: 'bytes' }),
    matches: f.optional(f.boolean({ label: 'Matches expected' })),
    all: f.table({
      label: 'Every algorithm',
      columns: { name: f.text({ label: 'Algorithm' }), value: f.text({ label: 'Checksum' }) },
    }),
  },
  compute: ({ data, algorithm, encoding, expected }) => {
    const bytes = encoding === 'hex' ? parseHex(data, 'data') : utf8(data);
    const show = (a: Algo, v: number) => hex(v, widthOf(a) / 4);
    const v = compute(algorithm, bytes);
    const h = show(algorithm, v);
    const want = expected?.trim().replace(/^0x/i, '');
    return {
      checksum: `0x${h}`,
      decimal: v,
      littleEndian: h.match(/../g)!.reverse().join(' '),
      length: bytes.length,
      matches: want === undefined ? null : /^[0-9a-f]+$/i.test(want) && parseInt(want, 16) === v,
      all: (Object.keys(NAMES) as Algo[]).map((a) => ({
        name: NAMES[a],
        value: `0x${show(a, compute(a, bytes))}`,
      })),
    };
  },
  examples: [
    {
      title: 'Standard check string',
      inputs: { data: '123456789' },
      outputs: {
        checksum: '0xCBF43926',
        decimal: 3421780262,
        littleEndian: '26 39 F4 CB',
        length: 9,
        all: [
          'CBF43926',
          'E3069283',
          '0376E6E7',
          'BB3D',
          '4B37',
          '29B1',
          '31C3',
          '2189',
          '906E',
          'F4',
          'A1',
          '091E01DE',
          '1EDE',
        ].map((v) => ({ value: `0x${v}` })),
      },
    },
    {
      title: 'Modbus request frame',
      inputs: {
        data: '01 03 00 00 00 0A',
        encoding: 'hex',
        algorithm: 'crc16modbus',
        expected: 'CDC5',
      },
      outputs: { checksum: '0xCDC5', littleEndian: 'C5 CD', matches: true },
    },
    {
      title: 'Adler-32 of “Wikipedia”',
      inputs: { data: 'Wikipedia', algorithm: 'adler32' },
      outputs: { checksum: '0x11E60398' },
    },
    {
      title: 'Fletcher-16 of “abcde”',
      inputs: { data: 'abcde', algorithm: 'fletcher16' },
      outputs: { checksum: '0xC8F0' },
    },
    {
      title: 'UTF-8 text',
      inputs: { data: 'Grüße, 世界 🌍', expected: '0' },
      outputs: { checksum: '0x58BADDFD', length: 20, matches: false },
    },
  ],
  refusals: [{ inputs: { data: 'abc', encoding: 'hex' }, message: 'even number' }],
});
