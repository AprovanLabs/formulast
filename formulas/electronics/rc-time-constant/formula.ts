import { defineFormula, f, steps } from 'formulast';
import { si } from '../_shared/parts';

export default defineFormula({
  title: 'RC time constant',
  summary: 'Works out the RC time constant and how a capacitor charges or discharges over time.',
  about:
    'One time constant τ is the time a capacitor needs to cover 63.2% of the way to its final voltage through a resistor. After 5τ it is within 1% and usually counted as settled. Use it for delays, debouncing, and reset circuits. Leakage and the wide tolerance of electrolytic capacitors make real timings drift.',
  tags: [
    'rc circuit',
    'time constant',
    'tau',
    'capacitor',
    'charging',
    'discharge',
    'delay',
    'debounce',
    'how long to charge a capacitor',
  ],
  equation:
    'τ = R × C\ncharging: V(t) = Vs × (1 − e^(−t/τ))\ndischarging: V(t) = Vs × e^(−t/τ)\nt = −τ × ln(1 − fraction)',
  inputs: {
    resistance: f.number({ label: 'Resistance', unit: 'kΩ', min: 0.0001, max: 1e6 }),
    capacitance: f.number({ label: 'Capacitance', unit: 'µF', min: 1e-6, max: 1e7 }),
    mode: f.choice({
      label: 'Direction',
      default: 'charge',
      options: { charge: 'Charging', discharge: 'Discharging' },
    }),
    supply: f.number({
      label: 'Supply voltage',
      follows: { mode: { discharge: { label: 'Starting voltage' } } },
      unit: 'V',
      min: 0.001,
      max: 1e5,
      default: 5,
    }),
    progress: f.percent({
      label: 'Progress to time',
      min: 0.1,
      max: 99.99,
      default: 50,
      help: 'How far along the charge you want the time for.',
      follows: {
        mode: { discharge: { help: 'How far along the discharge you want the time for.' } },
      },
    }),
  },
  outputs: {
    tau: f.text({ label: 'Time constant τ' }),
    tauSeconds: f.number({ label: 'Time constant in seconds', unit: 's' }),
    timeToProgress: f.number({ label: 'Time to reach that progress', unit: 's' }),
    voltageThen: f.number({ label: 'Voltage at that time', unit: 'V' }),
    settled: f.number({ label: 'Settling time (5τ)', unit: 's' }),
    peakCurrent: f.number({ label: 'Initial current', unit: 'mA' }),
    energy: f.number({ label: 'Energy stored when full', unit: 'mJ' }),
    curve: f.table({
      label: 'Voltage over time',
      columns: {
        t: f.number({ label: 'Time', unit: 's' }),
        v: f.number({ label: 'Capacitor voltage', unit: 'V', decimals: 3 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['v'],
    title: 'Capacitor voltage over five time constants',
  },
  compute: ({ resistance, capacitance, supply, mode, progress }) => {
    const r = resistance * 1000;
    const c = capacitance * 1e-6;
    const tau = r * c;
    const at = (done: number) => supply * (mode === 'charge' ? done : 1 - done);
    const frac = progress / 100;
    return {
      tau: si(tau, 's'),
      tauSeconds: tau,
      timeToProgress: -tau * Math.log1p(-frac),
      voltageThen: at(frac),
      settled: 5 * tau,
      peakCurrent: (supply / r) * 1000,
      energy: 0.5 * c * supply * supply * 1000,
      curve: steps(0, 5, 41).map((k) => ({ t: k * tau, v: at(-Math.expm1(-k)) })),
    };
  },
  examples: [
    {
      title: '10 kΩ and 100 µF',
      inputs: { resistance: 10, capacitance: 100, supply: 5 },
      outputs: {
        tauSeconds: 1,
        tau: '1 s',
        timeToProgress: Math.LN2,
        voltageThen: 2.5,
        peakCurrent: 0.5,
        energy: 1.25,
      },
    },
    {
      title: 'Discharge to 10% left',
      inputs: { resistance: 4.7, capacitance: 10, supply: 12, mode: 'discharge', progress: 90 },
      outputs: { tauSeconds: 0.047, timeToProgress: 0.108221499, voltageThen: 1.2 },
    },
  ],
});
