import { check, defineFormula, f, refuse } from 'formulast';
import { contrast, hexOf, luminance, readHex } from '../_shared/w3-design-css';
import { capacity, encode, type Level, type Mode, pathOf } from './encode';

const MAX_VERSION = 25;
const MAX_TEXT = 3000;

const LEVELS = {
  L: 'L, low (about 7%)',
  M: 'M, medium (about 15%)',
  Q: 'Q, quartile (about 25%)',
  H: 'H, high (about 30%)',
};
const MODES = {
  auto: 'Automatic',
  numeric: 'Numeric',
  alphanumeric: 'Alphanumeric',
  byte: 'Byte (UTF-8)',
};
const NAMES: Record<Mode, string> = {
  numeric: 'Numeric',
  alphanumeric: 'Alphanumeric',
  byte: 'Byte',
};

/** A long, varied text for the worst-case probes. */
const long = (n: number, alphabet: string) => {
  let s = '';
  for (let i = 0, x = 7; i < n; i++) {
    x = (x * 75 + 74) % 65537;
    s += alphabet[x % alphabet.length];
  }
  return s;
};

export default defineFormula({
  title: 'QR code',
  summary: 'Encodes text or a link as a QR code you can download as an SVG image.',
  about:
    'Makes a standard model 2 QR code in the smallest version that fits, up to version 25. Higher error correction survives more damage or a logo but makes a denser code; M suits most uses. Automatic encoding splits the text into numeric, alphanumeric, and byte segments to save space. Other characters are stored as UTF-8. Most generators leave that unmarked, as here by default; turn on the UTF-8 marker for scanners that garble accents. The mask with the lowest penalty score is chosen, counting the area outside the code as light, so other generators may draw a different but equally valid pattern. Keep a margin of four modules and test printed codes. Kanji mode, Micro QR, and split codes are not supported.',
  tags: [
    'qr code generator',
    'make a qr code',
    'qr svg',
    'barcode',
    'how to create a qr code',
    'link to qr code',
    'iso 18004',
    'vcard qr',
  ],
  sources: [
    {
      title: 'ISO/IEC 18004:2015, QR Code bar code symbology specification',
      url: 'https://www.iso.org/standard/62021.html',
    },
    {
      title: 'Denso Wave, QR code versions and error correction',
      url: 'https://www.qrcode.com/en/about/version.html',
    },
  ],
  inputs: {
    text: f.text({
      label: 'Text or link',
      multiline: true,
      maxLength: MAX_TEXT,
      help: 'Encoded exactly as typed, including spaces and line breaks.',
    }),
    level: f.choice({
      label: 'Error correction',
      options: LEVELS,
      default: 'M',
      help: 'Roughly how much of the code can be damaged and still read.',
    }),
    boost: f.boolean({
      label: 'Raise error correction if it fits',
      default: false,
      help: 'Uses the highest level that fits without making the code larger.',
    }),
    mode: f.choice({ label: 'Encoding', options: MODES, default: 'auto', advanced: true }),
    minVersion: f.integer({
      label: 'Smallest version',
      min: 1,
      max: MAX_VERSION,
      default: 1,
      advanced: true,
      help: 'Version 1 is 21 × 21 modules and each version adds four per side.',
    }),
    mask: f.optional(
      f.integer({
        label: 'Mask pattern',
        min: 0,
        max: 7,
        advanced: true,
        help: 'Leave blank to pick the mask that is easiest to scan.',
      }),
    ),
    eci: f.boolean({
      label: 'Add UTF-8 marker',
      default: false,
      advanced: true,
      help: 'Adds an ECI 26 header when the text has characters outside ASCII. A few older scanners reject it.',
    }),
    margin: f.integer({
      label: 'Margin',
      unit: 'modules',
      min: 0,
      max: 20,
      default: 4,
      advanced: true,
      help: 'The standard asks for four blank modules on every side.',
    }),
    scale: f.integer({
      label: 'Module size',
      unit: 'px',
      min: 1,
      max: 40,
      default: 10,
      advanced: true,
    }),
    color: f.text({
      label: 'Module color',
      maxLength: 16,
      default: '#000000',
      advanced: true,
      help: 'A dark hex color. The background stays white.',
    }),
  },
  outputs: {
    symbol: f.text({ label: 'QR code version' }),
    dimensions: f.text({ label: 'Size' }),
    encoding: f.text({ label: 'Encoding used' }),
    used: f.percent({ label: 'Capacity used', decimals: 0 }),
    svg: f.code({ label: 'QR code', syntax: 'svg', maxLength: 50000 }),
    holds: f.text({
      label: 'This version holds',
      help: 'The most characters of one kind this version and level can store.',
    }),
    maskUsed: f.integer({ label: 'Mask' }),
    warning: f.optional(f.text({ label: 'Note' })),
    version: f.hidden(f.integer({ label: 'Version number' })),
    levelUsed: f.hidden(f.choice({ label: 'Error correction used', options: LEVELS })),
    modules: f.hidden(f.integer({ label: 'Modules per side' })),
    dataBits: f.hidden(f.integer({ label: 'Bits used', unit: 'bits' })),
    dataCodewords: f.hidden(f.integer({ label: 'Data codewords' })),
    eccCodewords: f.hidden(f.integer({ label: 'Error correction codewords' })),
    blocks: f.hidden(f.integer({ label: 'Error correction blocks' })),
    matrix: f.hidden(
      f.list({
        label: 'Modules',
        help: 'One string per row from the top, without the margin: 1 is dark and 0 is light.',
        of: f.text({ label: 'Row' }),
      }),
    ),
  },
  compute: (i) => {
    check(i.text.length > 0, 'Enter some text or a link to encode.', 'text');
    const rgb = readHex(i.color);
    check(rgb, 'Enter a hex color such as #1a2b3c.', 'color');
    const ratio = contrast(luminance(rgb), 1);
    check(
      ratio >= 3,
      'That color is too light on white for scanners. Choose a darker one.',
      'color',
    );
    const q = encode(i.text, {
      level: i.level,
      minVersion: i.minVersion,
      maxVersion: MAX_VERSION,
      mask: i.mask,
      mode: i.mode,
      boost: i.boost,
      eci: i.eci,
    });
    if ('error' in q) {
      if (q.error === 'mode')
        refuse(
          q.mode === 'numeric'
            ? 'Numeric encoding takes only the digits 0–9. Choose Automatic instead.'
            : 'Alphanumeric encoding takes only digits, capital letters A–Z, spaces, and $%*+-./:. Choose Automatic instead.',
          'mode',
        );
      const most = capacity(MAX_VERSION, i.level, q.mode, q.eci);
      refuse(
        `This is too long for error correction ${i.level}, which holds about ${most} ${q.mode === 'byte' ? 'bytes' : 'characters'}. Shorten the text${i.level === 'L' ? '' : ' or choose a lower level'}.`,
        'text',
      );
    }
    const n = q.size;
    const side = n + 2 * i.margin;
    const px = side * i.scale;
    const ink = hexOf(rgb);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${-i.margin} ${-i.margin} ${side} ${side}" shape-rendering="crispEdges">` +
      `<rect x="${-i.margin}" y="${-i.margin}" width="${side}" height="${side}" fill="#fff"/>` +
      `<path transform="translate(0 .5)" fill="none" stroke="${ink === '#000000' ? '#000' : ink}" d="${pathOf(q.cells, n)}"/></svg>`;

    const matrix: string[] = [];
    for (let y = 0; y < n; y++) matrix.push(q.cells.subarray(y * n, y * n + n).join(''));

    const notes: string[] = [];
    if (i.margin < 4) notes.push('A margin under four modules can stop some scanners.');
    if (ratio < 7) notes.push('A darker module color scans more reliably.');

    const only = q.modes.length === 1 ? q.modes[0] : 'byte';
    const most = capacity(q.version, q.level, only, q.eci);
    const unit = only === 'numeric' ? 'digits' : only === 'byte' ? 'bytes' : 'characters';
    return {
      symbol: `${q.version}-${q.level}`,
      dimensions: `${n} × ${n} modules`,
      encoding: q.modes.map((m) => NAMES[m]).join(' + ') + (q.eci ? ' (UTF-8 marked)' : ''),
      used: (100 * q.usedBits) / (q.dataCodewords * 8),
      svg,
      holds: `${most} ${unit}`,
      maskUsed: q.mask,
      warning: notes.length ? notes.join(' ') : null,
      version: q.version,
      levelUsed: q.level as Level,
      modules: n,
      dataBits: q.usedBits,
      dataCodewords: q.dataCodewords,
      eccCodewords: q.eccCodewords,
      blocks: q.blocks,
      matrix,
    };
  },
  checks: {
    'Size follows the version': (o) =>
      o.modules === 17 + 4 * o.version &&
      o.matrix.length === o.modules &&
      o.matrix.every((r) => r.length === o.modules),
    'Data fits': (o, i) =>
      o.dataBits <= o.dataCodewords * 8 &&
      o.version >= i.minVersion &&
      o.version <= MAX_VERSION &&
      'LMQH'.indexOf(o.levelUsed) >= 'LMQH'.indexOf(i.level),
    'Finder patterns are in place': (o) =>
      o.matrix[0].startsWith('11111110') &&
      o.matrix[0].endsWith('01111111') &&
      o.matrix[o.modules - 1].startsWith('11111110'),
    'SVG fits': (o) => o.svg.length <= 50000,
  },
  probes: [
    {
      text: long(1270, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'),
      level: 'L',
    },
    { text: `${long(2990, '0123456789')}a`, level: 'L' },
    { text: long(530, 'abcdefghijklmnopqrstuvwxyz0123456789'), level: 'H', boost: true },
    { text: 'é'.repeat(600), level: 'L', eci: true },
  ],
  examples: [
    {
      title: 'Link to a menu',
      inputs: { text: 'https://example.com/cafe/spring-menu' },
      outputs: {
        symbol: '3-M',
        modules: 29,
        encoding: 'Byte',
        dataBits: 300,
        dataCodewords: 44,
        eccCodewords: 26,
        holds: '42 bytes',
      },
    },
    {
      title: 'Digits from the standard',
      inputs: { text: '01234567' },
      outputs: { symbol: '1-M', encoding: 'Numeric', dataBits: 41, holds: '34 digits' },
    },
    {
      title: 'Capital letters',
      inputs: { text: 'HELLO WORLD', level: 'Q' },
      outputs: {
        symbol: '1-Q',
        encoding: 'Alphanumeric',
        dataBits: 74,
        holds: '16 characters',
      },
    },
    {
      title: 'Contact card with high correction',
      inputs: {
        text: 'BEGIN:VCARD\nVERSION:3.0\nN:Rivera;Ana\nFN:Ana Rivera\nORG:Northside Studio\nTEL;TYPE=work:+1-312-555-0142\nEMAIL:ana@example.com\nURL:https://example.com\nEND:VCARD',
        level: 'H',
        mode: 'byte',
      },
      outputs: { symbol: '13-H', modules: 69, dataCodewords: 180, eccCodewords: 352, blocks: 16 },
    },
    {
      title: 'Free extra correction',
      inputs: { text: 'https://example.com/r/42', level: 'L', boost: true },
      outputs: { symbol: '2-M', levelUsed: 'M' },
    },
    {
      title: 'Accents with a UTF-8 marker',
      inputs: { text: 'Café Müller – Zürich', eci: true },
      outputs: { symbol: '2-M', encoding: 'Byte (UTF-8 marked)', dataBits: 224 },
    },
    {
      title: 'Fixed size and mask',
      inputs: { text: '4006381333931', level: 'L', minVersion: 7, mask: 3 },
      outputs: { symbol: '7-L', modules: 45, maskUsed: 3, dataCodewords: 156, blocks: 2 },
    },
  ],
  refusals: [
    { inputs: { text: '' }, message: 'Enter some text' },
    { inputs: { text: 'abc', mode: 'numeric' }, message: 'digits' },
    { inputs: { text: 'x'.repeat(1300), level: 'L' }, message: 'too long' },
    { inputs: { text: 'hello', color: '#eeeeee' }, message: 'too light' },
  ],
});
