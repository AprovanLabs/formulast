import { check, defineFormula, f, radians } from 'formulast';
import { G, STRUCTURAL_CAUTION } from '../_shared/common';
import { maybe, num, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Lateral earth pressure',
  summary: 'Estimates the Rankine or at-rest soil pressure and thrust on a retaining wall.',
  about:
    'Active pressure applies when a wall can move slightly away from the soil, passive when it is pushed into the soil, and at-rest when it is held rigid, as a basement wall is. Rankine theory assumes one uniform soil and a smooth vertical back. With a sloping backfill the thrust acts parallel to the slope and the moment counts only its horizontal part. Cohesion opens a tension crack near the top in the active case, and that tension is ignored. Water behind the wall adds its full hydrostatic pressure while the soil below uses its buoyant weight. Compaction, earthquakes, and layered soils are not covered.',
  tags: [
    'earth pressure',
    'rankine',
    'retaining wall',
    'active pressure',
    'passive pressure',
    'at rest pressure',
    'geotechnical',
    'structural',
    'how much force on a wall',
  ],
  equation:
    'Ka = (1 − sin φ) ÷ (1 + sin φ), Kp = 1 ÷ Ka, K0 = 1 − sin φ\nsloped backfill: Ka = cos β (cos β − √(cos²β − cos²φ)) ÷ (cos β + √(cos²β − cos²φ))\nσa = Ka (q + γz) − 2c√Ka, σp = Kp (q + γz) + 2c√Kp\nP = ∫σ dz, plus ½ γw hw²',
  sources: [
    { title: 'Rankine, On the stability of loose earth, Phil. Trans. R. Soc. 147 (1857)' },
    { title: 'Jaky, The coefficient of earth pressure at rest (1944)' },
    { title: 'Das, Principles of Foundation Engineering, chapter on lateral earth pressure' },
  ],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    state: f.choice({
      label: 'Condition',
      options: {
        active: 'Active (wall yields)',
        passive: 'Passive (wall pushes in)',
        rest: 'At rest (rigid wall)',
      },
      default: 'active',
    }),
    height: num('Retained height', 'm', 0.1, 100),
    weight: num('Soil unit weight', 'kN/m³', 5, 30, { default: 18 }),
    phi: num('Friction angle φ', '°', 0, 50, { default: 30 }),
    surcharge: num('Uniform surcharge', 'kPa', 0, 1000, { default: 0 }),
    cohesion: num('Cohesion c', 'kPa', 0, 500, {
      default: 0,
      when: { state: ['active', 'passive'] },
    }),
    slope: num('Backfill slope β', '°', 0, 45, {
      default: 0,
      when: { state: ['active', 'passive'] },
    }),
    water: opt('Depth to water table', 'm', 0, 100, {
      advanced: true,
      help: 'Below the top of the soil. Leave blank for drained backfill.',
    }),
    saturated: num('Saturated unit weight', 'kN/m³', 10, 30, { default: 20, advanced: true }),
  },
  outputs: {
    thrust: out('Total thrust per meter of wall', 'kN/m', { decimals: 2 }),
    arm: maybe('Height of thrust above base', 'm', { decimals: 3 }),
    moment: out('Overturning moment per meter', 'kN·m/m', { decimals: 2 }),
    k: out('Earth pressure coefficient K', '', { decimals: 3 }),
    base: out('Pressure at base', 'kPa', { decimals: 2 }),
    top: out('Pressure at top', 'kPa', { decimals: 2 }),
    horizontal: maybe('Horizontal part of thrust', 'kN/m', { decimals: 2 }),
    waterThrust: maybe('Thrust from water', 'kN/m', { decimals: 2 }),
    crack: maybe('Depth of tension crack', 'm', { decimals: 2 }),
  },
  compute: ({
    state,
    height: H,
    weight,
    phi,
    surcharge: q,
    cohesion: c,
    slope,
    water,
    saturated,
  }) => {
    const [p, b] = [radians(phi), radians(slope)];
    check(
      slope === 0 || c === 0,
      'Rankine theory for sloping backfill covers cohesionless soil only. Set cohesion or slope to 0.',
      'slope',
    );
    check(
      slope === 0 || slope <= phi,
      'The backfill can’t be steeper than the friction angle.',
      'slope',
    );
    const wet = water !== null && water < H;
    check(
      !(wet && slope > 0),
      'Water pressure is modeled for level backfill only. Clear the water table or the slope.',
      'water',
    );
    let k: number;
    if (state === 'rest') k = 1 - Math.sin(p);
    else if (slope > 0) {
      const cb = Math.cos(b);
      const root = Math.sqrt(Math.max(0, cb * cb - Math.cos(p) ** 2));
      k = state === 'active' ? (cb * (cb - root)) / (cb + root) : (cb * (cb + root)) / (cb - root);
    } else {
      const ka = (1 - Math.sin(p)) / (1 + Math.sin(p));
      k = state === 'active' ? ka : 1 / ka;
    }
    const shift =
      state === 'active' ? -2 * c * Math.sqrt(k) : state === 'passive' ? 2 * c * Math.sqrt(k) : 0;
    const gw = G;
    const zw = wet ? water! : H;
    const soil = (z: number) =>
      k * (q + weight * Math.min(z, zw) + (saturated - gw) * Math.max(0, z - zw)) + shift;
    let P = 0;
    let M = 0;
    const add = (z0: number, z1: number, s0: number, s1: number) => {
      if (z1 <= z0) return;
      if (s0 < 0 && s1 <= 0) return;
      if (s0 < 0) {
        z0 += ((z1 - z0) * -s0) / (s1 - s0);
        s0 = 0;
      }
      const d = z1 - z0;
      const force = ((s0 + s1) / 2) * d;
      if (force <= 0) return;
      const zc = z0 + (d * (s0 + 2 * s1)) / (3 * (s0 + s1));
      P += force;
      M += force * (H - zc);
    };
    add(0, zw, soil(0), soil(zw));
    add(zw, H, soil(zw), soil(H));
    const hw = H - zw;
    const pw = 0.5 * gw * hw * hw;
    P += pw;
    M += (pw * hw) / 3;
    let crack: number | null = null;
    if (soil(0) < 0) {
      const z1 = -soil(0) / (k * weight);
      crack = z1 <= zw ? z1 : Math.min(H, zw - soil(zw) / (k * (saturated - gw)));
    }
    return {
      thrust: P,
      arm: P > 0 ? M / P : null,
      moment: M * Math.cos(b),
      k,
      base: Math.max(0, soil(H)) + gw * hw,
      top: Math.max(0, soil(0)),
      horizontal: slope > 0 ? P * Math.cos(b) : null,
      waterThrust: wet ? pw : null,
      crack,
    };
  },
  examples: [
    {
      title: '4 m wall holding sand',
      inputs: { height: 4, weight: 18, phi: 30, surcharge: 10 },
      outputs: { thrust: 61.3333333, arm: 1.47826087, base: 27.3333333 },
    },
    {
      title: 'Passive resistance of 1.5 m embedment',
      inputs: { state: 'passive', height: 1.5, weight: 18, phi: 32 },
      outputs: { k: 3.2545883, thrust: 65.9054131, arm: 0.5 },
    },
    {
      title: 'Rigid basement wall',
      inputs: { state: 'rest', height: 3, weight: 19, phi: 30 },
      outputs: { k: 0.5, thrust: 42.75, arm: 1 },
    },
    {
      title: 'Sloping backfill',
      inputs: { height: 5, weight: 17, phi: 34, slope: 10 },
      outputs: { k: 0.294372896, thrust: 62.5542405, horizontal: 61.603901 },
    },
    {
      title: 'Cohesive backfill',
      inputs: { height: 6, weight: 18, phi: 26, cohesion: 10 },
      outputs: { crack: 1.77814948, thrust: 62.6363819 },
    },
    {
      title: 'Water table 2 m down',
      inputs: { height: 6, weight: 17, phi: 30, water: 2, saturated: 20 },
      outputs: { thrust: 162.302133, arm: 1.75230503, waterThrust: 78.4532 },
    },
  ],
  refusals: [{ inputs: { height: 4, phi: 25, slope: 30 }, message: 'steeper' }],
});
