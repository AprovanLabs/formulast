import { check, defineFormula, f } from 'formulast';
import { maybe, num, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Heat exchanger sizing',
  summary: 'Finds the log mean temperature difference and the area a heat exchanger needs.',
  about:
    'The LMTD method sizes an exchanger once all four end temperatures and the heat duty are known. For a boiling or condensing stream, give the same inlet and outlet temperature. Overall coefficients in W/m²·K run roughly 850 to 1,700 for water to water, 100 to 350 for water to oil, and 10 to 40 for gas to gas. Pure parallel and counter flow take a correction factor of 1; shell-and-tube and crossflow units need a smaller one from a chart. The method assumes steady flow, a constant coefficient, and no heat lost to the surroundings.',
  tags: [
    'lmtd',
    'heat exchanger',
    'log mean temperature difference',
    'counterflow',
    'heat transfer',
    'u value',
    'effectiveness',
    'how big a heat exchanger',
  ],
  equation:
    'counter flow: ΔT₁ = T hot in − T cold out, ΔT₂ = T hot out − T cold in\nparallel flow: ΔT₁ = T hot in − T cold in, ΔT₂ = T hot out − T cold out\nLMTD = (ΔT₁ − ΔT₂) ÷ ln(ΔT₁ ÷ ΔT₂)\nA = Q ÷ (U × F × LMTD)\nε = max(ΔT hot, ΔT cold) ÷ (T hot in − T cold in)',
  sources: [{ title: 'Incropera et al., Fundamentals of Heat and Mass Transfer, chapter 11' }],
  inputs: {
    flow: f.choice({
      label: 'Arrangement',
      options: { counter: 'Counter flow', parallel: 'Parallel flow' },
      default: 'counter',
    }),
    hotIn: num('Hot inlet', '°C', -270, 3000),
    hotOut: num('Hot outlet', '°C', -270, 3000),
    coldIn: num('Cold inlet', '°C', -270, 3000),
    coldOut: num('Cold outlet', '°C', -270, 3000),
    duty: opt('Heat duty', 'kW', 0.001, 1e8, { help: 'Optional. Adds UA and area.' }),
    coefficient: opt('Overall heat transfer coefficient U', 'W/m²·K', 0.1, 1e5, {
      help: 'Optional. Adds the area when a duty is given.',
    }),
    correction: num('LMTD correction factor F', '', 0.1, 1, {
      default: 1,
      step: 0.01,
      advanced: true,
    }),
  },
  outputs: {
    area: maybe('Required area', 'm²'),
    lmtd: out('Log mean temperature difference', 'K', { decimals: 2 }),
    corrected: maybe('Corrected mean difference', 'K', { decimals: 2 }),
    ua: maybe('Required UA', 'kW/K'),
    first: out('Difference at hot inlet end', 'K', { decimals: 2 }),
    second: out('Difference at hot outlet end', 'K', { decimals: 2 }),
    effectiveness: f.optional(f.percent({ label: 'Effectiveness', decimals: 1 })),
  },
  compute: ({ flow, hotIn, hotOut, coldIn, coldOut, duty, coefficient, correction }) => {
    check(hotOut <= hotIn, 'The hot stream can’t leave hotter than it entered.', 'hotOut');
    check(coldOut >= coldIn, 'The cold stream can’t leave colder than it entered.', 'coldOut');
    const counter = flow === 'counter';
    const first = hotIn - (counter ? coldOut : coldIn);
    const second = hotOut - (counter ? coldIn : coldOut);
    check(
      first > 0 && second > 0,
      counter
        ? 'The hot stream must stay warmer than the cold stream at both ends.'
        : 'In parallel flow the hot outlet must stay warmer than the cold outlet. Try counter flow.',
      counter ? 'coldOut' : 'hotOut',
    );
    const gap = first - second;
    const lmtd = Math.abs(gap) < 1e-9 * first ? first : gap / Math.log1p(gap / second);
    const mean = lmtd * correction;
    const ua = duty === null ? null : duty / mean;
    const change = Math.max(hotIn - hotOut, coldOut - coldIn);
    return {
      area: ua === null || coefficient === null ? null : (ua * 1000) / coefficient,
      lmtd,
      corrected: correction === 1 ? null : mean,
      ua,
      first,
      second,
      effectiveness: change > 0 ? (100 * change) / (hotIn - coldIn) : null,
    };
  },
  examples: [
    {
      title: 'Water-to-water counter flow',
      inputs: { hotIn: 90, hotOut: 60, coldIn: 20, coldOut: 50, duty: 250, coefficient: 1200 },
      outputs: { lmtd: 40, area: 5.20833333, effectiveness: 42.857142857 },
    },
    {
      title: 'Condensing steam heats water',
      inputs: { hotIn: 120, hotOut: 120, coldIn: 30, coldOut: 80, duty: 500, coefficient: 2500 },
      outputs: { lmtd: 61.6575866, area: 3.24372086 },
    },
    {
      title: 'Parallel flow oil cooler',
      inputs: { flow: 'parallel', hotIn: 100, hotOut: 60, coldIn: 30, coldOut: 40 },
      outputs: { lmtd: 39.91178, first: 70, second: 20 },
    },
    {
      title: 'Same cooler in counter flow, F = 0.9',
      inputs: { hotIn: 100, hotOut: 60, coldIn: 30, coldOut: 40, duty: 85.24, correction: 0.9 },
      outputs: { lmtd: 43.2808512, ua: 2.18829132 },
    },
  ],
  refusals: [
    {
      inputs: { flow: 'parallel', hotIn: 90, hotOut: 50, coldIn: 20, coldOut: 60 },
      message: 'counter flow',
    },
  ],
});
