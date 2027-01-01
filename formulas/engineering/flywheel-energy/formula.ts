import { check, defineFormula, f } from 'formulast';
import { STRUCTURAL_CAUTION } from '../_shared/common';
import { maybe, need, num, only, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Flywheel energy',
  summary: 'Finds the energy a flywheel stores and the inertia needed to smooth a speed swing.',
  about:
    'A flywheel stores kinetic energy and gives part of it back as it slows. To smooth a punch press or engine, enter the energy exchanged in each cycle and the coefficient of fluctuation, (fastest − slowest) ÷ mean speed. Presses often allow 10 to 20%, machine tools 2 to 5%, and generators under 1%. The thin-rim model puts all mass at the outer radius, which flatters a real wheel; a spoked wheel with a heavy rim comes close. Rim stress is the hoop stress in a free thin ring and ignores spokes and hubs.',
  tags: [
    'flywheel',
    'moment of inertia',
    'rotational energy',
    'coefficient of fluctuation',
    'energy storage',
    'rim speed',
    'machine design',
    'how much energy in a flywheel',
  ],
  equation:
    'I = m r² (thin rim), ½ m r² (solid disc), ½ m (r² + ri²) (thick ring)\nE = ½ I ω²\nΔE = ½ I (ω max² − ω min²) = I Cs ω²\nCs = (ω max − ω min) ÷ ω\nrim stress σ = ρ v²',
  sources: [
    { title: 'Budynas and Nisbett, Shigley’s Mechanical Engineering Design, section 16-12' },
  ],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    goal: f.choice({
      label: 'Find',
      options: { stored: 'Energy in a known flywheel', size: 'Inertia to smooth a cycle' },
      default: 'stored',
    }),
    shape: f.choice({
      label: 'Shape',
      options: { disc: 'Solid disc', rim: 'Thin rim', ring: 'Thick ring' },
      default: 'disc',
    }),
    speed: num('Running speed', 'rpm', 0.1, 1e6, {
      follows: { goal: { size: { label: 'Mean speed' } } },
    }),
    diameter: num('Outside diameter', 'mm', 1, 1e5),
    inner: only({ shape: 'ring' }, 'Inside diameter', 'mm', 0, 1e5),
    mass: only({ goal: 'stored' }, 'Mass', 'kg', 0.001, 1e7),
    swing: only({ goal: 'size' }, 'Energy exchanged per cycle', 'kJ', 1e-6, 1e9),
    fluctuation: f.percent({
      label: 'Allowed speed fluctuation Cs',
      min: 0.01,
      max: 100,
      default: 10,
      when: { goal: 'size' },
      help: '(Fastest − slowest) ÷ mean speed.',
    }),
    low: opt('Slowest usable speed', 'rpm', 0, 1e6, {
      when: { goal: 'stored' },
      help: 'Optional. Adds the energy released in slowing to this speed.',
    }),
    density: num('Material density', 'kg/m³', 100, 25000, { default: 7850, advanced: true }),
  },
  outputs: {
    energy: maybe('Stored energy', 'kJ'),
    needed: maybe('Required inertia', 'kg·m²'),
    neededMass: maybe('Required mass', 'kg'),
    wh: maybe('Stored energy in watt-hours', 'Wh'),
    inertia: maybe('Moment of inertia', 'kg·m²'),
    usable: maybe('Usable energy', 'kJ'),
    fastest: maybe('Fastest speed', 'rpm', { decimals: 1 }),
    slowest: maybe('Slowest speed', 'rpm', { decimals: 1 }),
    rimSpeed: out('Rim speed', 'm/s', { decimals: 1 }),
    rimStress: out('Thin-ring rim stress', 'MPa', { decimals: 1 }),
  },
  compute: (i) => {
    const r = i.diameter / 2000;
    let k2 = i.shape === 'disc' ? (r * r) / 2 : r * r;
    if (i.shape === 'ring') {
      const ri = need(i.inner, 'inner', 'the inside diameter') / 2000;
      check(ri < r, 'The inside diameter must be smaller than the outside.', 'inner');
      k2 = (r * r + ri * ri) / 2;
    }
    const w = (n: number) => (n * Math.PI) / 30;
    const size = i.goal === 'size';
    const cs = i.fluctuation / 100;
    const top = size ? i.speed * (1 + cs / 2) : i.speed;
    const v = w(top) * r;
    const base = {
      energy: null,
      needed: null,
      neededMass: null,
      wh: null,
      inertia: null,
      usable: null,
      fastest: null,
      slowest: null,
      rimSpeed: v,
      rimStress: (i.density * v * v) / 1e6,
    };
    if (size) {
      const I = (need(i.swing, 'swing', 'the energy per cycle') * 1000) / (cs * w(i.speed) ** 2);
      return {
        ...base,
        needed: I,
        neededMass: I / k2,
        fastest: top,
        slowest: i.speed * (1 - cs / 2),
      };
    }
    const I = need(i.mass, 'mass', 'the mass') * k2;
    const e = 0.5 * I * w(i.speed) ** 2;
    check(
      i.low === null || i.low < i.speed,
      'The slowest speed must be below the running speed.',
      'low',
    );
    return {
      ...base,
      energy: e / 1000,
      wh: e / 3600,
      inertia: I,
      usable: i.low === null ? null : (0.5 * I * (w(i.speed) ** 2 - w(i.low) ** 2)) / 1000,
    };
  },
  examples: [
    {
      title: '50 kg steel disc at 3,000 rpm',
      inputs: { speed: 3000, diameter: 500, mass: 50, low: 1500 },
      outputs: { inertia: 1.5625, energy: 77.1062844, usable: 57.8297133, rimSpeed: 78.5398163 },
    },
    {
      title: 'Punch press flywheel',
      inputs: { goal: 'size', shape: 'rim', speed: 300, diameter: 1000, swing: 5, fluctuation: 10 },
      outputs: { needed: 50.6605918, neededMass: 202.642367, fastest: 315, slowest: 285 },
    },
    {
      title: 'Thick ring rotor',
      inputs: { shape: 'ring', speed: 6000, diameter: 400, inner: 300, mass: 20 },
      outputs: { inertia: 0.625, energy: 123.370055, rimStress: 123.962231 },
    },
  ],
});
