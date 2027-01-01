import { check, defineFormula, f, steps } from 'formulast';

const dist = { unit: 'km', follows: { units: { us: { unit: 'mi' } } } };
const ht = { unit: 'm', follows: { units: { us: { unit: 'ft' } } } };
const out = (label: string, help?: string) => f.number({ label, ...ht, decimals: 1, help });

export default defineFormula({
  title: 'Fresnel zone',
  summary:
    'Finds the clearance a radio path needs around its line of sight, including the bulge of the Earth.',
  about:
    'Radio waves travel through an ellipsoid around the direct path. Keeping 60 percent of the first Fresnel zone clear avoids most diffraction loss, and ITU-R P.530 asks for the full zone under median conditions on longer microwave links. The k factor scales the Earth’s radius for atmospheric bending: 4/3 is standard and values below 1 cover unfavorable conditions. The antenna height assumes both ends sit at the same height over level ground.',
  tags: [
    'fresnel clearance',
    'earth bulge',
    'earth curvature',
    'line of sight',
    'k factor',
    'path clearance',
    'how tall should my antenna be',
  ],
  equation:
    'F₁ (m) = 17.3 √(d₁ d₂ ÷ (f d)), f in GHz, d in km\nFₙ = F₁ × √n\nearth bulge (m) = d₁ d₂ ÷ (12.74 k)\nantenna height = obstacle + clearance + bulge',
  sources: [
    {
      title: 'ITU-R P.530, Propagation data for terrestrial line-of-sight systems',
      url: 'https://www.itu.int/rec/R-REC-P.530/en',
    },
    {
      title:
        'ITU-R Handbook, Radiowave propagation information for designing terrestrial point-to-point links',
      url: 'https://www.itu.int/dms_pub/itu-r/opb/hdb/R-HDB-54-2009-OAS-PDF-E.pdf',
    },
  ],
  chart: {
    type: 'line',
    table: 'profile',
    x: 'along',
    y: ['zone', 'earth'],
    title: 'Along the path',
  },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Kilometers and meters', us: 'Miles and feet' },
    }),
    freq: f.number({ label: 'Frequency', unit: 'GHz', min: 0.03, max: 300 }),
    path: f.number({ label: 'Path length', ...dist, min: 0.01, max: 300 }),
    at: f.optional(
      f.number({
        label: 'Distance to the obstacle',
        ...dist,
        min: 0.001,
        max: 300,
        help: 'From the first antenna. Leave empty for the midpoint.',
      }),
    ),
    obstacle: f.number({ label: 'Obstacle height', ...ht, min: 0, max: 20000, default: 0 }),
    clear: f.percent({
      label: 'Clearance wanted',
      min: 0,
      max: 200,
      default: 60,
      help: 'Share of the first zone radius.',
    }),
    k: f.number({ label: 'k factor', min: 0.3, max: 10, default: 1.3333, advanced: true }),
  },
  outputs: {
    radius: out('First Fresnel zone radius'),
    clearance: out('Clearance needed'),
    bulge: out('Earth bulge'),
    height: out('Antenna height needed'),
    second: out('Second zone radius'),
    mid: out('Radius at midpath'),
    profile: f.table({
      label: 'Profile',
      columns: {
        along: f.number({ label: 'Distance', ...dist, decimals: 2 }),
        zone: f.number({ label: 'Zone radius', ...ht, decimals: 1 }),
        earth: f.number({ label: 'Earth bulge', ...ht, decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    const D = i.units === 'us' ? 1.609344 : 1;
    const H = i.units === 'us' ? 1 / 0.3048 : 1;
    const k = i.k === 1.3333 ? 4 / 3 : i.k;
    const at = i.at ?? i.path / 2;
    check(at < i.path, 'The obstacle must lie between the two antennas.', 'at');
    const d = i.path * D;
    const zone = (x: number) => 17.3 * Math.sqrt((x * (d - x)) / (i.freq * d)) * H;
    const earth = (x: number) => ((x * (d - x)) / (12.74 * k)) * H;
    const radius = zone(at * D);
    const bulge = earth(at * D);
    const clearance = (radius * i.clear) / 100;
    return {
      radius,
      clearance,
      bulge,
      height: i.obstacle + clearance + bulge,
      second: radius * Math.SQRT2,
      mid: zone(d / 2),
      profile: steps(0, i.path, 21).map((along) => ({
        along,
        zone: zone(along * D),
        earth: earth(along * D),
      })),
    };
  },
  examples: [
    {
      title: '5.8 GHz link over trees',
      inputs: { freq: 5.8, path: 8, obstacle: 15 },
      outputs: { radius: 10.1589098, bulge: 0.9419152276, height: 22.03726111 },
    },
    {
      title: 'ITU example at k = 4/3',
      inputs: { freq: 15, path: 30, at: 10, obstacle: 30, clear: 100 },
      outputs: { radius: 11.5, bulge: 11.8, height: 53.3 },
      tolerance: 0.06,
    },
    {
      title: 'ITU example at k = 0.69',
      inputs: { freq: 15, path: 30, at: 10, obstacle: 30, k: 0.69 },
      outputs: { clearance: 6.9, bulge: 22.8, height: 59.7 },
      tolerance: 0.06,
    },
    {
      title: '900 MHz link in miles',
      inputs: { units: 'us', freq: 0.915, path: 3 },
      outputs: { radius: 65.18920245 },
    },
  ],
});
