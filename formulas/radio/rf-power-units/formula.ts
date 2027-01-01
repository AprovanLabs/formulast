import { check, defineFormula, f } from 'formulast';
import { db, lin, si } from '../_shared/rf';

const opt = (label: string, unit: string, min: number, max: number) =>
  f.optional(f.number({ label, unit, min, max }));

export default defineFormula({
  title: 'RF power units',
  summary:
    'Converts a signal level among dBm, dBW, watts, and the voltage across a known impedance.',
  about:
    'Enter the level in any one unit. dBm is relative to 1 milliwatt and dBW to 1 watt, so the two differ by 30 dB. Voltages are RMS across the stated impedance, 50 Ω for most radio work and 75 Ω for television. dBµV is relative to 1 microvolt. The S-meter reading follows the IARU Region 1 convention of S9 at −73 dBm below 30 MHz and −93 dBm above, with 6 dB per S unit. Many real meters deviate from it.',
  tags: [
    'dbm to watts',
    'watts to dbm',
    'dbw',
    'dbuv',
    'microvolts to dbm',
    's meter',
    's9',
    'milliwatts',
  ],
  equation:
    'dBm = 10 log₁₀(mW) = dBW + 30\nV = √(P × R)\ndBµV = 20 log₁₀(µV) = dBm + 90 + 10 log₁₀ R\nV peak-to-peak = 2√2 × V RMS',
  sources: [{ title: 'IARU Region 1, Technical Recommendation R.1: S-meter readings' }],
  solve: { inputs: ['dbm', 'watts', 'milliwatts', 'dbw', 'microvolts', 'dbuv'], count: 1 },
  headline: 'lead',
  inputs: {
    dbm: opt('Power in dBm', 'dBm', -200, 120),
    watts: opt('Watts', 'W', 1e-20, 1e9),
    milliwatts: opt('Milliwatts', 'mW', 1e-17, 1e12),
    dbw: opt('Power in dBW', 'dBW', -230, 90),
    microvolts: opt('Microvolts RMS', 'µV', 0.001, 1e10),
    dbuv: opt('Voltage in dBµV', 'dBµV', -60, 200),
    z: f.number({ label: 'Impedance', unit: 'Ω', min: 1, max: 10000, default: 50 }),
    band: f.choice({
      label: 'S-meter scale',
      default: 'hf',
      advanced: true,
      options: { hf: 'Below 30 MHz', vhf: 'Above 30 MHz' },
    }),
  },
  outputs: {
    lead: f.text({ label: 'Leading result' }),
    level: f.number({ label: 'Level in dBm', unit: 'dBm', decimals: 2 }),
    power: f.text({ label: 'Power' }),
    w: f.number({ label: 'Watts', unit: 'W' }),
    mw: f.number({ label: 'Milliwatts', unit: 'mW' }),
    levelW: f.number({ label: 'Level in dBW', unit: 'dBW', decimals: 2 }),
    voltage: f.text({ label: 'RMS voltage' }),
    uv: f.number({ label: 'Microvolts RMS', unit: 'µV' }),
    levelUv: f.number({ label: 'Level in dBµV', unit: 'dBµV', decimals: 2 }),
    vpp: f.text({ label: 'Peak-to-peak voltage' }),
    sMeter: f.optional(f.text({ label: 'S-meter reading' })),
  },
  compute: (i) => {
    const given = [i.dbm, i.watts, i.milliwatts, i.dbw, i.microvolts, i.dbuv].filter(
      (v) => v !== null,
    );
    check(given.length === 1, 'Enter the level in exactly one unit.');
    const fromV = (v: number) => db((v * v) / i.z) + 30;
    const level =
      i.dbm ??
      (i.watts !== null
        ? db(i.watts) + 30
        : i.milliwatts !== null
          ? db(i.milliwatts)
          : i.dbw !== null
            ? i.dbw + 30
            : i.microvolts !== null
              ? fromV(i.microvolts / 1e6)
              : fromV(10 ** (i.dbuv! / 20) / 1e6));
    const w = lin(level - 30);
    const v = Math.sqrt(w * i.z);
    const over = level - (i.band === 'hf' ? -73 : -93);
    const s = 9 + over / 6;
    return {
      lead: i.dbm !== null ? 'power' : 'level',
      level,
      power: si(w, 'W'),
      w,
      mw: w * 1000,
      levelW: level - 30,
      voltage: si(v, 'V'),
      uv: v * 1e6,
      levelUv: 20 * Math.log10(v * 1e6),
      vpp: si(v * 2 * Math.SQRT2, 'V'),
      sMeter:
        level > -13 || s < 0.5
          ? null
          : over >= 0.5
            ? `S9 + ${Math.round(over)} dB`
            : `S${Math.round(s)}`,
    };
  },
  examples: [
    {
      title: '1 watt transmitter',
      inputs: { dbm: 30 },
      outputs: {
        lead: 'power',
        power: '1 W',
        w: 1,
        levelW: 0,
        levelUv: 136.98970004,
        voltage: '7.07 V',
      },
    },
    {
      title: '100 W in watts',
      inputs: { watts: 100 },
      outputs: { lead: 'level', level: 50, mw: 100000 },
    },
    {
      title: 'S9 on HF',
      inputs: { microvolts: 50 },
      outputs: { level: -73.01029996, sMeter: 'S9' },
    },
    {
      title: '0 dBm in milliwatts',
      inputs: { milliwatts: 1 },
      outputs: { level: 0, levelUv: 106.98970004 },
    },
    {
      title: 'Cable TV level in 75 Ω',
      inputs: { dbuv: 60, z: 75 },
      outputs: { level: -48.75061263, uv: 1000 },
    },
    {
      title: 'Weak VHF signal',
      inputs: { dbw: -135, band: 'vhf' },
      outputs: { level: -105, sMeter: 'S7' },
    },
  ],
});
