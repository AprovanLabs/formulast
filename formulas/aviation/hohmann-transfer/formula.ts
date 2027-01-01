import { check, defineFormula, f } from 'formulast';
import { need } from '../_shared/flight';

// Gravitational parameter in km³/s² and mean radius in km.
const BODIES = {
  earth: { name: 'Earth', mu: 398600.435507, r: 6378.1366 },
  moon: { name: 'Moon', mu: 4902.800118, r: 1737.4 },
  mars: { name: 'Mars', mu: 42828.375816, r: 3396.19 },
  venus: { name: 'Venus', mu: 324858.592, r: 6051.8 },
  sun: { name: 'Sun', mu: 132712440041.28, r: 695700 },
};
type Body = keyof typeof BODIES | 'custom';
const options = Object.fromEntries([
  ...Object.entries(BODIES).map(([k, b]) => [k, b.name]),
  ['custom', 'Custom body'],
]) as Record<Body, string>;

const span = (s: number) => {
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  if (m < 2880) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
  return `${(s / 86400).toFixed(1)} days`;
};

export default defineFormula({
  title: 'Hohmann transfer',
  summary: 'Finds the two burns and the coasting time for moving between circular orbits.',
  about:
    'A Hohmann transfer links two circular orbits in the same plane with half an ellipse. One burn enters the ellipse and a second rounds out the new orbit. Negative burns slow the spacecraft for a move inward. Burns are treated as instant, and drag, plane changes, and the pull of other bodies are ignored. For transfers between planets, choose the Sun and give distances from its center.',
  tags: [
    'orbital transfer',
    'delta v',
    'orbit raising',
    'geostationary transfer',
    'vis-viva',
    'spaceflight',
    'how long to transfer orbits',
  ],
  equation:
    'a = (r₁ + r₂) ÷ 2\nΔv₁ = √(μ/r₁) × (√(2r₂ ÷ (r₁ + r₂)) − 1)\nΔv₂ = √(μ/r₂) × (1 − √(2r₁ ÷ (r₁ + r₂)))\ntime = π √(a³ ÷ μ)',
  sources: [
    {
      title: 'JPL Solar System Dynamics, astrodynamic parameters',
      url: 'https://ssd.jpl.nasa.gov/astro_par.html',
    },
    {
      title: 'NASA, Basics of Space Flight, chapter 4',
      url: 'https://science.nasa.gov/learn/basics-of-space-flight/chapter4-1/',
    },
  ],
  inputs: {
    body: f.choice<Body>({ label: 'Central body', options, default: 'earth' }),
    mu: f.optional(
      f.number({
        label: 'Gravitational parameter μ',
        unit: 'km³/s²',
        min: 1e-6,
        max: 1e15,
        when: { body: 'custom' },
      }),
    ),
    radius: f.number({
      label: 'Body radius',
      unit: 'km',
      min: 0,
      max: 1e10,
      default: 0,
      when: { body: 'custom' },
    }),
    measure: f.choice({
      label: 'Orbits measured from',
      default: 'surface',
      options: { surface: 'The surface (altitude)', center: 'The center (radius)' },
    }),
    start: f.number({ label: 'Starting orbit', unit: 'km', min: 0, max: 1e11 }),
    end: f.number({ label: 'Target orbit', unit: 'km', min: 0, max: 1e11 }),
  },
  outputs: {
    total: f.number({ label: 'Total delta-v', unit: 'km/s', decimals: 3 }),
    first: f.number({ label: 'First burn', unit: 'km/s', decimals: 3 }),
    second: f.number({ label: 'Second burn', unit: 'km/s', decimals: 3 }),
    time: f.text({ label: 'Transfer time' }),
    hours: f.number({ label: 'Transfer time in hours', unit: 'h', decimals: 2 }),
    startSpeed: f.number({ label: 'Speed in starting orbit', unit: 'km/s', decimals: 3 }),
    endSpeed: f.number({ label: 'Speed in target orbit', unit: 'km/s', decimals: 3 }),
    phase: f.number({
      label: 'Lead angle of a target at departure',
      unit: '°',
      decimals: 1,
      help: 'How far ahead of you an object in the target orbit should be when you leave. Negative means behind.',
    }),
  },
  compute: (i) => {
    const b =
      i.body === 'custom'
        ? { mu: need(i.mu, 'mu', 'the gravitational parameter'), r: i.radius }
        : BODIES[i.body];
    const off = i.measure === 'surface' ? b.r : 0;
    const [r1, r2] = [i.start + off, i.end + off];
    check(r1 > 0 && r1 >= b.r, 'The starting orbit must be outside the body.', 'start');
    check(r2 > 0 && r2 >= b.r, 'The target orbit must be outside the body.', 'end');
    check(r1 !== r2, 'Choose two different orbits.', 'end');
    const a = (r1 + r2) / 2;
    const v1 = Math.sqrt(b.mu / r1);
    const v2 = Math.sqrt(b.mu / r2);
    const first = v1 * (Math.sqrt(r2 / a) - 1);
    const second = v2 * (1 - Math.sqrt(r1 / a));
    const t = Math.PI * Math.sqrt(a ** 3 / b.mu);
    const lead = 180 - 180 * (a / r2) ** 1.5;
    return {
      total: Math.abs(first) + Math.abs(second),
      first,
      second,
      time: span(t),
      hours: t / 3600,
      startSpeed: v1,
      endSpeed: v2,
      phase: ((((lead + 180) % 360) + 360) % 360) - 180,
    };
  },
  examples: [
    {
      title: 'Low Earth orbit to geostationary',
      inputs: { start: 300, end: 35786 },
      outputs: { first: 2.425732272, second: 1.466824392, hours: 5.275058659, endSpeed: 3.0747 },
      tolerance: 0.0005,
    },
    {
      title: 'Earth to Mars around the Sun',
      inputs: { body: 'sun', measure: 'center', start: 149.6e6, end: 227.9e6 },
      outputs: { first: 2.943462579, second: 2.647916871, hours: 6211.864807, phase: 44.32917754 },
    },
    {
      title: 'Lowering a lunar orbit',
      inputs: { body: 'moon', start: 1000, end: 100 },
      outputs: { first: -0.1388439613, second: -0.1534701841, total: 0.2923141453 },
    },
    {
      title: 'Custom body',
      inputs: { body: 'custom', mu: 1000, measure: 'center', start: 10, end: 30 },
      outputs: { first: 2.247448714, second: 1.691019787 },
    },
  ],
  refusals: [{ inputs: { measure: 'center', start: 5000, end: 9000 }, message: 'outside' }],
});
