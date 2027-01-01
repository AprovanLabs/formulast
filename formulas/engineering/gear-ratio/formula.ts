import { check, defineFormula, f, formatNumber, gcd } from 'formulast';
import { optional } from '../_shared/common';

export default defineFormula({
  title: 'Gear ratio',
  summary: 'Works out the ratio, output speed, and torque of one gear pair or a multi-stage train.',
  about:
    'The gear ratio is the driven gear’s teeth divided by the driving gear’s. Above 1 the output turns slower with more torque; below 1 it turns faster. Add a row for each stage of a compound gearbox. An idler gear between two others changes direction only, so leave it out. The same arithmetic covers chain sprockets.',
  tags: [
    'gear ratio',
    'gearbox',
    'transmission',
    'reduction',
    'sprocket',
    'teeth',
    'torque',
    'rpm',
    'drivetrain',
    'what is my gear ratio',
  ],
  equation:
    'ratio = ∏ (driven teeth ÷ driving teeth)\noutput speed = input speed ÷ ratio\noutput torque = input torque × ratio × efficiency',
  inputs: {
    stages: f.table({
      label: 'Gear stages',
      min: 1,
      max: 10,
      columns: {
        driver: f.integer({ label: 'Driving teeth', min: 4, max: 1000 }),
        driven: f.integer({ label: 'Driven teeth', min: 4, max: 1000 }),
      },
    }),
    speed: f.number({ label: 'Input speed', unit: 'rpm', min: 0, max: 1e6 }),
    torque: optional('Input torque', 'N·m', 0, 1e9),
    efficiency: f.percent({
      label: 'Efficiency per stage',
      min: 10,
      max: 100,
      default: 98,
      advanced: true,
    }),
  },
  outputs: {
    ratioText: f.text({ label: 'Gear ratio' }),
    ratio: f.number({ label: 'Overall ratio' }),
    outputSpeed: f.number({ label: 'Output speed', unit: 'rpm', decimals: 2 }),
    outputTorque: f.optional(f.number({ label: 'Output torque', unit: 'N·m', decimals: 2 })),
    effect: f.text({ label: 'Effect' }),
    each: f.table({
      label: 'Stage by stage',
      columns: {
        stage: f.integer({ label: 'Stage' }),
        teeth: f.text({ label: 'Teeth' }),
        stageRatio: f.number({ label: 'Ratio', decimals: 3 }),
        rpm: f.number({ label: 'Speed out', unit: 'rpm', decimals: 1 }),
      },
    }),
  },
  compute: ({ stages, speed, torque, efficiency }) => {
    let ratio = 1;
    const each = stages.map((s, i) => {
      const r = s.driven / s.driver;
      ratio *= r;
      return {
        stage: i + 1,
        teeth: `${s.driver} → ${s.driven}`,
        stageRatio: r,
        rpm: speed / ratio,
      };
    });
    check(
      ratio > 1e-6 && ratio < 1e9,
      'That overall ratio is beyond any practical gearbox.',
      'stages',
    );
    const n = (x: number) => formatNumber(Number(x.toPrecision(4)));
    let ratioText = ratio >= 1 ? `${n(ratio)} : 1` : `1 : ${n(1 / ratio)}`;
    if (stages.length === 1) {
      const { driver, driven } = stages[0];
      const g = gcd(driver, driven);
      if (driven / g <= 20 && driver / g <= 20 && driver / g !== 1 && driven / g !== 1)
        ratioText += ` (${driven / g}:${driver / g})`;
    }
    return {
      ratioText,
      ratio,
      outputSpeed: speed / ratio,
      outputTorque: torque === null ? null : torque * ratio * (efficiency / 100) ** stages.length,
      effect:
        ratio > 1
          ? 'Reduction: slower, more torque'
          : ratio < 1
            ? 'Overdrive: faster, less torque'
            : 'Direct drive',
      each,
    };
  },
  examples: [
    {
      title: 'Single 3:1 reduction',
      inputs: { stages: [{ driver: 20, driven: 60 }], speed: 1500, torque: 10 },
      outputs: { ratio: 3, ratioText: '3 : 1', outputSpeed: 500, outputTorque: 29.4 },
    },
    {
      title: 'Two-stage gearbox',
      inputs: {
        stages: [
          { driver: 15, driven: 45 },
          { driver: 12, driven: 48 },
        ],
        speed: 1800,
        torque: 5,
        efficiency: 100,
      },
      outputs: {
        ratio: 12,
        outputSpeed: 150,
        outputTorque: 60,
        each: [{ rpm: 600 }, { rpm: 150 }],
      },
    },
    {
      title: 'Bicycle chainring',
      inputs: { stages: [{ driver: 50, driven: 20 }], speed: 90 },
      outputs: { ratio: 0.4, ratioText: '1 : 2.5 (2:5)', outputSpeed: 225 },
    },
  ],
});
