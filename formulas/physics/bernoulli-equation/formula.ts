import { check, defineFormula, f } from 'formulast';
import { asked, g, need, textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Bernoulli’s equation',
  summary: 'Finds the pressure, speed, or height at a second point along a flowing fluid.',
  about:
    'Along one streamline, pressure, speed, and height trade off so that their combined energy stays constant. Describe the first point fully and give two of the three values at the second. In a pipe, the second speed can come from the two diameters instead. The equation assumes steady, frictionless flow of an incompressible fluid, so long pipes and fast gas flows depart from it. Use gauge or absolute pressure, but the same kind at both points.',
  tags: [
    'bernoulli',
    'bernoulli principle',
    'venturi',
    'fluid flow',
    'pressure drop',
    'continuity equation',
    'torricelli',
    'dynamic pressure',
  ],
  equation: 'p₁ + ½·ρ·v₁² + ρ·g·h₁ = p₂ + ½·ρ·v₂² + ρ·g·h₂\nv₂ = v₁·(d₁ ÷ d₂)²',
  sources: [textbook(1, '14-6-bernoullis-equation', 'Bernoulli’s Equation')],
  headline: { find: { speed: 'v2', height: 'h2' } },
  inputs: {
    find: f.choice({
      label: 'Find at point 2',
      default: 'pressure',
      options: { pressure: 'Pressure', speed: 'Speed', height: 'Height' },
    }),
    pressure1: f.number({ label: 'Pressure at point 1', unit: 'kPa', min: -1e9, max: 1e9 }),
    speed1: f.number({ label: 'Speed at point 1', unit: 'm/s', min: 0, max: 1e4 }),
    height1: f.number({ label: 'Height at point 1', unit: 'm', min: -1e5, max: 1e5, default: 0 }),
    pressure2: asked('Pressure at point 2', 'kPa', -1e9, 1e9, { find: ['speed', 'height'] }),
    from: f.choice({
      label: 'Speed at point 2 from',
      default: 'speed',
      options: { speed: 'A known speed', pipe: 'Pipe diameters' },
      when: { find: ['pressure', 'height'] },
    }),
    speed2: asked('Speed at point 2', 'm/s', 0, 1e4, {
      find: ['pressure', 'height'],
      from: 'speed',
    }),
    d1: asked('Diameter at point 1', 'mm', 0.01, 1e6, {
      find: ['pressure', 'height'],
      from: 'pipe',
    }),
    d2: asked('Diameter at point 2', 'mm', 0.01, 1e6, {
      find: ['pressure', 'height'],
      from: 'pipe',
    }),
    height2: f.number({
      label: 'Height at point 2',
      unit: 'm',
      min: -1e5,
      max: 1e5,
      default: 0,
      when: { find: ['pressure', 'speed'] },
    }),
    density: f.number({
      label: 'Fluid density',
      unit: 'kg/m³',
      min: 0.01,
      max: 30000,
      default: 1000,
      help: 'Water 1000, air about 1.2.',
    }),
    gravity: g(),
  },
  outputs: {
    p2: f.number({ label: 'Pressure at point 2', unit: 'kPa' }),
    v2: f.number({ label: 'Speed at point 2', unit: 'm/s' }),
    h2: f.number({ label: 'Height at point 2', unit: 'm' }),
    change: f.number({ label: 'Pressure change', unit: 'kPa' }),
    dynamic: f.number({ label: 'Dynamic pressure at point 2', unit: 'kPa' }),
    head: f.number({
      label: 'Total head',
      unit: 'm',
      help: 'Combined energy expressed as a height of the fluid.',
    }),
    flow: f.optional(f.number({ label: 'Flow rate', unit: 'L/s' })),
  },
  compute: (i) => {
    const rho = i.density;
    const rg = rho * i.gravity;
    const q = (v: number) => 0.5 * rho * v * v;
    const p1 = i.pressure1 * 1000;
    const total = p1 + q(i.speed1) + rg * i.height1;
    let p2 =
      i.find === 'pressure' ? 0 : need(i.pressure2, 'pressure2', 'the pressure at point 2') * 1000;
    let v2 = 0;
    let h2 = i.height2;
    let flow: number | null = null;
    if (i.find === 'speed') {
      const rest = total - p2 - rg * h2;
      check(
        rest >= -1e-9 * Math.abs(total) - 1e-9,
        'The flow doesn’t have enough energy to reach that pressure and height.',
        'pressure2',
      );
      v2 = Math.sqrt((2 * Math.max(0, rest)) / rho);
    } else {
      if (i.from === 'pipe') {
        const a = need(i.d1, 'd1', 'the diameter at point 1');
        const b = need(i.d2, 'd2', 'the diameter at point 2');
        v2 = i.speed1 * (a / b) ** 2;
        flow = i.speed1 * Math.PI * (a / 2000) ** 2 * 1000;
      } else v2 = need(i.speed2, 'speed2', 'the speed at point 2');
      if (i.find === 'pressure') p2 = total - q(v2) - rg * h2;
      else h2 = (total - p2 - q(v2)) / rg;
    }
    return {
      p2: p2 / 1000,
      v2,
      h2,
      change: (p2 - p1) / 1000,
      dynamic: q(v2) / 1000,
      head: total / rg,
      flow,
    };
  },
  examples: [
    {
      title: 'Water through a narrowing pipe',
      inputs: { pressure1: 200, speed1: 2, from: 'pipe', d1: 100, d2: 50 },
      outputs: { v2: 8, p2: 170, flow: 15.7079633 },
    },
    {
      title: 'Pipe rising to an upper floor',
      inputs: { pressure1: 300, speed1: 3, speed2: 3, height2: 10 },
      outputs: { p2: 201.9335 },
    },
    {
      title: 'Water leaving a tank',
      inputs: { find: 'speed', pressure1: 0, speed1: 0, height1: 5, pressure2: 0 },
      outputs: { v2: 9.90285312 },
    },
    {
      title: 'Height a jet can reach',
      inputs: { find: 'height', pressure1: 0, speed1: 10, pressure2: 0, speed2: 0 },
      outputs: { h2: 5.09858106 },
    },
  ],
  refusals: [
    {
      inputs: { find: 'speed', pressure1: 100, speed1: 1, pressure2: 200 },
      message: 'enough energy',
    },
  ],
});
