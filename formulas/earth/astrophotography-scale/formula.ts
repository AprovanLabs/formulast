import { defineFormula, degrees, f } from 'formulast';
import { ARCSEC } from '../_shared/astro';

export default defineFormula({
  title: 'Astrophotography scale',
  summary: 'Works out image scale, field of view, and sampling for a camera on a telescope.',
  about:
    'Image scale is how much sky each pixel covers. For deep-sky imaging, about two to three pixels across the blur of a star is a common target. Fewer pixels lose detail, and many more spread the light thin without adding much. Seeing of 2 to 3 arcseconds is typical at many sites. The field of view ignores lens distortion and vignetting. Binning combines pixels into larger ones.',
  tags: [
    'image scale',
    'pixel scale',
    'arcsec per pixel',
    'astrophotography',
    'telescope field of view',
    'oversampling',
    'undersampling',
    'plate scale',
    'sampling',
  ],
  equation:
    'scale (″/px) = 206.265·pixel (µm) ÷ focal length (mm)\nfield = 2·atan(sensor size ÷ (2·focal length))\nstar blur ≈ √(seeing² + (1.028·λ ÷ aperture)²) at λ = 550 nm',
  inputs: {
    focalLength: f.number({ label: 'Focal length', unit: 'mm', min: 5, max: 100000 }),
    aperture: f.number({ label: 'Aperture', unit: 'mm', min: 2, max: 50000 }),
    pixel: f.number({ label: 'Pixel size', unit: 'µm', min: 0.5, max: 100 }),
    width: f.integer({ label: 'Sensor width', unit: 'px', min: 16, max: 50000 }),
    height: f.integer({ label: 'Sensor height', unit: 'px', min: 16, max: 50000 }),
    seeing: f.number({
      label: 'Typical seeing',
      unit: '″',
      min: 0.3,
      max: 10,
      default: 2.5,
      help: 'Blur of a star caused by the atmosphere.',
    }),
    factor: f.number({
      label: 'Barlow or reducer factor',
      unit: '×',
      min: 0.3,
      max: 5,
      default: 1,
      advanced: true,
    }),
    binning: f.integer({ label: 'Binning', min: 1, max: 8, default: 1, advanced: true }),
    target: f.optional(
      f.number({
        label: 'Target size',
        unit: '′',
        min: 0.01,
        max: 10000,
        help: 'Optional angular size of what you want to frame. The Moon is about 31′.',
      }),
    ),
  },
  outputs: {
    scale: f.number({ label: 'Image scale', unit: '″/px', decimals: 2 }),
    field: f.text({ label: 'Field of view' }),
    sampling: f.text({ label: 'Sampling' }),
    perStar: f.number({ label: 'Pixels across a star', decimals: 1 }),
    ideal: f.text({ label: 'Well-sampled range', help: 'Two to three pixels across a star.' }),
    fovW: f.number({ label: 'Field width', unit: '′', decimals: 1 }),
    fovH: f.number({ label: 'Field height', unit: '′', decimals: 1 }),
    diagonal: f.number({ label: 'Field diagonal', unit: '°', decimals: 2 }),
    ratio: f.text({ label: 'Focal ratio' }),
    sensor: f.text({ label: 'Sensor size' }),
    airy: f.number({ label: 'Diffraction limit (FWHM)', unit: '″', decimals: 2 }),
    fill: f.optional(f.percent({ label: 'Target share of the short side', decimals: 0 })),
    targetPx: f.optional(f.number({ label: 'Target size in pixels', unit: 'px', decimals: 0 })),
  },
  compute: (i) => {
    const F = i.focalLength * i.factor;
    const px = i.pixel * i.binning;
    const scale = (ARCSEC * px) / 1000 / F;
    const w = (i.width * i.pixel) / 1000;
    const h = (i.height * i.pixel) / 1000;
    const fov = (s: number) => 2 * degrees(Math.atan(s / (2 * F)));
    const [fw, fh] = [fov(w), fov(h)];
    const airy = ((1.028 * 550e-6) / i.aperture) * ARCSEC;
    const blur = Math.hypot(i.seeing, airy);
    const n = blur / scale;
    const show = (d: number) => (d >= 2 ? `${d.toFixed(2)}°` : `${(d * 60).toFixed(1)}′`);
    return {
      scale,
      field: `${show(fw)} × ${show(fh)}`,
      sampling:
        n < 1.5
          ? 'Undersampled: stars may look blocky'
          : n < 2
            ? 'Slightly undersampled'
            : n <= 3.5
              ? 'Well sampled'
              : n <= 5
                ? 'Slightly oversampled'
                : 'Oversampled: consider binning or a reducer',
      perStar: n,
      ideal: `${(blur / 3).toFixed(2)}–${(blur / 2).toFixed(2)} ″/px`,
      fovW: fw * 60,
      fovH: fh * 60,
      diagonal: fov(Math.hypot(w, h)),
      ratio: `f/${(F / i.aperture).toFixed(1)}`,
      sensor: `${w.toFixed(1)} × ${h.toFixed(1)} mm`,
      airy,
      fill: i.target === null ? null : (100 * i.target) / (Math.min(fw, fh) * 60),
      targetPx: i.target === null ? null : (i.target * 60) / scale,
    };
  },
  examples: [
    {
      title: 'Small refractor with an APS-C camera',
      inputs: {
        focalLength: 480,
        aperture: 80,
        pixel: 3.76,
        width: 6248,
        height: 4176,
        target: 178,
      },
      outputs: { scale: 1.61574098, fovW: 168.218921, fovH: 112.445546, ratio: 'f/6.0' },
    },
    {
      title: 'Schmidt-Cassegrain, binned 2×2',
      inputs: {
        focalLength: 2032,
        aperture: 203,
        pixel: 3.76,
        width: 6248,
        height: 4176,
        factor: 0.7,
        binning: 2,
      },
      outputs: { scale: 1.09048885, fovW: 56.7768289 },
    },
    {
      title: 'Wide-field lens',
      inputs: { focalLength: 135, aperture: 67.5, pixel: 4.3, width: 6000, height: 4000 },
      outputs: { scale: 6.56991605, sampling: 'Undersampled: stars may look blocky' },
    },
  ],
});
