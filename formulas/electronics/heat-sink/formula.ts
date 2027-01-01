import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Heat sink sizing',
  summary: 'Finds the thermal resistance a heat sink needs to keep a chip below its limit.',
  about:
    'Heat flows from the silicon junction to the case, through a pad or paste, and out through the heat sink. Each step has a thermal resistance in °C per watt. Subtract the first two from the total budget to get the highest rating the heat sink can have; lower is better. Take junction-to-case resistance from the datasheet. Thermal grease adds roughly 0.1 to 0.5 °C/W and insulating pads 0.5 to 2.',
  tags: [
    'heat sink',
    'heatsink',
    'thermal resistance',
    'junction temperature',
    'thermal design',
    'cooling',
    'power dissipation',
    'what heat sink do i need',
  ],
  equation:
    'θ total = (Tj max − Ta) ÷ P\nθ sink = θ total − θjc − θcs\nTj = Ta + P × (θjc + θcs + θ sink)',
  inputs: {
    power: f.number({ label: 'Power dissipated', unit: 'W', min: 0.01, max: 1e4 }),
    junction: f.number({
      label: 'Maximum junction temperature',
      unit: '°C',
      min: 0,
      max: 300,
      default: 125,
    }),
    ambient: f.number({
      label: 'Ambient temperature',
      unit: '°C',
      min: -60,
      max: 200,
      default: 40,
    }),
    jc: f.number({ label: 'Junction to case θjc', unit: '°C/W', min: 0, max: 500 }),
    cs: f.number({
      label: 'Case to sink θcs',
      unit: '°C/W',
      min: 0,
      max: 100,
      step: 0.1,
      default: 0.5,
    }),
    sink: f.optional(
      f.number({
        label: 'Your heat sink’s θsa',
        unit: '°C/W',
        min: 0.01,
        max: 500,
        help: 'Optional. Checks a heat sink you have in mind.',
      }),
    ),
  },
  outputs: {
    required: f.number({ label: 'Heat sink rating needed (at most)', unit: '°C/W', decimals: 2 }),
    budget: f.number({ label: 'Total thermal budget', unit: '°C/W', decimals: 2 }),
    caseTemp: f.number({ label: 'Case temperature at the limit', unit: '°C', decimals: 1 }),
    actual: f.optional(
      f.number({ label: 'Junction with your heat sink', unit: '°C', decimals: 1 }),
    ),
    maxPower: f.optional(
      f.number({ label: 'Most power with your heat sink', unit: 'W', decimals: 2 }),
    ),
  },
  compute: ({ power, junction, ambient, jc, cs, sink }) => {
    const rise = junction - ambient;
    check(rise > 0, 'The junction limit must be above the ambient temperature.', 'junction');
    const budget = rise / power;
    const required = budget - jc - cs;
    check(
      required > 0,
      'No heat sink is enough: the package and interface use the whole budget. Cut power or lower the ambient temperature.',
      'power',
    );
    return {
      required,
      budget,
      caseTemp: junction - power * jc,
      actual: sink === null ? null : ambient + power * (jc + cs + sink),
      maxPower: sink === null ? null : rise / (jc + cs + sink),
    };
  },
  examples: [
    {
      title: '10 W regulator',
      inputs: { power: 10, junction: 125, ambient: 40, jc: 1.5, cs: 0.5, sink: 5 },
      outputs: { budget: 8.5, required: 6.5, caseTemp: 110, actual: 110, maxPower: 12.1428571 },
    },
    {
      title: '50 W power stage',
      inputs: { power: 50, junction: 150, ambient: 50, jc: 0.5, cs: 0.2 },
      outputs: { required: 1.3, actual: null },
    },
  ],
  refusals: [{ inputs: { power: 100, jc: 2 }, message: 'No heat sink' }],
});
