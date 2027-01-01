import { check, defineFormula, f } from 'formulast';
import { voltDb, voltRatio } from '../_shared/signal';

/** 0 dBu: the voltage that delivers 1 mW into 600 Ω. */
const DBU = Math.sqrt(0.6);

const level = (label: string, unit: string, min: number, max: number) =>
  f.optional(f.number({ label, unit, min, max }));

export default defineFormula({
  title: 'Audio level units',
  summary: 'Converts an audio signal level among dBu, dBV, and volts.',
  about:
    'Enter the level in any one unit. 0 dBu is √0.6 V, about 0.7746 V RMS, and 0 dBV is 1 V RMS, so the same signal reads 2.21 higher in dBu than in dBV. Professional gear usually runs at +4 dBu (1.228 V) and consumer gear at −10 dBV (0.316 V), a gap of 11.8 dB. All levels are RMS. Peak and peak-to-peak voltages assume a sine wave. The VU reading assumes a steady tone on a meter calibrated so that 0 VU is +4 dBu, and is shown only within the usual −20 to +3 scale. Digital full scale depends on the converter: +24 dBu at 0 dBFS puts +4 dBu at −20 dBFS (SMPTE practice), and +18 dBu puts 0 dBu at −18 dBFS (EBU R68). The default is +24 dBu.',
  tags: [
    'dbu to dbv',
    'dbu to volts',
    'dbv',
    'line level',
    'audio',
    'vu meter',
    'dbfs',
    'gain staging',
    'how many volts is +4 dbu',
  ],
  equation:
    'dBu = 20·log₁₀(V ÷ √0.6)\ndBV = 20·log₁₀(V ÷ 1)\nV peak = V RMS × √2\nV peak-to-peak = 2 × V peak\nVU = dBu − 4\ndBFS = dBu − full scale in dBu',
  sources: [
    { title: 'Line level (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Line_level' },
    {
      title: 'Decibel: voltage suffixes (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Decibel',
    },
    { title: 'VU meter (Wikipedia)', url: 'https://en.wikipedia.org/wiki/VU_meter' },
    { title: 'dBFS: analog levels (Wikipedia)', url: 'https://en.wikipedia.org/wiki/DBFS' },
  ],
  inputs: {
    dbu: level('dBu', 'dBu', -140, 60),
    dbv: level('dBV', 'dBV', -140, 60),
    volts: level('Volts RMS', 'V', 1e-7, 1000),
    millivolts: level('Millivolts RMS', 'mV', 1e-4, 1e6),
    fullScale: f.number({
      label: 'Analog level at 0 dBFS',
      unit: 'dBu',
      min: -20,
      max: 40,
      default: 24,
      advanced: true,
      help: 'From your converter’s specifications. +24 is common in the US and +18 in Europe.',
    }),
  },
  solve: { inputs: ['dbu', 'dbv', 'volts', 'millivolts'], count: 1 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Leading result' }),
    outVolts: f.number({ label: 'Voltage, RMS', unit: 'V' }),
    outDbu: f.number({ label: 'Level in dBu', unit: 'dBu', decimals: 2 }),
    outDbv: f.number({ label: 'Level in dBV', unit: 'dBV', decimals: 2 }),
    outMillivolts: f.number({ label: 'Voltage in millivolts, RMS', unit: 'mV' }),
    peak: f.number({ label: 'Peak voltage (sine)', unit: 'V' }),
    peakToPeak: f.number({ label: 'Peak-to-peak voltage (sine)', unit: 'V' }),
    vu: f.optional(f.number({ label: 'VU meter reading', unit: 'VU', decimals: 2 })),
    toConsumer: f.number({ label: 'Relative to −10 dBV', unit: 'dB', decimals: 2 }),
    dbfs: f.number({
      label: 'Digital level',
      unit: 'dBFS',
      decimals: 2,
      help: 'For the full-scale setting under More options, +24 dBu by default.',
    }),
    clipping: f.optional(f.text({ label: 'Converter' })),
  },
  compute: ({ dbu, dbv, volts, millivolts, fullScale }) => {
    check(
      [dbu, dbv, volts, millivolts].filter((v) => v !== null).length === 1,
      'Enter the level in exactly one unit.',
    );
    const v =
      dbu !== null
        ? DBU * voltRatio(dbu)
        : dbv !== null
          ? voltRatio(dbv)
          : (volts ?? millivolts! / 1000);
    const u = dbu ?? voltDb(v / DBU);
    const b = dbv ?? voltDb(v);
    const dbfs = u - fullScale;
    return {
      lead: dbu !== null || dbv !== null ? 'outVolts' : 'outDbu',
      outVolts: v,
      outDbu: u,
      outDbv: b,
      outMillivolts: v * 1000,
      peak: v * Math.SQRT2,
      peakToPeak: v * 2 * Math.SQRT2,
      vu: u - 4 >= -20 && u - 4 <= 3 ? u - 4 : null,
      toConsumer: b + 10,
      dbfs,
      clipping: dbfs > 1e-9 ? 'Above 0 dBFS, so the converter would clip' : null,
    };
  },
  examples: [
    {
      title: 'Professional line level, +4 dBu',
      inputs: {
        dbu: 4,
      },
      outputs: {
        outVolts: 1.227652988,
        outDbu: 4.0,
        outDbv: 1.781512504,
        outMillivolts: 1227.652988,
        peak: 1.736163505,
        peakToPeak: 3.472327011,
        vu: 1.776356839e-15,
        toConsumer: 11.7815125,
        dbfs: -20.0,
      },
    },
    {
      title: 'Consumer line level, −10 dBV',
      inputs: {
        dbv: -10,
      },
      outputs: {
        outVolts: 0.316227766,
        outDbu: -7.781512504,
        outDbv: -10.0,
        outMillivolts: 316.227766,
        peak: 0.4472135955,
        peakToPeak: 0.894427191,
        vu: -11.7815125,
        toConsumer: 0.0,
        dbfs: -31.7815125,
      },
    },
    {
      title: '2 V from a CD player',
      inputs: {
        volts: 2,
      },
      outputs: {
        outVolts: 2,
        outDbu: 8.239087409,
        outDbv: 6.020599913,
        outMillivolts: 2000,
        peak: 2.828427125,
        peakToPeak: 5.656854249,
        vu: null,
        toConsumer: 16.02059991,
        dbfs: -15.76091259,
      },
    },
    {
      title: 'Microphone output of 2 mV',
      inputs: {
        millivolts: 2,
      },
      outputs: {
        outVolts: 0.002,
        outDbu: -51.76091259,
        outDbv: -53.97940009,
        outMillivolts: 2.0,
        peak: 0.002828427125,
        peakToPeak: 0.005656854249,
        vu: null,
        toConsumer: -43.97940009,
        dbfs: -75.76091259,
      },
      tolerance: 1e-6,
    },
    {
      title: 'EBU alignment, 0 dBu',
      inputs: {
        dbu: 0,
        fullScale: 18,
      },
      outputs: {
        outVolts: 0.7745966692,
        outDbu: 0.0,
        outDbv: -2.218487496,
        outMillivolts: 774.5966692,
        peak: 1.095445115,
        peakToPeak: 2.19089023,
        vu: -4.0,
        toConsumer: 7.781512504,
        dbfs: -18.0,
      },
    },
  ],
  refusals: [
    { inputs: {}, message: 'exactly one' },
    { inputs: { dbu: 4, dbv: 0 }, message: 'exactly one' },
  ],
});
