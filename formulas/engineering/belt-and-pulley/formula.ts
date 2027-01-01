import { check, defineFormula, degrees, f } from 'formulast';

export default defineFormula({
  title: 'Belt and pulley drive',
  summary: 'Finds belt length, speed ratio, and wrap angle for a two-pulley drive.',
  about:
    'Gives the exact geometric length of a belt around two pulleys. Measure diameters at the pitch line, where the belt’s cords run, which sits slightly inside the rim of a V-belt pulley. Choose the nearest stock belt and take up the difference with adjustment or a tensioner. A small wrap angle on the little pulley makes flat and V-belts slip more easily.',
  tags: [
    'belt length',
    'pulley',
    'v-belt',
    'belt drive',
    'timing belt',
    'pulley ratio',
    'rpm',
    'drivetrain',
    'how long a belt do i need',
  ],
  equation:
    'open: L = 2C·cos β + π(D₁ + D₂)/2 + β(D₂ − D₁), sin β = (D₂ − D₁)/2C\ncrossed: L = 2C·cos β + (π/2 + β)(D₁ + D₂), sin β = (D₁ + D₂)/2C\noutput rpm = input rpm × D₁ ÷ D₂',
  sources: [{ title: 'Budynas and Nisbett, Shigley’s Mechanical Engineering Design, chapter 17' }],
  inputs: {
    driver: f.number({ label: 'Driving pulley diameter', unit: 'mm', min: 1, max: 1e4 }),
    driven: f.number({ label: 'Driven pulley diameter', unit: 'mm', min: 1, max: 1e4 }),
    centers: f.number({ label: 'Center distance', unit: 'mm', min: 1, max: 1e5 }),
    speed: f.number({ label: 'Driving speed', unit: 'rpm', min: 0, max: 1e5, default: 1450 }),
    layout: f.choice({
      label: 'Belt layout',
      default: 'open',
      options: { open: 'Open', crossed: 'Crossed' },
    }),
  },
  outputs: {
    length: f.number({ label: 'Belt length', unit: 'mm', decimals: 1 }),
    inches: f.number({ label: 'Belt length in inches', unit: 'in', decimals: 2 }),
    ratio: f.number({ label: 'Ratio (driven ÷ driving)', decimals: 3 }),
    outputSpeed: f.number({ label: 'Driven speed', unit: 'rpm', decimals: 1 }),
    beltSpeed: f.number({ label: 'Belt speed', unit: 'm/s', decimals: 2 }),
    wrapDriver: f.number({ label: 'Wrap on driving pulley', unit: '°', decimals: 1 }),
    wrapDriven: f.number({ label: 'Wrap on driven pulley', unit: '°', decimals: 1 }),
  },
  compute: ({ driver: d1, driven: d2, centers: c, speed, layout }) => {
    check(
      c > (d1 + d2) / 2,
      'The center distance must exceed the sum of the two radii.',
      'centers',
    );
    let length: number;
    let w1: number;
    let w2: number;
    if (layout === 'open') {
      const b = Math.asin((d2 - d1) / (2 * c));
      w1 = Math.PI - 2 * b;
      w2 = Math.PI + 2 * b;
      length = 2 * c * Math.cos(b) + (w1 * d1) / 2 + (w2 * d2) / 2;
    } else {
      const b = Math.asin((d1 + d2) / (2 * c));
      w1 = w2 = Math.PI + 2 * b;
      length = 2 * c * Math.cos(b) + (w1 * (d1 + d2)) / 2;
    }
    return {
      length,
      inches: length / 25.4,
      ratio: d2 / d1,
      outputSpeed: (speed * d1) / d2,
      beltSpeed: (Math.PI * d1 * speed) / 60000,
      wrapDriver: degrees(w1),
      wrapDriven: degrees(w2),
    };
  },
  examples: [
    {
      title: 'Motor driving a fan 2:1',
      inputs: { driver: 100, driven: 200, centers: 500, speed: 1450 },
      outputs: {
        length: 1476.24308,
        outputSpeed: 725,
        wrapDriver: 168.521659,
        beltSpeed: 7.59218225,
      },
    },
    {
      title: 'Equal pulleys',
      inputs: { driver: 100, driven: 100, centers: 300 },
      outputs: { length: 914.159265, wrapDriver: 180 },
    },
    {
      title: 'Crossed belt',
      inputs: { driver: 100, driven: 200, centers: 300, layout: 'crossed' },
      outputs: { length: 1147.93377, wrapDriven: 240 },
    },
  ],
  refusals: [{ inputs: { driver: 100, driven: 100, centers: 80 }, message: 'center distance' }],
});
