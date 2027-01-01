import { check, defineFormula, degrees, f } from 'formulast';
import { asked, need, textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Diffraction and interference',
  summary:
    'Locates the bright and dark fringes made by a double slit, a single slit, or a diffraction grating.',
  about:
    'Light passing through narrow openings spreads and overlaps into a pattern of fringes. For a double slit or grating, the order counts bright fringes out from the center. For a single slit, it counts dark fringes. Positions on the screen use the exact angle, which matters for gratings, where fringes spread widely. The light is assumed to arrive straight on with one wavelength, and the screen to be flat and far away compared with the openings.',
  tags: [
    'double slit',
    'single slit',
    'diffraction grating',
    'youngs experiment',
    'interference',
    'fringe spacing',
    'diffraction',
    'optics',
  ],
  equation:
    'double slit, grating (bright): d·sin θ = m·λ\nsingle slit (dark): a·sin θ = m·λ\nposition on screen y = L·tan θ\nsmall angles: Δy ≈ λ·L ÷ d',
  sources: [
    textbook(3, '3-2-mathematics-of-interference', 'Mathematics of Interference'),
    textbook(3, '4-1-single-slit-diffraction', 'Single-Slit Diffraction'),
    textbook(3, '4-4-diffraction-gratings', 'Diffraction Gratings'),
  ],
  inputs: {
    kind: f.choice({
      label: 'Setup',
      default: 'double',
      options: { double: 'Double slit', single: 'Single slit', grating: 'Diffraction grating' },
    }),
    wavelength: f.number({
      label: 'Wavelength',
      unit: 'nm',
      min: 1,
      max: 1e6,
      help: 'Visible light runs from about 400 to 700 nm.',
    }),
    spacing: asked('Distance between slit centers', 'mm', 1e-5, 100, { kind: 'double' }),
    width: asked('Slit width', 'mm', 1e-5, 100, { kind: 'single' }),
    lines: asked('Lines per millimeter', 'lines/mm', 0.1, 1e5, { kind: 'grating' }),
    screen: f.number({ label: 'Distance to screen', unit: 'm', min: 1e-3, max: 1e5, default: 1 }),
    order: f.integer({
      label: 'Order of the fringe (m)',
      min: 1,
      max: 1000,
      default: 1,
      help: '1 is the first fringe out from the center.',
    }),
  },
  outputs: {
    position: f.number({
      label: 'Distance from center to bright fringe',
      unit: 'mm',
      follows: { kind: { single: { label: 'Distance from center to dark fringe' } } },
    }),
    angle: f.number({ label: 'Angle from the center line', unit: '°' }),
    gap: f.optional(
      f.number({
        label: 'Spacing between neighboring fringes',
        unit: 'mm',
        help: 'Small-angle value λ·L ÷ d.',
      }),
    ),
    central: f.optional(f.number({ label: 'Width of the central bright band', unit: 'mm' })),
    highest: f.integer({ label: 'Highest possible order' }),
    pitch: f.optional(f.number({ label: 'Line spacing', unit: 'µm' })),
    fringes: f.table({
      label: 'Fringes',
      columns: {
        m: f.integer({ label: 'Order' }),
        angle: f.number({ label: 'Angle', unit: '°', decimals: 3 }),
        y: f.number({ label: 'Position', unit: 'mm', decimals: 2 }),
      },
    }),
  },
  compute: (i) => {
    const lam = i.wavelength * 1e-9;
    const d =
      i.kind === 'double'
        ? need(i.spacing, 'spacing', 'the slit spacing') / 1000
        : i.kind === 'single'
          ? need(i.width, 'width', 'the slit width') / 1000
          : 1 / (need(i.lines, 'lines', 'the number of lines per millimeter') * 1000);
    const ratio = d / lam;
    const highest = Math.max(0, Math.ceil(ratio * (1 - 1e-12)) - 1);
    check(highest >= 1, 'No fringes form, because the spacing is no larger than the wavelength.');
    check(i.order <= highest, `The highest order for this setup is ${highest}.`, 'order');
    const at = (m: number) => {
      const th = Math.asin((m * lam) / d);
      return { m, angle: degrees(th), y: i.screen * Math.tan(th) * 1000 };
    };
    const here = at(i.order);
    const single = i.kind === 'single';
    const first = Math.max(1, Math.min(i.order - 2, highest - 9));
    return {
      position: here.y,
      angle: here.angle,
      gap: lam / d < 0.1 ? ((lam * i.screen) / d) * 1000 : null,
      central: single ? 2 * at(1).y : null,
      highest,
      pitch: i.kind === 'grating' ? d * 1e6 : null,
      fringes: Array.from({ length: Math.min(10, highest) }, (_, k) => at(first + k)),
    };
  },
  examples: [
    {
      title: 'Red laser through two slits',
      inputs: { wavelength: 650, spacing: 0.25, screen: 2 },
      outputs: { position: 5.20001758, gap: 5.2 },
    },
    {
      title: 'Third bright fringe',
      inputs: { wavelength: 532, spacing: 0.1, screen: 1.5, order: 3 },
      outputs: { position: 23.9430496 },
    },
    {
      title: 'Single narrow slit',
      inputs: { kind: 'single', wavelength: 633, width: 0.1, screen: 1.5 },
      outputs: { central: 18.9903805 },
    },
    {
      title: 'Grating with 600 lines/mm',
      inputs: { kind: 'grating', wavelength: 589, lines: 600, screen: 0.5 },
      outputs: { angle: 20.6954159, position: 188.888542, highest: 2, gap: null },
    },
  ],
  refusals: [
    {
      inputs: { kind: 'grating', wavelength: 589, lines: 600, order: 3 },
      message: 'highest order',
    },
  ],
});
