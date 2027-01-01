import { defineFormula, f } from 'formulast';
import { G } from '../_shared/common';
import { FT, maybe, need, num, only, opt, out, units, us } from '../_shared/fields';

const LBF = 4.4482216152605;

export default defineFormula({
  title: 'Wind load',
  summary: 'Estimates wind pressure and the force on a sign, panel, fence, or wall.',
  about:
    'Wind pressure grows with the square of speed, so doubling the speed quadruples the force. The force coefficient depends on shape: roughly 1.2 for a broad wall and 1.2 to 2.0 for a free-standing sign or panel facing the wind. Use the gust speed at the height of the surface. Building codes such as ASCE 7 and EN 1991-1-4 add factors for exposure, height, gusting, and importance that this simple estimate leaves out; fold any such factors into the coefficient.',
  tags: [
    'wind load',
    'wind pressure',
    'wind force',
    'drag force',
    'sign wind load',
    'dynamic pressure',
    'structural',
    'how much force does wind exert',
  ],
  equation:
    'q = ½ ρ v²\np = q × Cf\nF = p × A\nM = F × h\nAt sea level q (psf) ≈ 0.00256 V² (mph), q (Pa) ≈ 0.613 V² (m/s)',
  sources: [
    { title: 'ASCE/SEI 7, Minimum Design Loads, velocity pressure equation' },
    { title: 'EN 1991-1-4, Eurocode 1: wind actions' },
  ],
  caution:
    'A simple estimate. Structures, signs, and mounts exposed to wind must follow the local building code and be checked by a qualified engineer.',
  inputs: {
    units,
    speed: num('Wind speed', 'm/s', 0.1, 150, { follows: us('mph', { max: 300 }) }),
    given: f.choice({
      label: 'Surface given as',
      options: { size: 'Width and height', area: 'Area' },
      default: 'size',
    }),
    width: only({ given: 'size' }, 'Width', 'm', 0.01, 1e4, { follows: us('ft') }),
    height: only({ given: 'size' }, 'Height', 'm', 0.01, 1e4, { follows: us('ft') }),
    area: only({ given: 'area' }, 'Area facing the wind', 'm²', 1e-4, 1e7, { follows: us('ft²') }),
    coefficient: num('Force coefficient Cf', '', 0.05, 5, { default: 1.2, step: 0.05 }),
    arm: opt('Height of center above base', 'm', 0, 1e4, {
      follows: us('ft'),
      help: 'Optional. Adds the overturning moment at the base.',
    }),
    density: num('Air density', 'kg/m³', 0.1, 2, { default: 1.225, step: 0.005, advanced: true }),
  },
  outputs: {
    force: out('Wind force', 'N', { decimals: 0, follows: us('lbf') }),
    pressure: out('Design pressure', 'Pa', { decimals: 1, follows: us('psf', { decimals: 2 }) }),
    dynamic: out('Velocity pressure q', 'Pa', { decimals: 1, follows: us('psf', { decimals: 2 }) }),
    weight: maybe('Equivalent weight', 'kgf', { decimals: 1 }),
    moment: maybe('Overturning moment', 'N·m', { decimals: 0, follows: us('lbf·ft') }),
    face: out('Area', 'm²', { decimals: 2, follows: us('ft²') }),
  },
  compute: (i) => {
    const imp = i.units === 'us';
    const k = imp ? FT : 1;
    const v = imp ? i.speed * 0.44704 : i.speed;
    const face =
      i.given === 'size'
        ? need(i.width, 'width', 'the width') * need(i.height, 'height', 'the height')
        : need(i.area, 'area', 'the area');
    const q = 0.5 * i.density * v * v;
    const p = q * i.coefficient;
    const F = p * face * k * k;
    const pk = imp ? (FT * FT) / LBF : 1;
    const fk = imp ? 1 / LBF : 1;
    return {
      force: F * fk,
      pressure: p * pk,
      dynamic: q * pk,
      weight: imp ? null : F / G,
      moment: i.arm === null ? null : F * fk * i.arm,
      face,
    };
  },
  examples: [
    {
      title: 'Roadside sign in a 30 m/s gust',
      inputs: { speed: 30, width: 3, height: 2, arm: 4 },
      outputs: { dynamic: 551.25, force: 3969, moment: 15876 },
    },
    {
      title: '100 mph on a 4 × 8 ft panel',
      inputs: { units: 'us', speed: 100, width: 8, height: 4 },
      // ASCE 7: 0.00256 × 100² = 25.6 psf
      outputs: { dynamic: 25.6, force: 983 },
      tolerance: 2,
    },
    {
      title: 'Solar array by area',
      inputs: { speed: 40, given: 'area', area: 20, coefficient: 1.5 },
      outputs: { pressure: 1470, force: 29400 },
    },
  ],
});
