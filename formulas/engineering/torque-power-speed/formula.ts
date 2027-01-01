import { defineFormula, f } from 'formulast';
import { exactly, HP, LBF_FT, optional } from '../_shared/common';

export default defineFormula({
  title: 'Torque, power, and speed',
  summary: 'Finds shaft torque, power, or speed from the other two.',
  about:
    'Rotating power is torque times angular speed, so a shaft delivering the same power at half the speed carries twice the torque. Give any two values. This is the working point of a motor, engine, or gearbox output; it says nothing about how torque varies across the speed range.',
  tags: [
    'torque',
    'horsepower',
    'rpm',
    'shaft power',
    'motor',
    'kw to nm',
    'hp to torque',
    'drivetrain',
    'how to convert torque to power',
  ],
  equation:
    'P = T × ω, with ω = 2π × rpm ÷ 60\nP (kW) ≈ T (N·m) × rpm ÷ 9549\nhp ≈ T (lbf·ft) × rpm ÷ 5252',
  inputs: {
    torque: optional('Torque', 'N·m', 1e-6, 1e10),
    power: optional('Power', 'kW', 1e-6, 1e8),
    speed: optional('Speed', 'rpm', 0.001, 1e7),
  },
  outputs: {
    nm: f.number({ label: 'Torque', unit: 'N·m' }),
    kw: f.number({ label: 'Power', unit: 'kW' }),
    rpm: f.number({ label: 'Speed', unit: 'rpm' }),
    lbfft: f.number({ label: 'Torque in lbf·ft', unit: 'lbf·ft' }),
    hp: f.number({ label: 'Power in horsepower', unit: 'hp' }),
    omega: f.number({ label: 'Angular speed', unit: 'rad/s' }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  solve: { inputs: ['torque', 'power', 'speed'], count: 2 },
  headline: 'solved',
  compute: ({ torque, power, speed }) => {
    exactly(2, [torque, power, speed], 'Enter exactly two of torque, power, and speed.');
    const w = (n: number) => (n * 2 * Math.PI) / 60;
    const nm = torque ?? (power! * 1000) / w(speed!);
    const kw = power ?? (nm * w(speed!)) / 1000;
    const rpm = speed ?? ((kw * 1000) / nm) * (30 / Math.PI);
    return {
      solved: torque === null ? 'nm' : power === null ? 'kw' : 'rpm',
      nm,
      kw,
      rpm,
      lbfft: nm / LBF_FT,
      hp: (kw * 1000) / HP,
      omega: w(rpm),
    };
  },
  examples: [
    {
      title: '7.5 kW motor at 1,450 rpm',
      inputs: { power: 7.5, speed: 1450 },
      outputs: { nm: 49.39, hp: 10.06 },
      tolerance: 0.01,
    },
    {
      title: 'Where hp equals lbf·ft',
      inputs: { torque: 135.58179483314, speed: 5252.113 },
      outputs: { hp: 100, lbfft: 100 },
      tolerance: 0.001,
    },
    {
      title: 'Speed from torque and power',
      inputs: { torque: 100, power: 10 },
      outputs: { solved: 'rpm', rpm: 954.92966, omega: 100 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { torque: 10 }, message: 'exactly two' }],
});
