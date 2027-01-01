import { defineFormula, f } from 'formulast';
import {
  E_SERIES_SOURCE,
  impedanceInput,
  nearestStandard,
  voltDb,
  voltRatio,
} from '../_shared/signal';

export default defineFormula({
  title: 'L-pad attenuator',
  summary: 'Finds the two resistors that lower a speaker driver’s level and keep its impedance.',
  about:
    'An L-pad brings a louder driver, usually a tweeter, down to match the others. Wire the series resistor ahead of the driver and the shunt resistor across its terminals, between the crossover and the driver. The math treats the driver as a fixed resistance, so use its impedance near the crossover frequency, or add impedance compensation. The standard pair uses the nearest E24 values. Heat figures assume the power you enter reaches the pad as a steady signal. A tweeter gets only part of an amplifier’s output, roughly 15% above 3 kHz. Choose resistors rated above the heat shown, with a margin. An L-pad also lowers the damping of the driver, so it suits woofers poorly.',
  tags: [
    'l-pad',
    'lpad',
    'tweeter attenuation',
    'speaker',
    'crossover',
    'padding resistor',
    'driver sensitivity',
    'how to pad down a tweeter',
  ],
  equation:
    'k = 10^(−A ÷ 20)\nR series = Z × (1 − k)\nR shunt = Z × k ÷ (1 − k)\nP series = P × (1 − k)\nP shunt = P × k × (1 − k)\nP driver = P × k²',
  sources: [
    {
      title: 'Elliott Sound Products, Design of Passive Crossovers, sections 6 and 7',
      url: 'https://sound-au.com/lr-passive.htm',
    },
    {
      title: 'DIY Audio & Video, L-pad attenuator help',
      url: 'https://www.diyaudioandvideo.com/Calculator/DriverAttenuationLPadCircuit/Help/',
    },
    E_SERIES_SOURCE,
  ],
  inputs: {
    attenuation: f.number({
      label: 'Attenuation',
      unit: 'dB',
      min: 0.1,
      max: 40,
      help: 'How far to lower the level, as a positive number.',
    }),
    impedance: impedanceInput('Driver impedance', 'Ideally the impedance near the crossover.'),
    power: f.optional(
      f.number({
        label: 'Power reaching the pad',
        unit: 'W',
        min: 0.1,
        max: 10000,
        help: 'Optional. Shows the heat in each resistor.',
      }),
    ),
  },
  outputs: {
    series: f.number({ label: 'Series resistor', unit: 'Ω', decimals: 2 }),
    shunt: f.number({ label: 'Shunt resistor', unit: 'Ω', decimals: 2 }),
    seriesStd: f.number({ label: 'Nearest standard series resistor', unit: 'Ω' }),
    shuntStd: f.number({ label: 'Nearest standard shunt resistor', unit: 'Ω' }),
    actual: f.number({ label: 'Attenuation with standard pair', unit: 'dB', decimals: 2 }),
    load: f.number({ label: 'Impedance with standard pair', unit: 'Ω', decimals: 2 }),
    seriesHeat: f.optional(f.number({ label: 'Heat in series resistor', unit: 'W', decimals: 1 })),
    shuntHeat: f.optional(f.number({ label: 'Heat in shunt resistor', unit: 'W', decimals: 1 })),
    driverPower: f.optional(
      f.number({ label: 'Power reaching the driver', unit: 'W', decimals: 1 }),
    ),
    share: f.percent({ label: 'Share of power reaching the driver', decimals: 1 }),
  },
  compute: ({ attenuation, impedance: z, power }) => {
    const k = voltRatio(-attenuation);
    const series = z * (1 - k);
    const shunt = (z * k) / (1 - k);
    const seriesStd = nearestStandard(series, 'e24');
    const shuntStd = nearestStandard(shunt, 'e24');
    const both = (shuntStd * z) / (shuntStd + z);
    const load = seriesStd + both;
    const part = (x: number) => (power === null ? null : power * x);
    return {
      series,
      shunt,
      seriesStd,
      shuntStd,
      actual: -voltDb(both / load),
      load,
      seriesHeat: part(1 - k),
      shuntHeat: part(k * (1 - k)),
      driverPower: part(k * k),
      share: 100 * k * k,
    };
  },
  examples: [
    {
      title: 'Tweeter 4 dB too loud',
      inputs: {
        attenuation: 4,
        impedance: 8,
        power: 20,
      },
      outputs: {
        series: 2.952341244,
        shunt: 13.67771091,
        seriesStd: 3.0,
        shuntStd: 13.0,
        actual: 4.113662637,
        load: 7.952380952,
        share: 39.81071706,
        seriesHeat: 7.38085311,
        shuntHeat: 4.657003479,
        driverPower: 7.962143411,
      },
    },
    {
      title: 'Horn 6 dB above the midrange',
      inputs: {
        attenuation: 6,
        impedance: 8,
      },
      outputs: {
        series: 3.99,
        shunt: 8.04,
      },
      tolerance: 0.006,
    },
    {
      title: '3.5 dB on a 6 Ω driver',
      inputs: {
        attenuation: 3.5,
        impedance: 6,
      },
      outputs: {
        series: 1.989936495,
        shunt: 12.09102959,
        seriesStd: 2.0,
        shuntStd: 12.0,
        actual: 3.521825181,
        load: 6.0,
        share: 44.66835922,
        seriesHeat: null,
      },
    },
    {
      title: 'Deep cut on a 4 Ω compression driver',
      inputs: {
        attenuation: 12,
        impedance: 4,
        power: 50,
      },
      outputs: {
        series: 2.995245427,
        shunt: 1.341799324,
        seriesStd: 3.0,
        shuntStd: 1.3,
        actual: 12.16558223,
        load: 3.981132075,
        share: 6.309573445,
        seriesHeat: 37.44056784,
        shuntHeat: 9.404645435,
        driverPower: 3.154786722,
      },
    },
  ],
});
