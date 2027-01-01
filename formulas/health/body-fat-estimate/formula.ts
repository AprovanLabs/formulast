import { check, defineFormula, f } from 'formulast';
import {
  fromKg,
  massField,
  per,
  sexChoice,
  statureField,
  systemField,
  toCm,
  toKg,
} from '../_shared/fitness';

const BANDS = ['Essential fat', 'Athletes', 'Fitness', 'Average', 'Above average'];
const band = (p: number, male: boolean) => {
  const cuts = male ? [6, 14, 18, 25] : [14, 21, 25, 32];
  const i = cuts.findIndex((c) => p < c);
  return BANDS[i < 0 ? 4 : i];
};
const tape = (label: string, min: number, max: number, extra: object) =>
  f.number({ label, ...per('cm', 'in'), min, max, ...extra });

export default defineFormula({
  title: 'Body fat estimate',
  summary: 'Estimates body fat, lean mass, and fat-free mass index from tape measurements.',
  about:
    'The US Navy method estimates body density from height and a few circumferences. Measure the neck just below the larynx with the tape sloping slightly down at the front. Men measure the waist at the navel. Women measure at the narrowest point and add the hips at their widest. Individual results can be off by several percentage points, so the trend matters more than one reading. Fat-free mass index scales lean mass to height. The height-adjusted version was derived for men only. Categories follow the American Council on Exercise.',
  tags: [
    'body fat',
    'body fat percentage',
    'navy method',
    'ffmi',
    'fat free mass index',
    'lean body mass',
    'what is my body fat',
    'body composition',
    'tape measure',
    'lean mass',
  ],
  equation:
    'measurements in cm\nmen: density = 1.0324 − 0.19077 log₁₀(waist − neck) + 0.15456 log₁₀(height)\nwomen: density = 1.29579 − 0.35004 log₁₀(waist + hip − neck) + 0.22100 log₁₀(height)\nbody fat % = 495 ÷ density − 450\nFFMI = lean mass (kg) ÷ height (m)²\nadjusted FFMI (men) = FFMI + 6.3 × (1.8 − height in m)',
  sources: [
    {
      title:
        'Hodgdon and Beckett (1984), Prediction of percent body fat for U.S. Navy men and women from body circumferences and height, NHRC reports 84-11 and 84-29',
    },
    {
      title:
        'Kouri et al. (1995), Fat-free mass index in users and nonusers of anabolic-androgenic steroids',
      url: 'https://doi.org/10.1097/00042752-199510000-00003',
    },
  ],
  caution:
    'A rough estimate for adults from tape measurements. It is not a diagnosis. Talk to a doctor about concerns with body composition.',
  inputs: {
    units: systemField(),
    sex: sexChoice(),
    height: statureField(),
    weight: massField(),
    neck: tape('Neck', 8, 80, { help: 'Just below the larynx.' }),
    waist: tape('Waist', 16, 250, {
      help: 'At the navel for men, at the narrowest point for women.',
    }),
    hip: f.optional(
      tape('Hips', 20, 250, {
        when: { sex: 'female' },
        help: 'Around the widest part of the hips and buttocks.',
      }),
    ),
  },
  outputs: {
    bodyFat: f.percent({ label: 'Body fat', decimals: 1 }),
    category: f.text({ label: 'Category' }),
    fatMass: f.number({ label: 'Fat mass', ...per('kg', 'lb'), decimals: 1 }),
    leanMass: f.number({ label: 'Lean mass', ...per('kg', 'lb'), decimals: 1 }),
    ffmi: f.number({ label: 'Fat-free mass index', unit: 'kg/m²', decimals: 1 }),
    adjusted: f.optional(f.number({ label: 'Height-adjusted FFMI', unit: 'kg/m²', decimals: 1 })),
  },
  compute: ({ units, sex, height, weight, neck, waist, hip }) => {
    const k = units === 'metric' ? 1 : 2.54;
    const h = toCm(height, units);
    const kg = toKg(weight, units);
    const n = neck * k;
    const w = waist * k;
    const u = units === 'metric' ? 'cm' : 'inches';
    const range = (a: number, b: number) => `${Math.ceil(a / k)} to ${Math.floor(b / k)} ${u}`;
    check(n >= 22 && n <= 70, `Enter a neck measurement from ${range(22, 70)}.`, 'neck');
    check(w >= 45 && w <= 220, `Enter a waist measurement from ${range(45, 220)}.`, 'waist');
    const male = sex === 'male';
    let density: number;
    if (male) {
      check(w > n, 'The waist must be larger than the neck.', 'waist');
      density = 1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h);
    } else {
      check(hip !== null, 'Enter the hip measurement.', 'hip');
      const p = hip * k;
      check(p >= 60 && p <= 230, `Enter a hip measurement from ${range(60, 230)}.`, 'hip');
      density = 1.29579 - 0.35004 * Math.log10(w + p - n) + 0.221 * Math.log10(h);
    }
    const fat = 495 / density - 450;
    check(
      fat >= (male ? 2 : 8) && fat <= 70,
      'These measurements fall outside the range this method covers. Check them and the units.',
    );
    const lean = kg * (1 - fat / 100);
    const ffmi = lean / (h / 100) ** 2;
    return {
      bodyFat: fat,
      category: band(fat, male),
      fatMass: fromKg(kg - lean, units),
      leanMass: fromKg(lean, units),
      ffmi,
      adjusted: male ? ffmi + 6.3 * (1.8 - h / 100) : null,
    };
  },
  examples: [
    {
      title: 'Man, metric',
      inputs: { sex: 'male', height: 180, weight: 82, neck: 38, waist: 88 },
      outputs: {
        bodyFat: 18.36749515,
        leanMass: 66.93865398,
        ffmi: 20.66007839,
        adjusted: 20.66007839,
      },
    },
    {
      title: 'Woman, metric',
      inputs: { sex: 'female', height: 165, weight: 64, neck: 33, waist: 74, hip: 98 },
      outputs: { bodyFat: 27.93160425, fatMass: 17.87622672, ffmi: 16.94169818, adjusted: null },
    },
    {
      title: 'Man, imperial',
      inputs: {
        units: 'imperial',
        sex: 'male',
        height: 70.5,
        weight: 152,
        neck: 19.5,
        waist: 37.5,
      },
      outputs: { bodyFat: 15.3, category: 'Fitness', fatMass: 23.2, leanMass: 128.8 },
      tolerance: 0.2,
    },
    {
      title: 'Woman, imperial',
      inputs: {
        units: 'imperial',
        sex: 'female',
        height: 65,
        weight: 150,
        neck: 13,
        waist: 30,
        hip: 40,
      },
      outputs: { bodyFat: 30.77965581, leanMass: 103.8305163 },
    },
  ],
  refusals: [
    { inputs: { sex: 'female', height: 165, weight: 64, neck: 33, waist: 74 }, message: 'hip' },
  ],
});
