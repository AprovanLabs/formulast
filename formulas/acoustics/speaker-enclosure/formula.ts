import { check, defineFormula, f, formatNumber } from 'formulast';
import { C20, scale, sized, sizedOut, unitsInput } from '../_shared/units';

const driver = { sizing: 'driver' };
const given = { sizing: 'given' };
const ported = { box: 'ported' };

const ENDS = { one: 0.732, both: 0.85, free: 0.614 };

/** −3 dB point of a sealed box as a multiple of its resonance. */
function f3Ratio(q: number) {
  const a = 1 / (q * q) - 2;
  return Math.sqrt((a + Math.sqrt(a * a + 4)) / 2);
}

export default defineFormula({
  title: 'Speaker enclosure',
  summary: 'Sizes a sealed or ported speaker box and gives its cut dimensions and port length.',
  about:
    'Start from the driver’s Thiele–Small parameters or from a net volume you already know. Sealed boxes follow Small’s model for an unfilled box; a Qtc of 0.707 is maximally flat. Ported boxes use Keele’s fit to flat fourth-order alignments, a starting point meant for Qts of about 0.2 to 0.5. Several drivers share one chamber. Port length uses the Helmholtz formula at 343 m/s, measured from the outside of the baffle, with a slot treated as a round port of equal area. Cut ports long and check the tuning. Gross volume adds the displacement you enter and the part of the port inside the box, with one divider per slot and no wall for round tubes. Leave width or height blank for a box proportioned 1.6 : 1.25 : 1 inside. Full-size front and back panels cover the top and bottom, which cover the sides.',
  tags: [
    'subwoofer box',
    'speaker box',
    'ported box',
    'sealed box',
    'port length',
    'thiele small',
    'bass reflex',
    'car audio',
    'what size box for my subwoofer',
  ],
  equation:
    'sealed: Vb = Vas ÷ ((Qtc ÷ Qts)² − 1), fc = fs·Qtc ÷ Qts\nf3 = fc·√((a + √(a² + 4)) ÷ 2), a = 1 ÷ Qtc² − 2\nported: Vb = 15·Vas·Qts^2.87, fb = 0.42·fs·Qts^−0.9, f3 = 0.26·fs·Qts^−1.4\nport length = c²·n·A ÷ ((2π·fb)²·Vb) − k·D',
  sources: [
    { title: 'R. H. Small, Closed-Box Loudspeaker Systems, JAES 20–21 (1972–73)' },
    {
      title: 'D. B. Keele’s vented enclosure formulas, as given by US Enclosure',
      url: 'https://www.usenclosure.com/Enclosure%20Formulas/enclosure_formula.html',
    },
    {
      title: 'SpeakerBuild, sealed and ported box formulas',
      url: 'https://speakerbuild.net/calculators/',
    },
    {
      title: 'Omni Calculator, port length and end correction factors',
      url: 'https://www.omnicalculator.com/other/port-length',
    },
  ],
  inputs: {
    units: unitsInput('L, mm', 'ft³, in'),
    box: f.choice({
      label: 'Box type',
      options: { sealed: 'Sealed', ported: 'Ported' },
      default: 'sealed',
    }),
    sizing: f.choice({
      label: 'Size the box from',
      options: { driver: 'Driver parameters', given: 'A known net volume' },
      default: 'driver',
    }),
    fs: f.optional(
      f.number({ label: 'Driver resonance (Fs)', unit: 'Hz', min: 10, max: 300, when: driver }),
    ),
    qts: f.optional(f.number({ label: 'Driver total Q (Qts)', min: 0.1, max: 1.5, when: driver })),
    vas: f.optional(
      sized('Equivalent volume (Vas)', 'box', [0.5, 2000], [0.02, 70], { when: driver }),
    ),
    qtc: f.number({
      label: 'Target system Q (Qtc)',
      min: 0.5,
      max: 2,
      // biome-ignore lint/suspicious/noApproximativeNumericConstant: the rounded value people type
      default: 0.707,
      when: { ...driver, box: 'sealed' },
      help: '0.707 is maximally flat. Higher values give a smaller box and a bass peak.',
    }),
    drivers: f.integer({ label: 'Number of drivers', min: 1, max: 8, default: 1, when: driver }),
    volume: f.optional(
      sized('Net internal volume', 'box', [0.5, 5000], [0.02, 180], { when: given }),
    ),
    tuning: f.optional(
      f.number({
        label: 'Tuning frequency',
        unit: 'Hz',
        min: 15,
        max: 200,
        when: { ...given, ...ported },
      }),
    ),
    shape: f.choice({
      label: 'Port shape',
      options: { round: 'Round tube', slot: 'Rectangular slot' },
      default: 'round',
      when: ported,
    }),
    diameter: sized('Port inside diameter', 'small', [10, 400, 75], [0.5, 16, 3], {
      when: { ...ported, shape: 'round' },
    }),
    ports: f.integer({ label: 'Number of ports', min: 1, max: 8, default: 1, when: ported }),
    slotWidth: sized('Slot width', 'small', [10, 500, 50], [0.5, 20, 2], {
      when: { ...ported, shape: 'slot' },
    }),
    slotHeight: sized('Slot height', 'small', [10, 2000, 300], [0.5, 80, 12], {
      when: { ...ported, shape: 'slot' },
      help: 'Usually the inside height of the box, so one divider closes the slot.',
    }),
    ends: f.choice({
      label: 'Port ends',
      options: {
        one: 'One flanged, one free (0.732 × D)',
        both: 'Both flanged (0.85 × D)',
        free: 'Both free (0.614 × D)',
      },
      default: 'one',
      advanced: true,
      when: ported,
    }),
    displacement: sized('Displacement of drivers and bracing', 'box', [0, 500, 0], [0, 18, 0], {
      help: 'Total for everything inside the box except the ports.',
    }),
    board: sized('Board thickness', 'small', [6, 60, 18], [0.25, 2.5, 0.75]),
    width: f.optional(
      sized('Outside width', 'small', [80, 4000], [3, 160], {
        help: 'Leave blank to have it chosen.',
      }),
    ),
    height: f.optional(
      sized('Outside height', 'small', [80, 4000], [3, 160], {
        help: 'Leave blank to have it chosen.',
      }),
    ),
  },
  outputs: {
    net: sizedOut('Net volume', 'box'),
    gross: sizedOut('Gross internal volume', 'box'),
    fb: f.optional(f.number({ label: 'Port tuning', unit: 'Hz', decimals: 1 })),
    portLength: f.optional(sizedOut('Length of each port', 'small', 1)),
    portArea: f.optional(sizedOut('Total port area', 'duct', 1)),
    portVolume: f.optional(sizedOut('Volume taken by ports', 'box')),
    fc: f.optional(f.number({ label: 'Box resonance (fc)', unit: 'Hz', decimals: 1 })),
    f3: f.optional(f.number({ label: '−3 dB point (f3)', unit: 'Hz', decimals: 1 })),
    outsideWidth: sizedOut('Outside width', 'small', 1),
    outsideHeight: sizedOut('Outside height', 'small', 1),
    outsideDepth: sizedOut('Outside depth', 'small', 1),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note' }) }),
    cuts: f.table({
      label: 'Cut list',
      columns: {
        panel: f.text({ label: 'Panel' }),
        qty: f.integer({ label: 'Qty' }),
        a: sizedOut('Length', 'small', 1),
        b: sizedOut('Width', 'small', 1),
      },
    }),
  },
  compute: (i) => {
    const s = scale(i.units);
    const isPorted = i.box === 'ported';
    const notes: string[] = [];
    let net: number;
    let fb: number | null = null;
    let fc: number | null = null;
    let f3: number | null = null;

    if (i.sizing === 'driver') {
      check(i.fs !== null, 'Enter the driver’s Fs.', 'fs');
      check(i.qts !== null, 'Enter the driver’s Qts.', 'qts');
      check(i.vas !== null, 'Enter the driver’s Vas.', 'vas');
      const vas = s.si('box', i.vas) * i.drivers;
      if (isPorted) {
        net = 15 * vas * i.qts ** 2.87;
        fb = 0.42 * i.fs * i.qts ** -0.9;
        f3 = 0.26 * i.fs * i.qts ** -1.4;
        if (i.qts < 0.2 || i.qts > 0.5)
          notes.push('Qts is outside the 0.2 to 0.5 range this ported alignment is meant for.');
      } else {
        check(i.qtc > i.qts * 1.02, 'Target Qtc must be above the driver’s Qts.', 'qtc');
        const r = i.qtc / i.qts;
        net = vas / (r * r - 1);
        fc = i.fs * r;
        f3 = fc * f3Ratio(i.qtc);
      }
    } else {
      check(i.volume !== null, 'Enter the net volume.', 'volume');
      net = s.si('box', i.volume);
      if (isPorted) {
        check(i.tuning !== null, 'Enter the tuning frequency.', 'tuning');
        fb = i.tuning;
      }
    }

    const t = s.si('small', i.board);
    const slot = i.shape === 'slot';
    let len: number | null = null;
    let area = 0;
    let taken = 0;
    const sw = s.si('small', i.slotWidth);
    const sh = s.si('small', i.slotHeight);
    if (fb !== null) {
      const d0 = s.si('small', i.diameter);
      area = slot ? sw * sh : (Math.PI * d0 * d0) / 4;
      const d = slot ? Math.sqrt((4 * area) / Math.PI) : d0;
      len = (C20 ** 2 * i.ports * area) / ((2 * Math.PI * fb) ** 2 * net) - ENDS[i.ends] * d;
      check(
        len > 0,
        'This port is too narrow for that volume and tuning. Use a larger port.',
        slot ? 'slotWidth' : 'diameter',
      );
      check(
        len < 20,
        'This port would be over 20 m long. Use a smaller port or a higher tuning.',
        slot ? 'slotWidth' : 'diameter',
      );
      taken = i.ports * Math.max(0, len - t) * (slot ? (sw + t) * sh : area);
    }
    const gross = net + s.si('box', i.displacement) + taken;

    // Inside dimensions. A missing one keeps the 1.6 : 1.25 : 1 proportion.
    const inner = (v: number | null, name: string) => {
      if (v === null) return null;
      const x = s.si('small', v) - 2 * t;
      check(x > 0.01, 'This is too small for the board thickness.', name);
      return x;
    };
    let w = inner(i.width, 'width');
    let h = inner(i.height, 'height');
    if (w === null && h === null) {
      const u = Math.cbrt(gross / 2);
      w = 1.6 * u;
      h = 1.25 * u;
    } else if (w === null) w = Math.sqrt((gross / h!) * 1.6);
    else if (h === null) h = Math.sqrt((gross / w) * 1.25);
    const W = w!;
    const H = h!;
    const D = gross / (W * H);
    check(D > 0.02, 'The box would be too shallow. Reduce the width or height.', 'width');

    const len1 = (m: number) => s.out('small', m);
    const vol = (m: number) => s.out('box', m);
    const cut = (panel: string, qty: number, a: number, b: number) => ({
      panel,
      qty,
      a: len1(Math.max(a, b)),
      b: len1(Math.min(a, b)),
    });
    const cuts = [
      cut('Front and back', 2, W + 2 * t, H + 2 * t),
      cut('Top and bottom', 2, W + 2 * t, D),
      cut('Sides', 2, H, D),
    ];
    if (len !== null) {
      if (len - t > D)
        notes.push('The port is longer than the box is deep, so it needs a bend or a deeper box.');
      else if (len - t > D - (slot ? sw : s.si('small', i.diameter)))
        notes.push('The inner end of the port is close to the back panel. Allow more clearance.');
      if (slot && len > t && len - t <= D) cuts.push(cut('Slot divider', i.ports, len - t, sh));
      if (slot && (sh > H + 1e-9 || i.ports * (sw + t) > W))
        notes.push(
          `The slot is larger than the inside of the front panel (${formatNumber(len1(W), { decimals: 0 })} × ${formatNumber(len1(H), { decimals: 0 })} ${i.units === 'us' ? 'in' : 'mm'}).`,
        );
    }

    return {
      net: vol(net),
      gross: vol(gross),
      fb,
      portLength: len === null ? null : len1(len),
      portArea: len === null ? null : s.out('duct', area * i.ports),
      portVolume: len === null ? null : vol(taken),
      fc,
      f3,
      outsideWidth: len1(W + 2 * t),
      outsideHeight: len1(H + 2 * t),
      outsideDepth: len1(D + 2 * t),
      notes,
      cuts,
    };
  },
  examples: [
    {
      title: 'Sealed subwoofer from driver data',
      inputs: {
        fs: 35,
        qts: 0.4,
        vas: 60,
      },
      outputs: {
        fc: 61.8625,
        f3: 61.87184476,
        net: 28.24783948,
        gross: 28.24783948,
        outsideWidth: 422.7571901,
        outsideHeight: 338.1540548,
        outsideDepth: 277.7232438,
        cuts: [
          {
            a: 422.7571901,
            b: 338.1540548,
          },
          {
            a: 422.7571901,
            b: 241.7232438,
          },
          {
            a: 302.1540548,
            b: 241.7232438,
          },
        ],
      },
    },
    {
      title: 'Ported box from driver data',
      inputs: {
        box: 'ported',
        fs: 35,
        qts: 0.36,
        vas: 60,
        diameter: 80,
        displacement: 2,
        width: 400,
        height: 500,
      },
      outputs: {
        f3: 38.03801902,
        fb: 36.86761843,
        portLength: 171.2545409,
        portArea: 50.26548246,
        portVolume: 0.7703413435,
        net: 47.9546457,
        gross: 50.72498704,
        outsideWidth: 400.0,
        outsideHeight: 500.0,
        outsideDepth: 336.3326724,
        cuts: [
          {
            a: 500.0,
            b: 400.0,
          },
          {
            a: 400.0,
            b: 300.3326724,
          },
          {
            a: 464.0,
            b: 300.3326724,
          },
        ],
      },
    },
    {
      title: 'Twin round ports, both ends flanged',
      inputs: {
        box: 'ported',
        sizing: 'given',
        volume: 60,
        tuning: 32,
        diameter: 70,
        ports: 2,
        ends: 'both',
        width: 450,
      },
      outputs: {
        fb: 32,
        portLength: 313.8303121,
        portArea: 76.96902001,
        portVolume: 2.276976921,
        net: 60.0,
        gross: 62.27697692,
        outsideWidth: 450.0,
        outsideHeight: 469.6292778,
        outsideDepth: 382.9034223,
        cuts: [
          {
            a: 469.6292778,
            b: 450.0,
          },
          {
            a: 450.0,
            b: 346.9034223,
          },
          {
            a: 433.6292778,
            b: 346.9034223,
          },
        ],
      },
    },
    {
      title: 'Car subwoofer with a slot port',
      inputs: {
        units: 'us',
        box: 'ported',
        sizing: 'given',
        volume: 2.5,
        tuning: 36,
        shape: 'slot',
        slotWidth: 1.75,
        slotHeight: 13.5,
        displacement: 0.12,
        height: 15,
        width: 22,
      },
      outputs: {
        fb: 36,
        portLength: 15.47675928,
        portArea: 23.625,
        portVolume: 0.2876320173,
        net: 2.5,
        gross: 2.907632017,
        outsideWidth: 22.0,
        outsideHeight: 15.0,
        outsideDepth: 19.65497064,
        cuts: [
          {
            a: 22.0,
            b: 15.0,
          },
          {
            a: 22.0,
            b: 18.15497064,
          },
          {
            a: 18.15497064,
            b: 13.5,
          },
          {
            a: 14.72675928,
            b: 13.5,
          },
        ],
      },
    },
    {
      title: 'Two drivers in a sealed US box',
      inputs: {
        units: 'us',
        fs: 32,
        qts: 0.5,
        vas: 2.5,
        qtc: 0.8,
        drivers: 2,
        displacement: 0.2,
        height: 16,
      },
      outputs: {
        fc: 51.2,
        f3: 45.93459611,
        net: 3.205128205,
        gross: 3.405128205,
        outsideWidth: 26.98089002,
        outsideHeight: 16.0,
        outsideDepth: 17.42555626,
        cuts: [
          {
            a: 26.98089002,
            b: 16.0,
          },
          {
            a: 26.98089002,
            b: 15.92555626,
          },
          {
            a: 15.92555626,
            b: 14.5,
          },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { fs: 30, qts: 0.8, vas: 50 }, message: 'above' },
    { inputs: { sizing: 'given' }, message: 'net volume' },
    {
      inputs: { sizing: 'given', box: 'ported', volume: 500, tuning: 150, diameter: 20 },
      message: 'too narrow',
    },
  ],
});
