import { check, defineFormula, f } from 'formulast';
import { fluidInputs, fluidOf, G, optional, PSI, regime } from '../_shared/common';

const ROUGH = {
  drawn: ['Copper, plastic, drawn tube', 0.0015],
  steel: ['Commercial steel', 0.045],
  galvanized: ['Galvanized iron', 0.15],
  castIron: ['Cast iron', 0.26],
  concrete: ['Concrete (smooth end of range)', 0.3],
  custom: ['Custom', 0],
} as const;
type Pipe = keyof typeof ROUGH;

function friction(re: number, rel: number) {
  if (re < 2300) return 64 / re;
  let x = -1.8 * Math.log10((rel / 3.7) ** 1.11 + 6.9 / re);
  for (let i = 0; i < 50; i++) {
    const next = -2 * Math.log10(rel / 3.7 + (2.51 * x) / re);
    if (Math.abs(next - x) < 1e-12) {
      x = next;
      break;
    }
    x = next;
  }
  return 1 / (x * x);
}

export default defineFormula({
  title: 'Pipe pressure loss',
  summary: 'Estimates friction loss in a full pipe with the Darcy–Weisbach equation.',
  about:
    'Friction along a pipe costs pressure. The friction factor is 64/Re for laminar flow and comes from solving the Colebrook–White equation otherwise. Add up the K factors of bends and valves to include fittings; a standard elbow is roughly 0.3 to 0.9. Roughness values are for new pipe, and old pipe can be far rougher. Results in the transitional range are uncertain, and gases are treated as incompressible.',
  tags: [
    'pressure drop',
    'head loss',
    'darcy weisbach',
    'colebrook',
    'friction factor',
    'pipe flow',
    'moody',
    'fluid mechanics',
    'plumbing',
    'how much pressure is lost',
  ],
  equation:
    'Δp = (f·L/D + ΣK) × ρv²/2\nlaminar: f = 64/Re\nturbulent: 1/√f = −2 log₁₀(ε/3.7D + 2.51/(Re√f))\nhead loss = Δp ÷ ρg',
  sources: [
    { title: 'Colebrook, Turbulent flow in pipes, Journal of the ICE 11 (1939)' },
    { title: 'Moody, Friction factors for pipe flow, Trans. ASME 66 (1944)' },
  ],
  inputs: {
    flow: f.number({ label: 'Flow rate', unit: 'L/min', min: 0.001, max: 1e8 }),
    diameter: f.number({ label: 'Inside diameter', unit: 'mm', min: 1, max: 1e4 }),
    length: f.number({ label: 'Pipe length', unit: 'm', min: 0.01, max: 1e6 }),
    pipe: f.choice({
      label: 'Pipe material',
      default: 'steel',
      options: Object.fromEntries(Object.entries(ROUGH).map(([k, v]) => [k, v[0]])) as Record<
        Pipe,
        string
      >,
    }),
    ...fluidInputs,
    roughness: optional(
      'Custom roughness',
      'mm',
      0,
      50,
      'Used when the pipe material is Custom.',
      true,
    ),
    fittings: f.number({
      label: 'Sum of fitting K factors',
      min: 0,
      max: 1000,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    drop: f.number({ label: 'Pressure loss', unit: 'kPa' }),
    psi: f.number({ label: 'Pressure loss in psi', unit: 'psi' }),
    head: f.number({ label: 'Head loss', unit: 'm' }),
    velocity: f.number({ label: 'Velocity', unit: 'm/s', decimals: 3 }),
    reynolds: f.number({ label: 'Reynolds number', decimals: 0 }),
    flowRegime: f.text({ label: 'Flow regime' }),
    factor: f.number({ label: 'Darcy friction factor', decimals: 4 }),
  },
  compute: ({ flow, diameter, length, pipe, fluid, density, viscosity, roughness, fittings }) => {
    const { rho, mu } = fluidOf(fluid, density, viscosity);
    check(
      pipe !== 'custom' || roughness !== null,
      'Enter the roughness of the custom pipe.',
      'roughness',
    );
    const rel = (pipe === 'custom' ? roughness! : ROUGH[pipe][1]) / diameter;
    check(
      rel <= 0.05,
      'Roughness above 5% of the diameter is outside the Moody chart. Lower it or widen the pipe.',
      'roughness',
    );
    const d = diameter / 1000;
    const velocity = flow / 60000 / ((Math.PI * d * d) / 4);
    const reynolds = (rho * velocity * d) / mu;
    const factor = friction(reynolds, rel);
    const pa = ((factor * length) / d + fittings) * 0.5 * rho * velocity * velocity;
    return {
      drop: pa / 1000,
      psi: pa / PSI,
      head: pa / (rho * G),
      velocity,
      reynolds,
      flowRegime: regime(reynolds),
      factor,
    };
  },
  examples: [
    {
      title: 'Water in 50 m of steel pipe',
      inputs: { flow: 300, diameter: 52.5, length: 50 },
      outputs: {
        velocity: 2.3097316,
        factor: 0.0212863445,
        drop: 53.978696,
      },
    },
    {
      title: 'Moody chart point at Re 100,000',
      inputs: {
        flow: 471.238898038,
        diameter: 100,
        length: 100,
        pipe: 'custom',
        roughness: 0.1,
        fluid: 'custom',
        density: 1000,
        viscosity: 1,
      },
      outputs: { reynolds: 100000, factor: 0.0222, head: 1.13 },
      tolerance: 0.005,
    },
    {
      title: 'Laminar oil flow',
      inputs: {
        flow: 18.8495559215,
        diameter: 20,
        length: 10,
        fluid: 'custom',
        density: 900,
        viscosity: 90,
      },
      // Hagen–Poiseuille
      outputs: { factor: 0.32, drop: 72, flowRegime: 'Laminar' },
    },
  ],
  refusals: [
    { inputs: { flow: 10, diameter: 20, length: 5, pipe: 'custom' }, message: 'roughness' },
  ],
});
