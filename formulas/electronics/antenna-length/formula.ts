import { defineFormula, f } from 'formulast';

const C = 299792458;
const feetInches = (m: number) => {
  const q = Math.round((m / 0.0254) * 4);
  const ft = Math.floor(q / 48);
  const inch = (q % 48) / 4;
  return ft ? `${ft} ft ${inch} in` : `${inch} in`;
};

export default defineFormula({
  title: 'Antenna length',
  summary: 'Gives the length of a half-wave dipole or quarter-wave vertical for a radio frequency.',
  about:
    'A resonant wire antenna is a little shorter than its free-space share of a wavelength. The usual 95% factor matches the ham radio rule of 468 ÷ MHz feet for a dipole. Height, nearby objects, insulation, and element thickness all move the tuning point, so cut a few percent long and trim while watching the SWR.',
  tags: [
    'antenna',
    'dipole',
    'quarter wave',
    'half wave',
    'ham radio',
    'wavelength',
    'ground plane',
    'rf',
    'how long should my antenna be',
  ],
  equation: 'λ = c ÷ f\ndipole = k × λ/2\nquarter wave = k × λ/4',
  sources: [{ title: 'ARRL Antenna Book (the 468/f rule for half-wave dipoles)' }],
  inputs: {
    frequency: f.number({ label: 'Frequency', unit: 'MHz', min: 0.1, max: 100000 }),
    kind: f.choice({
      label: 'Antenna type',
      default: 'dipole',
      options: { dipole: 'Half-wave dipole', quarter: 'Quarter-wave vertical' },
    }),
    factor: f.percent({
      label: 'Shortening factor',
      min: 50,
      max: 100,
      default: 95,
      advanced: true,
      help: 'Share of the free-space length. 95% suits thin wire.',
    }),
  },
  outputs: {
    length: f.number({ label: 'Total length', unit: 'm', decimals: 3 }),
    imperial: f.text({ label: 'Total length in feet and inches' }),
    element: f.number({
      label: 'Length of each leg',
      follows: { kind: { quarter: { label: 'Length of vertical and each radial' } } },
      unit: 'm',
      decimals: 3,
    }),
    elementImperial: f.text({
      label: 'Each leg in feet and inches',
      follows: { kind: { quarter: { label: 'Vertical and radials in feet and inches' } } },
    }),
    wavelength: f.number({ label: 'Free-space wavelength', unit: 'm', decimals: 3 }),
  },
  compute: ({ frequency, kind, factor }) => {
    const wavelength = C / (frequency * 1e6);
    const element = (wavelength / 4) * (factor / 100);
    const length = kind === 'dipole' ? 2 * element : element;
    return {
      length,
      imperial: feetInches(length),
      element,
      elementImperial: feetInches(element),
      wavelength,
    };
  },
  examples: [
    {
      title: '20 m band dipole',
      inputs: { frequency: 14.2 },
      outputs: { length: 10.0455211, wavelength: 21.11 },
      tolerance: 0.02,
    },
    {
      title: '2 m quarter wave',
      inputs: { frequency: 146, kind: 'quarter' },
      outputs: { length: 0.487676087, imperial: '1 ft 7.25 in' },
    },
    {
      title: 'Free-space half wave at 300 MHz',
      inputs: { frequency: 299.792458, factor: 100 },
      outputs: { length: 0.5, element: 0.25, elementImperial: '9.75 in' },
    },
  ],
});
