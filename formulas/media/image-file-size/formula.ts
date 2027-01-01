import { defineFormula, f } from 'formulast';

const LAYOUTS = {
  rgb: ['RGB color (3 channels)', 3],
  rgba: ['RGB with alpha (4 channels)', 4],
  cmyk: ['CMYK (4 channels)', 4],
  single: ['Grayscale or raw sensor (1 channel)', 1],
} as const;

export default defineFormula({
  title: 'Image file size',
  summary: 'Works out the uncompressed size of an image and how many fit on a memory card.',
  about:
    'An uncompressed image stores a fixed number of bits for every pixel. Ordinary photos use 8 bits in each of three color channels, while camera raw files usually store one 12- or 14-bit value per pixel. JPEG, PNG, and compressed raw files are smaller, so enter a compression ratio if you know a typical one. Card capacity uses decimal gigabytes, as cards are labeled. File headers, metadata, row padding, and formatting take a little extra space.',
  tags: [
    'uncompressed image size',
    'bitmap size',
    'raw file size',
    'photos per card',
    'memory card capacity',
    'bit depth',
    'storage',
    'photography',
    'how many photos fit on a card',
  ],
  equation:
    'bytes = ⌈width × height × channels × bits per channel ÷ 8⌉\nstored bytes = ⌈bytes ÷ compression ratio⌉\nimages that fit = ⌊card capacity ÷ stored bytes⌋',
  sources: [
    {
      title: 'BBC Bitesize, Images: image file size',
      url: 'https://www.bbc.co.uk/bitesize/guides/zfspfcw/revision/8',
    },
    {
      title: 'NIST, Prefixes for binary multiples',
      url: 'https://physics.nist.gov/cuu/Units/binary.html',
    },
  ],
  inputs: {
    width: f.integer({ label: 'Width', unit: 'px', min: 1, max: 1000000 }),
    height: f.integer({ label: 'Height', unit: 'px', min: 1, max: 1000000 }),
    layout: f.choice({
      label: 'Color layout',
      options: Object.fromEntries(Object.entries(LAYOUTS).map(([k, v]) => [k, v[0]])) as Record<
        keyof typeof LAYOUTS,
        string
      >,
      default: 'rgb',
    }),
    bits: f.integer({
      label: 'Bits per channel',
      unit: 'bits',
      min: 1,
      max: 32,
      default: 8,
      help: 'A “24-bit” RGB image has 8 bits per channel.',
    }),
    card: f.number({
      label: 'Card or drive capacity',
      unit: 'GB',
      min: 0.001,
      max: 1000000,
      default: 64,
    }),
    compression: f.number({
      label: 'Compression ratio',
      unit: '×',
      min: 1,
      max: 1000,
      default: 1,
      advanced: true,
      help: '1 is uncompressed. 10 means files are a tenth of the uncompressed size.',
    }),
  },
  outputs: {
    megabytes: f.number({ label: 'Uncompressed size', unit: 'MB' }),
    fits: f.integer({ label: 'Images that fit' }),
    stored: f.optional(f.number({ label: 'Compressed size per image', unit: 'MB' })),
    mebibytes: f.number({ label: 'Uncompressed size in binary units', unit: 'MiB' }),
    bytes: f.integer({ label: 'Uncompressed size in bytes', unit: 'bytes' }),
    depth: f.integer({ label: 'Total bit depth', unit: 'bits/pixel' }),
    megapixels: f.number({ label: 'Resolution', unit: 'MP' }),
  },
  compute: ({ width, height, layout, bits, card, compression }) => {
    const depth = LAYOUTS[layout][1] * bits;
    const bytes = Math.ceil((width * height * depth) / 8);
    const stored = Math.ceil(bytes / compression - 1e-9) || 1;
    return {
      megabytes: bytes / 1e6,
      fits: Math.floor((card * 1e9) / stored + 1e-9),
      stored: compression > 1 ? stored / 1e6 : null,
      mebibytes: bytes / 2 ** 20,
      bytes,
      depth,
      megapixels: (width * height) / 1e6,
    };
  },
  examples: [
    {
      title: '24 MP photo in 8-bit RGB',
      inputs: { width: 6000, height: 4000 },
      outputs: { bytes: 72000000, megabytes: 72, fits: 888, depth: 24, stored: null },
    },
    {
      title: '14-bit raw files on a 64 GB card',
      inputs: { width: 6000, height: 4000, layout: 'single', bits: 14 },
      outputs: { megabytes: 42, mebibytes: 40.054321, fits: 1523 },
    },
    {
      title: 'Small 16-bit image',
      inputs: { width: 400, height: 200, layout: 'single', bits: 16, card: 1 },
      outputs: { bytes: 160000, megabytes: 0.16, fits: 6250 },
    },
    {
      title: '4K frame with 10:1 compression',
      inputs: { width: 3840, height: 2160, card: 128, compression: 10 },
      // 24,883,200 bytes ÷ 10 = 2,488,320; 128e9 ÷ that = 51,440.3
      outputs: { megabytes: 24.8832, stored: 2.48832, fits: 51440 },
    },
  ],
});
