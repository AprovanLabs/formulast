import { check, defineFormula, f } from 'formulast';
import { asked, need, textbook } from '../_shared/mechanics';

const WATER = {
  melt: 0,
  boil: 100,
  fusion: 334,
  vapor: 2256,
  solid: 2.09,
  liquid: 4.186,
  gas: 2.01,
};
const custom = { substance: 'custom' };
const PHASES = { auto: 'Automatic', solid: 'Solid', liquid: 'Liquid', gas: 'Gas' } as const;
type Phase = keyof typeof PHASES;
const NAMES = ['solid', 'liquid', 'gas'];
const index = (p: Phase) => NAMES.indexOf(p);

export default defineFormula({
  title: 'Latent heat',
  summary:
    'Adds up the heat to melt, boil, freeze, or condense a substance, including warming or cooling between phases.',
  about:
    'Changing phase takes heat without changing temperature. This follows a substance from one temperature to another and adds each warming step and each phase change along the way. Cooling gives negative values. When a temperature sits exactly on the melting or boiling point, the phase change there is counted in full unless you choose the phase yourself. Values are for normal atmospheric pressure, and each phase is given one constant specific heat.',
  tags: [
    'latent heat',
    'heat of fusion',
    'heat of vaporization',
    'phase change',
    'heating curve',
    'energy to melt ice',
    'energy to boil water',
    'enthalpy of vaporization',
  ],
  equation: 'Q = m·c·ΔT within a phase\nQ = m·L at a phase change\ntotal = sum of the steps',
  sources: [
    textbook(2, '1-5-phase-changes', 'Phase Changes'),
    {
      title: 'NIST Chemistry WebBook, water',
      url: 'https://webbook.nist.gov/cgi/cbook.cgi?ID=C7732185',
    },
  ],
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    start: f.number({ label: 'Starting temperature', unit: '°C', min: -273, max: 6000 }),
    end: f.number({ label: 'Final temperature', unit: '°C', min: -273, max: 6000 }),
    startPhase: f.choice({
      label: 'Starting phase',
      options: PHASES,
      default: 'auto',
      help: 'Matters only exactly at the melting or boiling point.',
    }),
    endPhase: f.choice({
      label: 'Final phase',
      options: PHASES,
      default: 'auto',
      help: 'Matters only exactly at the melting or boiling point.',
    }),
    substance: f.choice({
      label: 'Substance',
      options: { water: 'Water', custom: 'Custom substance' },
      default: 'water',
    }),
    melt: asked('Melting point', '°C', -273, 6000, custom),
    boil: asked('Boiling point', '°C', -273, 6000, custom),
    fusion: asked('Latent heat of fusion', 'kJ/kg', 0, 1e5, custom),
    vapor: asked('Latent heat of vaporization', 'kJ/kg', 0, 1e5, custom),
    solid: asked('Specific heat as a solid', 'kJ/(kg·K)', 0.01, 100, custom),
    liquid: asked('Specific heat as a liquid', 'kJ/(kg·K)', 0.01, 100, custom),
    gas: asked('Specific heat as a gas', 'kJ/(kg·K)', 0.01, 100, custom),
  },
  outputs: {
    total: f.number({
      label: 'Total heat',
      unit: 'kJ',
      help: 'Positive when heat goes in, negative when it comes out.',
    }),
    latent: f.number({ label: 'Heat for phase changes', unit: 'kJ' }),
    sensible: f.number({ label: 'Heat for temperature changes', unit: 'kJ' }),
    kwh: f.number({ label: 'Total in kilowatt-hours', unit: 'kWh' }),
    stages: f.table({
      label: 'Steps',
      columns: { stage: f.text({ label: 'Step' }), heat: f.number({ label: 'Heat', unit: 'kJ' }) },
    }),
    curve: f.table({
      label: 'Heating curve',
      columns: {
        heat: f.number({ label: 'Heat exchanged', unit: 'kJ' }),
        temp: f.number({ label: 'Temperature', unit: '°C' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'heat',
    y: ['temp'],
    title: 'Temperature as heat is exchanged',
    scale: 'fit',
  },
  compute: (i) => {
    const s =
      i.substance === 'water'
        ? WATER
        : {
            melt: need(i.melt, 'melt', 'the melting point'),
            boil: need(i.boil, 'boil', 'the boiling point'),
            fusion: need(i.fusion, 'fusion', 'the heat of fusion'),
            vapor: need(i.vapor, 'vapor', 'the heat of vaporization'),
            solid: need(i.solid, 'solid', 'the specific heat of the solid'),
            liquid: need(i.liquid, 'liquid', 'the specific heat of the liquid'),
            gas: need(i.gas, 'gas', 'the specific heat of the gas'),
          };
    check(s.boil > s.melt, 'The boiling point must be above the melting point.', 'boil');
    const range = (t: number): [number, number] =>
      t < s.melt
        ? [0, 0]
        : t === s.melt
          ? [0, 1]
          : t < s.boil
            ? [1, 1]
            : t === s.boil
              ? [1, 2]
              : [2, 2];
    const pick = (t: number, p: Phase, field: string) => {
      if (p === 'auto') return null;
      const [lo, hi] = range(t);
      const k = index(p);
      check(
        k >= lo && k <= hi,
        `At ${t} °C this substance is ${lo === hi ? NAMES[lo] : `${NAMES[lo]} or ${NAMES[hi]}`}.`,
        field,
      );
      return k;
    };
    const pa = pick(i.start, i.startPhase, 'startPhase');
    const pb = pick(i.end, i.endPhase, 'endPhase');
    const [a0, a1] = range(i.start);
    const [b0, b1] = range(i.end);
    let a: number;
    let b: number;
    if (i.start === i.end) {
      check(a0 !== a1, 'Choose two different temperatures.', 'end');
      check(
        pa !== null || pb !== null,
        'Both temperatures are on a phase boundary. Choose the starting or final phase.',
        'startPhase',
      );
      const flip = (k: number) => (k === a0 ? a1 : a0);
      a = pa === null ? flip(pb!) : pa;
      b = pb === null ? flip(a) : pb;
      check(a !== b, 'The starting and final states are the same.', 'endPhase');
    } else {
      const heating = i.end > i.start;
      a = pa === null ? (heating ? a0 : a1) : pa;
      b = pb === null ? (heating ? b1 : b0) : pb;
    }
    const up = i.start === i.end ? b > a : i.end > i.start;

    const c = [s.solid, s.liquid, s.gas];
    const edge = [s.melt, s.boil];
    const L = [s.fusion, s.vapor];
    const stages: { stage: string; heat: number }[] = [];
    const curve = [{ heat: 0, temp: i.start }];
    let latent = 0;
    let sensible = 0;
    const add = (stage: string, q: number, temp: number) => {
      stages.push({ stage, heat: q });
      curve.push({ heat: Math.abs(latent + sensible), temp });
    };
    let t = i.start;
    let p = a;
    for (;;) {
      const next = p === b ? i.end : up ? edge[p] : edge[p - 1];
      if (next !== t) {
        const q = i.mass * c[p] * (next - t);
        sensible += q;
        add(`${up ? 'Warm' : 'Cool'} ${NAMES[p]} from ${t} to ${next} °C`, q, next);
        t = next;
      }
      if (p === b) break;
      const k = up ? p : p - 1;
      const q = (up ? 1 : -1) * i.mass * L[k];
      latent += q;
      add(`${(up ? ['Melt', 'Boil'] : ['Freeze', 'Condense'])[k]} at ${edge[k]} °C`, q, t);
      p += up ? 1 : -1;
    }
    const total = latent + sensible;
    return { total, latent, sensible, kwh: total / 3600, stages, curve };
  },
  examples: [
    {
      title: 'Ice to steam',
      inputs: { mass: 1, start: -10, end: 110 },
      outputs: { total: 3049.6, latent: 2590 },
    },
    {
      title: 'Melting ice at 0 °C',
      inputs: { mass: 0.5, start: 0, end: 0, startPhase: 'solid' },
      outputs: { total: 167, sensible: 0 },
    },
    {
      title: 'Freezing water from the tap',
      inputs: { mass: 2, start: 20, end: -18 },
      outputs: { total: -910.68 },
    },
    {
      title: 'Heating water to the boil',
      inputs: { mass: 1.5, start: 20, end: 100, endPhase: 'liquid' },
      outputs: { total: 502.32, latent: 0 },
    },
    {
      title: 'Melting lead',
      inputs: {
        mass: 5,
        start: 25,
        end: 400,
        substance: 'custom',
        melt: 327.5,
        boil: 1749,
        fusion: 23,
        vapor: 871,
        solid: 0.13,
        liquid: 0.14,
        gas: 0.1,
      },
      outputs: { total: 362.375 },
    },
  ],
  refusals: [
    { inputs: { mass: 1, start: 0, end: 0 }, message: 'phase boundary' },
    { inputs: { mass: 1, start: 50, end: 80, startPhase: 'solid' }, message: 'liquid' },
  ],
});
