import { check, defineFormula, f } from 'formulast';

/** Usable Gbit/s after line coding, and whether the link can carry DSC. */
const LINKS: [string, number, boolean][] = [
  ['HDMI 1.4', 8.16, false],
  ['HDMI 2.0', 14.4, false],
  ['HDMI 2.1 (40 Gbit/s)', (40 * 16) / 18, true],
  ['HDMI 2.1 (48 Gbit/s)', (48 * 16) / 18, true],
  ['DisplayPort 1.1 (HBR)', 8.64, false],
  ['DisplayPort 1.2 (HBR2)', 17.28, false],
  ['DisplayPort 1.4 (HBR3)', 25.92, true],
  ['DisplayPort 2.1 (UHBR10)', (40 * 128) / 132, true],
  ['DisplayPort 2.1 (UHBR13.5)', (54 * 128) / 132, true],
  ['DisplayPort 2.1 (UHBR20)', (80 * 128) / 132, true],
];

function vsync(w: number, h: number) {
  if (h % 3 === 0 && (h * 4) / 3 === w) return 4;
  if (h % 9 === 0 && (h * 16) / 9 === w) return 5;
  if (h % 10 === 0 && (h * 16) / 10 === w) return 6;
  if ((h % 4 === 0 && (h * 5) / 4 === w) || (h % 9 === 0 && (h * 15) / 9 === w)) return 7;
  return 10;
}

/** VESA CVT reduced blanking, progressive, without margins. Clock in MHz. */
function cvt(w: number, h: number, hz: number, v2: boolean) {
  const active = v2 ? w : Math.floor(w / 8) * 8;
  const period = (1e6 / hz - 460) / h;
  const least = v2 ? 1 + 8 + 6 : 3 + vsync(active, h) + 6;
  const vtotal = h + Math.max(least, Math.floor(460 / period) + 1);
  const htotal = active + (v2 ? 80 : 160);
  const per = v2 ? 1000 : 4;
  const clock = Math.floor(((hz * vtotal * htotal) / 1e6) * per + 1e-9) / per;
  return { clock, htotal, vtotal };
}

export default defineFormula({
  title: 'Display bandwidth',
  summary:
    'Works out the data rate a display mode needs and which HDMI and DisplayPort links carry it.',
  about:
    'The data rate of a video signal is its pixel clock times the bits sent per pixel. The pixel clock includes blanking intervals around each frame, estimated here with the VESA reduced blanking formulas that most monitors follow. Televisions often use wider CEA-861 timings, so enter a known pixel clock when you have one. Link capacities are the usable rates after line coding. Error correction and packet overhead take a few percent more on newer links, so a mode right at the limit may not work. HDMI 1.4 and 2.0 send 4:2:2 video at the 8-bit 4:4:4 rate. Compression (DSC) needs HDMI 2.1 or DisplayPort 1.4 or later.',
  tags: [
    'display bandwidth',
    'hdmi bandwidth',
    'displayport',
    'pixel clock',
    'cvt-rb',
    'refresh rate',
    'chroma subsampling',
    'dsc',
    'can hdmi 2.0 do 4k 60hz',
  ],
  equation:
    'data rate = pixel clock × bits per pixel\nbits per pixel = 3 × depth (4:4:4), 2 × depth (4:2:2), 1.5 × depth (4:2:0)\nCVT-RBv2: h total = width + 80, vertical blanking ≥ 460 µs',
  sources: [
    {
      title: 'VESA Coordinated Video Timings (CVT) Standard, version 1.2',
      url: 'https://vesa.org/vesa-standards/',
    },
    {
      title: 'Tom Verbeure, Video Timings Calculator',
      url: 'https://tomverbeure.github.io/video_timings_calculator',
    },
  ],
  inputs: {
    width: f.integer({ label: 'Width', unit: 'px', min: 320, max: 16384 }),
    height: f.integer({ label: 'Height', unit: 'px', min: 200, max: 16384 }),
    refresh: f.number({ label: 'Refresh rate', unit: 'Hz', min: 10, max: 1000 }),
    depth: f.choice({
      label: 'Color depth',
      default: 'b8',
      options: {
        b6: '6 bits per channel',
        b8: '8 bits per channel',
        b10: '10 bits per channel',
        b12: '12 bits per channel',
      },
    }),
    chroma: f.choice({
      label: 'Color format',
      default: 'c444',
      options: { c444: 'RGB or YCbCr 4:4:4', c422: 'YCbCr 4:2:2', c420: 'YCbCr 4:2:0' },
    }),
    timing: f.choice({
      label: 'Timing',
      default: 'rb2',
      options: {
        rb2: 'CVT reduced blanking v2',
        rb: 'CVT reduced blanking v1',
        none: 'No blanking (active pixels only)',
        custom: 'Known pixel clock',
      },
    }),
    knownClock: f.optional(
      f.number({
        label: 'Pixel clock',
        unit: 'MHz',
        min: 1,
        max: 100000,
        when: { timing: 'custom' },
      }),
    ),
    dsc: f.optional(
      f.number({
        label: 'Compressed bits per pixel (DSC)',
        unit: 'bits',
        min: 6,
        max: 24,
        advanced: true,
        help: 'Leave blank for uncompressed video. 8 to 12 is typical. Needs HDMI 2.1 or DisplayPort 1.4 or later.',
      }),
    ),
  },
  outputs: {
    rate: f.number({ label: 'Data rate', unit: 'Gbit/s', decimals: 2 }),
    clock: f.number({ label: 'Pixel clock', unit: 'MHz', decimals: 2 }),
    bpp: f.number({ label: 'Bits per pixel' }),
    totals: f.optional(f.text({ label: 'Frame size with blanking' })),
    hdmi: f.text({ label: 'Slowest HDMI link that fits' }),
    dp: f.text({ label: 'Slowest DisplayPort link that fits' }),
    links: f.table({
      label: 'Links',
      columns: {
        link: f.text({ label: 'Link' }),
        capacity: f.number({ label: 'Capacity', unit: 'Gbit/s', decimals: 2 }),
        use: f.optional(f.percent({ label: 'Used', decimals: 0 })),
        fits: f.boolean({ label: 'Fits' }),
      },
    }),
  },
  compute: (i) => {
    const depth = { b6: 6, b8: 8, b10: 10, b12: 12 }[i.depth];
    const bpp = i.dsc ?? depth * { c444: 3, c422: 2, c420: 1.5 }[i.chroma];
    let clock = (i.width * i.height * i.refresh) / 1e6;
    let totals: string | null = null;
    if (i.timing === 'rb' || i.timing === 'rb2') {
      const t = cvt(i.width, i.height, i.refresh, i.timing === 'rb2');
      clock = t.clock;
      totals = `${t.htotal} × ${t.vtotal}`;
    } else if (i.timing === 'custom') {
      check(i.knownClock !== null, 'Enter the pixel clock.', 'knownClock');
      clock = i.knownClock;
    }
    const rate = (clock * bpp) / 1000;
    const packed = i.dsc !== null;
    const links = LINKS.map(([link, capacity, dsc], n) => {
      if (packed && !dsc) return { link: `${link}, no DSC`, capacity, use: null, fits: false };
      const need = n < 2 && i.chroma === 'c422' && !packed ? (clock * 24) / 1000 : rate;
      return { link, capacity, use: (need / capacity) * 100, fits: need <= capacity + 1e-9 };
    });
    const none = packed ? 'None at this compression' : 'None without compression';
    const first = (p: string) => links.find((l) => l.link.startsWith(p) && l.fits)?.link ?? none;
    return { rate, clock, bpp, totals, hdmi: first('HDMI'), dp: first('DisplayPort'), links };
  },
  examples: [
    {
      title: '1440p at 144 Hz',
      inputs: { width: 2560, height: 1440, refresh: 144 },
      outputs: {
        clock: 586.586,
        rate: 14.078064,
        totals: '2640 × 1543',
        hdmi: 'HDMI 2.0',
        dp: 'DisplayPort 1.2 (HBR2)',
      },
    },
    {
      title: '4K at 60 Hz, reduced blanking v1',
      inputs: { width: 3840, height: 2160, refresh: 60, timing: 'rb' },
      outputs: { clock: 533.25, rate: 12.798, totals: '4000 × 2222' },
    },
    {
      title: '4K at 120 Hz in 10-bit color',
      inputs: { width: 3840, height: 2160, refresh: 120, depth: 'b10' },
      outputs: { clock: 1075.804, rate: 32.27412, bpp: 30, dp: 'DisplayPort 2.1 (UHBR10)' },
    },
    {
      title: '1080p60 with the CEA-861 clock',
      inputs: { width: 1920, height: 1080, refresh: 60, timing: 'custom', knownClock: 148.5 },
      outputs: { rate: 3.564, hdmi: 'HDMI 1.4' },
    },
    {
      title: 'Compressed 4K at 120 Hz',
      inputs: { width: 3840, height: 2160, refresh: 120, timing: 'none', dsc: 12 },
      outputs: {
        clock: 995.328,
        rate: 11.943936,
        hdmi: 'HDMI 2.1 (40 Gbit/s)',
        dp: 'DisplayPort 1.4 (HBR3)',
      },
    },
  ],
});
