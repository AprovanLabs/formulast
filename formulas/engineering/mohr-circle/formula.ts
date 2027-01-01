import { defineFormula, degrees, radians } from 'formulast';
import { STRUCTURAL_CAUTION } from '../_shared/common';
import { maybe, num, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Mohr’s circle',
  summary:
    'Finds principal stresses, maximum shear, and von Mises stress for a plane stress state.',
  about:
    'Transforms the stresses on a small element in plane stress. Tension is positive. Positive shear acts upward on the right-hand face of the element, and angles turn counterclockwise from the x axis. The drawing follows the common textbook convention that plots that shear below the axis, so the circle turns the same way as the element. Absolute maximum shear and von Mises stress count the third principal stress, which is zero in plane stress. Any consistent stress unit works.',
  tags: [
    'mohr circle',
    'principal stress',
    'von mises',
    'stress transformation',
    'maximum shear stress',
    'plane stress',
    'tresca',
    'structural',
    'how to find principal stresses',
  ],
  equation:
    'C = (σx + σy) ÷ 2, R = √(((σx − σy)/2)² + τxy²)\nσ₁, σ₂ = C ± R\nθp = ½ atan2(2τxy, σx − σy)\nσx′ = C + ((σx − σy)/2) cos 2θ + τxy sin 2θ\nτx′y′ = −((σx − σy)/2) sin 2θ + τxy cos 2θ\nσvm = √(σx² − σxσy + σy² + 3τxy²)',
  sources: [{ title: 'Hibbeler, Mechanics of Materials, chapter on stress transformation' }],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    sx: num('Normal stress σx', 'MPa', -1e5, 1e5),
    sy: num('Normal stress σy', 'MPa', -1e5, 1e5),
    txy: num('Shear stress τxy', 'MPa', -1e5, 1e5),
    angle: opt('Rotate element by θ', '°', -180, 180, {
      help: 'Optional. Gives the stresses on an element turned counterclockwise by this angle.',
    }),
    yieldStress: opt('Yield strength', 'MPa', 0.01, 1e5, {
      advanced: true,
      help: 'Optional. Adds a von Mises safety factor.',
    }),
  },
  outputs: {
    s1: out('Maximum principal stress σ₁', 'MPa'),
    s2: out('Minimum in-plane principal stress σ₂', 'MPa'),
    theta: maybe('Angle from x to σ₁', '°', { decimals: 2 }),
    shear: out('Maximum in-plane shear', 'MPa'),
    shearAngle: maybe('Angle from x to maximum shear', '°', { decimals: 2 }),
    average: out('Average normal stress', 'MPa'),
    absolute: out('Absolute maximum shear', 'MPa'),
    vonMises: out('Von Mises stress', 'MPa'),
    safety: maybe('Safety factor on yield', '', { decimals: 2 }),
    rx: maybe('Rotated σx′', 'MPa'),
    ry: maybe('Rotated σy′', 'MPa'),
    rt: maybe('Rotated τx′y′', 'MPa'),
  },
  compute: ({ sx, sy, txy, angle, yieldStress }) => {
    const c = (sx + sy) / 2;
    const h = (sx - sy) / 2;
    const r = Math.hypot(h, txy);
    const s1 = c + r;
    const s2 = c - r;
    const vm = Math.sqrt(sx * sx - sx * sy + sy * sy + 3 * txy * txy);
    const tp = degrees(Math.atan2(txy, h)) / 2;
    // θs for the largest positive shear lies 45° clockwise of θp.
    const ts = tp - 45 <= -90 ? tp + 135 : tp - 45;
    const t = angle === null ? 0 : 2 * radians(angle);
    const [co, si] = [Math.cos(t), Math.sin(t)];
    const rot = (v: number) =>
      angle === null ? null : Math.abs(v) < 1e-12 * (Math.abs(c) + r) ? 0 : v;
    return {
      s1,
      s2,
      theta: r === 0 ? null : tp,
      shear: r,
      shearAngle: r === 0 ? null : ts,
      average: c,
      absolute: (Math.max(s1, 0) - Math.min(s2, 0)) / 2,
      vonMises: vm,
      safety: yieldStress === null || vm === 0 ? null : yieldStress / vm,
      rx: rot(c + h * co + txy * si),
      ry: rot(c - h * co - txy * si),
      rt: rot(-h * si + txy * co),
    };
  },
  examples: [
    {
      title: 'Combined tension, compression, and shear',
      inputs: { sx: 80, sy: -40, txy: 25 },
      outputs: { s1: 85, s2: -45, shear: 65, theta: 11.3099325, vonMises: 114.345966 },
    },
    {
      title: 'Compression along x',
      inputs: { sx: -20, sy: 90, txy: 60 },
      outputs: { s1: 116.394103, s2: -46.394103, theta: 66.2552235, shearAngle: 21.2552235 },
    },
    {
      title: 'Both stresses tensile, element rotated',
      inputs: { sx: 100, sy: 60, txy: 15, angle: 30, yieldStress: 250 },
      outputs: {
        absolute: 52.5,
        rx: 102.990381,
        ry: 57.0096189,
        rt: -9.82050808,
        safety: 2.74824855,
      },
    },
    {
      title: 'Pure shear',
      inputs: { sx: 0, sy: 0, txy: 50 },
      outputs: { s1: 50, s2: -50, theta: 45, vonMises: 86.6025404 },
    },
  ],
});
