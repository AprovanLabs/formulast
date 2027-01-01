import { defineFormula, f } from 'formulast';
import { LBF_FT } from '../_shared/common';

// ISO 898-1 nominal tensile stress area, mm², coarse thread.
const AREA: Record<string, number> = {
  m4: 8.78,
  m5: 14.2,
  m6: 20.1,
  m8: 36.6,
  m10: 58,
  m12: 84.3,
  m14: 115,
  m16: 157,
  m18: 192,
  m20: 245,
  m22: 303,
  m24: 353,
  m27: 459,
  m30: 561,
  m36: 817,
};
const PROOF = { c46: 225, c88: 580, c109: 830, c129: 970 };

export default defineFormula({
  title: 'Bolt torque',
  summary: 'Estimates tightening torque and clamp load for a metric steel bolt.',
  about:
    'Tightening stretches a bolt so it clamps the joint. The usual target is 75% of the proof load for joints that come apart again and up to 90% for permanent ones. Torque follows from the short-form relation with a nut factor K: about 0.2 for plain or zinc-plated steel as received, 0.15 to 0.18 when lightly oiled, and near 0.12 with anti-seize. Scatter of ±25% in clamp load is normal with a torque wrench.',
  tags: [
    'bolt torque',
    'tightening torque',
    'preload',
    'clamp load',
    'fastener',
    'torque spec',
    'iso 898',
    'nut factor',
    'how tight should a bolt be',
  ],
  equation: 'proof load = As × Sp\npreload F = proof load × target share\nT = K × F × d',
  sources: [
    { title: 'ISO 898-1:2013, Mechanical properties of fasteners, tables 3 and 5' },
    { title: 'Budynas and Nisbett, Shigley’s Mechanical Engineering Design, chapter 8' },
  ],
  caution:
    'A general estimate. Follow the manufacturer’s torque specification wherever one exists, especially on vehicles, lifting gear, and structures.',
  inputs: {
    size: f.choice({
      label: 'Bolt size (coarse thread)',
      options: Object.fromEntries(Object.keys(AREA).map((k) => [k, k.toUpperCase()])),
    }),
    grade: f.choice({
      label: 'Property class',
      default: 'c88',
      options: { c46: '4.6', c88: '8.8', c109: '10.9', c129: '12.9' },
    }),
    preload: f.percent({ label: 'Preload as share of proof load', min: 10, max: 100, default: 75 }),
    k: f.number({
      label: 'Nut factor K',
      min: 0.05,
      max: 0.5,
      step: 0.01,
      default: 0.2,
      help: '0.20 dry, about 0.15 lubricated.',
    }),
  },
  outputs: {
    torque: f.number({ label: 'Tightening torque', unit: 'N·m', decimals: 1 }),
    lbfft: f.number({ label: 'Torque in lbf·ft', unit: 'lbf·ft', decimals: 1 }),
    clamp: f.number({ label: 'Clamp load', unit: 'kN', decimals: 2 }),
    proof: f.number({ label: 'Proof load', unit: 'kN', decimals: 2 }),
    stressArea: f.number({ label: 'Tensile stress area', unit: 'mm²' }),
  },
  compute: ({ size, grade, preload, k }) => {
    const d = Number(size.slice(1));
    const sp = grade === 'c88' && d > 16 ? 600 : PROOF[grade];
    const proof = (AREA[size] * sp) / 1000;
    const clamp = (proof * preload) / 100;
    const torque = k * clamp * d;
    return { torque, lbfft: torque / LBF_FT, clamp, proof, stressArea: AREA[size] };
  },
  examples: [
    {
      title: 'M10 class 8.8, dry',
      inputs: { size: 'm10' },
      outputs: { proof: 33.7, clamp: 25.23, torque: 50.46 },
      tolerance: 0.1,
    },
    {
      title: 'M20 class 8.8',
      inputs: { size: 'm20', grade: 'c88' },
      outputs: { proof: 147, torque: 441 },
    },
    {
      title: 'M12 class 10.9, lubricated',
      inputs: { size: 'm12', grade: 'c109', k: 0.15, preload: 90 },
      outputs: { proof: 70, torque: 113.34978 },
      tolerance: 0.05,
    },
  ],
});
