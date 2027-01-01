import { defineFormula, f } from 'formulast';
import { G, HP } from '../_shared/common';

const FLOW = { m3h: 1 / 3600, lpm: 1 / 60000, lps: 0.001, gpm: 0.003785411784 / 60 };

export default defineFormula({
  title: 'Pump power',
  summary: 'Estimates the hydraulic, shaft, and electrical power to pump a liquid.',
  about:
    'The power that reaches the liquid depends on flow, total head, and density. Total head is the lift plus friction losses and any pressure needed at the outlet. Dividing by pump efficiency gives the power at the shaft, and dividing again by motor efficiency gives what the supply provides. Small centrifugal pumps often run at 40 to 70% efficiency and large ones at 70 to 90%. Pick a motor with some margin above the shaft power.',
  tags: [
    'pump power',
    'pump sizing',
    'hydraulic power',
    'brake horsepower',
    'head',
    'flow rate',
    'fluid mechanics',
    'water pump',
    'how much power does a pump need',
  ],
  equation:
    'P hydraulic = ρ × g × Q × H\nP shaft = P hydraulic ÷ η pump\nP input = P shaft ÷ η motor',
  inputs: {
    flow: f.number({
      unit: 'm³/h',
      follows: {
        flowUnit: { lpm: { unit: 'L/min' }, lps: { unit: 'L/s' }, gpm: { unit: 'US gal/min' } },
      },
      label: 'Flow rate',
      min: 0.001,
      max: 1e7,
    }),
    flowUnit: f.choice({
      label: 'Flow unit',
      default: 'm3h',
      options: { m3h: 'm³/h', lpm: 'L/min', lps: 'L/s', gpm: 'US gal/min' },
    }),
    head: f.number({
      unit: 'm',
      follows: { headUnit: { ft: { unit: 'ft' } } },
      label: 'Total head',
      min: 0.01,
      max: 1e4,
    }),
    headUnit: f.choice({ label: 'Head unit', default: 'm', options: { m: 'Meters', ft: 'Feet' } }),
    efficiency: f.percent({ label: 'Pump efficiency', min: 1, max: 100, default: 70 }),
    motor: f.percent({ label: 'Motor efficiency', min: 1, max: 100, default: 90, advanced: true }),
    density: f.number({
      label: 'Liquid density',
      unit: 'kg/m³',
      min: 100,
      max: 20000,
      default: 1000,
      advanced: true,
    }),
  },
  outputs: {
    shaft: f.number({ label: 'Shaft power', unit: 'kW' }),
    shaftHp: f.number({ label: 'Shaft power in horsepower', unit: 'hp' }),
    hydraulic: f.number({ label: 'Hydraulic power', unit: 'kW' }),
    input: f.number({ label: 'Electrical input', unit: 'kW' }),
    overall: f.percent({ label: 'Wire-to-water efficiency', decimals: 1 }),
    pressure: f.number({ label: 'Pressure rise', unit: 'kPa', decimals: 1 }),
  },
  headline: { flowUnit: { gpm: 'shaftHp' } },
  compute: ({ flow, flowUnit, head, headUnit, efficiency, motor, density }) => {
    const h = headUnit === 'ft' ? head * 0.3048 : head;
    const dp = density * G * h;
    const hyd = (dp * flow * FLOW[flowUnit]) / 1000;
    const shaft = hyd / (efficiency / 100);
    return {
      shaft,
      shaftHp: (shaft * 1000) / HP,
      hydraulic: hyd,
      input: shaft / (motor / 100),
      overall: (efficiency * motor) / 100,
      pressure: dp / 1000,
    };
  },
  examples: [
    {
      title: '36 m³/h against 20 m',
      inputs: { flow: 36, head: 20 },
      outputs: { hydraulic: 1.96133, shaft: 2.8019, input: 3.11322222, overall: 63 },
    },
    {
      title: 'US units: 100 gpm at 100 ft',
      inputs: { flow: 100, flowUnit: 'gpm', head: 100, headUnit: 'ft', efficiency: 60 },
      // classic rule: water hp = gpm × ft / 3960
      outputs: { shaftHp: 4.20875421 },
      tolerance: 0.02,
    },
    {
      title: '600 L/min against 20 m',
      inputs: { flow: 600, flowUnit: 'lpm', head: 20 },
      outputs: { hydraulic: 1.96133 },
    },
    {
      title: '10 L/s against 20 m',
      inputs: { flow: 10, flowUnit: 'lps', head: 20 },
      outputs: { hydraulic: 1.96133 },
    },
  ],
});
