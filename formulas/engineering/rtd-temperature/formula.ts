import { check, defineFormula, f, solve } from 'formulast';
import { exactly } from '../_shared/common';
import { maybe, num, opt, out, solved } from '../_shared/fields';

const A = 3.9083e-3;
const B = -5.775e-7;
const C = -4.183e-12;
const ratio = (t: number) => 1 + A * t + B * t * t + (t < 0 ? C * (t - 100) * t ** 3 : 0);
const SENSORS = { pt100: 100, pt1000: 1000, pt500: 500 } as const;

export default defineFormula({
  title: 'RTD temperature',
  summary:
    'Converts between resistance and temperature for platinum Pt100, Pt500, and Pt1000 sensors.',
  about:
    'Uses the Callendar–Van Dusen equation with the IEC 60751 coefficients for industrial platinum sensors (α = 0.00385), valid from −200 to 850 °C. Give either a resistance or a temperature. In a two-wire hookup the lead resistance adds to the reading and makes it read high; enter the total for both leads to correct for it. The tolerances are the IEC 60751 class formulas, each valid only over a limited span that depends on whether the sensor is wire-wound or thin film. Sensors built to other curves, such as α = 0.00392, will not match.',
  tags: [
    'pt100',
    'pt1000',
    'rtd',
    'resistance thermometer',
    'callendar van dusen',
    'iec 60751',
    'temperature sensor',
    'instrumentation',
    'pt100 resistance to temperature',
  ],
  equation:
    't ≥ 0 °C: R = R₀ (1 + A t + B t²)\nt < 0 °C: R = R₀ (1 + A t + B t² + C (t − 100) t³)\nA = 3.9083×10⁻³, B = −5.775×10⁻⁷, C = −4.183×10⁻¹²\nt ≥ 0 °C: t = (−A + √(A² − 4B (1 − R/R₀))) ÷ 2B',
  sources: [
    {
      title:
        'IEC 60751:2022, Industrial platinum resistance thermometers and platinum temperature sensors',
    },
    {
      title: 'Texas Instruments, A Basic Guide to RTD Measurements (SBAA275)',
      url: 'https://www.ti.com/lit/an/sbaa275a/sbaa275a.pdf',
    },
  ],
  inputs: {
    sensor: f.choice({
      label: 'Sensor',
      options: { pt100: 'Pt100', pt1000: 'Pt1000', pt500: 'Pt500' },
      default: 'pt100',
    }),
    resistance: opt('Resistance', 'Ω', 1, 5000),
    temperature: opt('Temperature', '°C', -200, 850),
    lead: num('Two-wire lead resistance, both leads', 'Ω', 0, 100, {
      default: 0,
      advanced: true,
      help: 'Subtracted from a measured resistance, or added to the resistance a meter would see.',
    }),
  },
  solve: { inputs: ['resistance', 'temperature'], count: 1 },
  headline: 'solved',
  outputs: {
    temp: out('Temperature', '°C', { decimals: 2 }),
    ohms: out('Resistance', 'Ω', { decimals: 3 }),
    tempF: out('Temperature in °F', '°F', { decimals: 2 }),
    sensitivity: out('Sensitivity', 'Ω/K', { decimals: 4 }),
    leadError: maybe('Error if leads were ignored', 'K', { decimals: 2 }),
    classAA: out('Class AA tolerance ±', 'K', { decimals: 2 }),
    classA: out('Class A tolerance ±', 'K', { decimals: 2 }),
    classB: out('Class B tolerance ±', 'K', { decimals: 2 }),
    table: f.table({
      label: 'Reference points',
      columns: {
        t: out('Temperature', '°C', { decimals: 0 }),
        r: out('Resistance', 'Ω', { decimals: 2 }),
      },
    }),
    solved,
  },
  compute: ({ sensor, resistance, temperature, lead }) => {
    exactly(1, [resistance, temperature], 'Enter either a resistance or a temperature.');
    const r0 = SENSORS[sensor];
    const toT = (q: number) => {
      if (q >= 1) return (-A + Math.sqrt(A * A - 4 * B * (1 - q))) / (2 * B);
      return solve((t) => ratio(t) - q, -201, 0) ?? -201;
    };
    let t: number;
    if (resistance !== null) {
      const q = (resistance - lead) / r0;
      // A little slack admits table values rounded at either end.
      check(
        q >= ratio(-200.1) && q <= ratio(850.1),
        `For this sensor, resistance must be between ${(r0 * ratio(-200) + lead).toFixed(2)} and ${(r0 * ratio(850) + lead).toFixed(2)} Ω.`,
        'resistance',
      );
      t = toT(q);
    } else t = temperature as number;
    const d = A + 2 * B * t + (t < 0 ? C * (4 * t ** 3 - 300 * t * t) : 0);
    const a = Math.abs(t);
    return {
      temp: t,
      ohms: resistance ?? r0 * ratio(t) + lead,
      tempF: t * 1.8 + 32,
      sensitivity: r0 * d,
      leadError: lead > 0 ? toT(ratio(t) + lead / r0) - t : null,
      classAA: 0.1 + 0.0017 * a,
      classA: 0.15 + 0.002 * a,
      classB: 0.3 + 0.005 * a,
      table: [-200, -100, -50, 0, 25, 50, 100, 150, 200, 300, 400, 500, 600, 850].map((x) => ({
        t: x,
        r: r0 * ratio(x),
      })),
      solved: resistance !== null ? 'temp' : 'ohms',
    };
  },
  examples: [
    {
      title: 'Pt100 at 138.51 Ω',
      inputs: { resistance: 138.51 },
      outputs: { temp: 100.01, classB: 0.8 },
      tolerance: 0.005,
    },
    {
      title: 'Pt100 at −100 °C',
      inputs: { temperature: -100 },
      outputs: { ohms: 60.26, tempF: -148 },
      tolerance: 0.005,
    },
    {
      title: 'Pt100 at −200 °C from its resistance',
      inputs: { resistance: 18.52 },
      outputs: { temp: -200 },
      tolerance: 0.005,
    },
    {
      title: 'Pt1000 at 250 °C',
      inputs: { sensor: 'pt1000', temperature: 250 },
      outputs: { ohms: 1940.98 },
      tolerance: 0.005,
    },
    {
      title: 'Two-wire Pt100 with 1 Ω of leads',
      inputs: { resistance: 101, lead: 1 },
      outputs: { temp: 0, leadError: 2.56 },
      tolerance: 0.005,
    },
  ],
  refusals: [{ inputs: { resistance: 500 }, message: 'resistance must be between' }],
});
