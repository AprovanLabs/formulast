import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Telescope magnification',
  summary:
    'Works out magnification, field of view, exit pupil, and resolving power for a telescope and eyepiece.',
  about:
    'Magnification is the telescope’s focal length divided by the eyepiece’s. Aperture sets the real limits: useful magnification tops out near twice the aperture in millimeters, and often lower when the air is unsteady. An exit pupil wider than about 7 mm wastes light. The true field is an estimate that ignores eyepiece distortion. The faintest star assumes dark skies and an experienced eye.',
  tags: [
    'telescope',
    'magnification',
    'eyepiece',
    'focal ratio',
    'exit pupil',
    'dawes limit',
    'astronomy',
    'field of view',
    'what magnification',
  ],
  equation:
    'magnification = F telescope × Barlow ÷ F eyepiece\nexit pupil = aperture ÷ magnification\ntrue field ≈ apparent field ÷ magnification\nDawes limit = 116 ÷ aperture (mm) arcsec\nlimiting magnitude ≈ 2 + 5·log₁₀(aperture in mm)',
  inputs: {
    aperture: f.number({ label: 'Aperture', unit: 'mm', min: 10, max: 50000 }),
    focalLength: f.number({ label: 'Telescope focal length', unit: 'mm', min: 50, max: 1e6 }),
    eyepiece: f.number({ label: 'Eyepiece focal length', unit: 'mm', min: 1, max: 200 }),
    apparentField: f.number({
      label: 'Eyepiece apparent field',
      unit: '°',
      min: 20,
      max: 120,
      default: 52,
    }),
    barlow: f.number({
      label: 'Barlow or reducer factor',
      unit: '×',
      min: 0.3,
      max: 5,
      step: 0.1,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    magnification: f.number({ label: 'Magnification', unit: '×', decimals: 0 }),
    verdict: f.text({ label: 'Assessment' }),
    trueField: f.number({ label: 'True field of view', unit: '°', decimals: 2 }),
    exitPupil: f.number({ label: 'Exit pupil', unit: 'mm', decimals: 1 }),
    focalRatio: f.text({ label: 'Focal ratio' }),
    maxUseful: f.number({ label: 'Highest useful magnification', unit: '×', decimals: 0 }),
    minUseful: f.number({ label: 'Lowest useful magnification', unit: '×', decimals: 0 }),
    dawes: f.number({ label: 'Resolving limit (Dawes)', unit: '″', decimals: 2 }),
    grasp: f.number({ label: 'Light gathered vs. the eye', unit: '×', decimals: 0 }),
    faintest: f.number({ label: 'Faintest visible star (magnitude)', decimals: 1 }),
  },
  compute: ({ aperture, focalLength, eyepiece, apparentField, barlow }) => {
    const F = focalLength * barlow;
    const m = F / eyepiece;
    const pupil = aperture / m;
    return {
      magnification: m,
      verdict:
        m > 2 * aperture
          ? 'Too high: the image will look soft'
          : pupil > 7
            ? 'Too low: some light misses your eye'
            : m > aperture
              ? 'High power for the Moon and planets'
              : pupil > 4
                ? 'Low power for wide, bright views'
                : 'Medium power for general viewing',
      trueField: apparentField / m,
      exitPupil: pupil,
      focalRatio: `f/${Number((F / aperture).toFixed(1))}`,
      maxUseful: 2 * aperture,
      minUseful: aperture / 7,
      dawes: 116 / aperture,
      grasp: (aperture / 7) ** 2,
      faintest: 2 + 5 * Math.log10(aperture),
    };
  },
  examples: [
    {
      title: '8-inch Dobsonian with 10 mm eyepiece',
      inputs: { aperture: 200, focalLength: 1200, eyepiece: 10, apparentField: 60 },
      outputs: {
        magnification: 120,
        trueField: 0.5,
        exitPupil: 1.666667,
        focalRatio: 'f/6',
        dawes: 0.58,
        maxUseful: 400,
      },
    },
    {
      title: 'Small refractor with a 2× Barlow',
      inputs: { aperture: 80, focalLength: 600, eyepiece: 6, barlow: 2, apparentField: 52 },
      outputs: {
        magnification: 200,
        focalRatio: 'f/15',
        verdict: 'Too high: the image will look soft',
      },
    },
    {
      title: '100 mm scope, wide view',
      inputs: { aperture: 100, focalLength: 500, eyepiece: 25, apparentField: 50 },
      outputs: { magnification: 20, trueField: 2.5, exitPupil: 5, faintest: 12 },
    },
  ],
});
