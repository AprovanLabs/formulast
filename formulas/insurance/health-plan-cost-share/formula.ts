import { check, defineFormula, f, steps } from 'formulast';
import { amount, extra, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Health plan cost share',
  summary:
    'Splits a year of medical bills between you and your health plan across deductible, coinsurance, and cap.',
  about:
    'You pay covered bills in full until the deductible is met, then your coinsurance share until your spending reaches the out-of-pocket maximum. Enter the amounts the plan allows for in-network care. Flat copays you expect to pay count toward the maximum here but not toward the deductible. Premiums, out-of-network balance bills, and services the plan excludes fall outside the cap. Family plans with embedded deductibles need each person checked separately.',
  tags: [
    'out of pocket maximum',
    'coinsurance',
    'health insurance deductible',
    'medical bill',
    'oop max',
    'cost sharing',
    'how much will i pay',
    'health plan comparison',
  ],
  equation:
    'toward deductible = min(bills, deductible left)\ncoinsurance = (bills − that) × your share\nyou pay = min(copays + deductible + coinsurance, maximum left)',
  sources: [
    {
      title: 'HealthCare.gov glossary, Out-of-pocket maximum/limit',
      url: 'https://www.healthcare.gov/glossary/out-of-pocket-maximum-limit/',
    },
  ],
  caution:
    'An estimate for covered in-network care. Your plan documents and explanation of benefits decide the actual amounts.',
  inputs: {
    bills: amount(
      'Covered medical bills',
      'Allowed amounts subject to the deductible and coinsurance.',
    ),
    deductible: amount('Deductible'),
    coinsurance: f.percent({
      label: 'Your coinsurance share',
      help: 'Enter 20 if the plan pays 80%.',
      min: 0,
      max: 100,
    }),
    maximum: amount('Out-of-pocket maximum'),
    copays: extra('Copays', 'Flat fees for visits or prescriptions that bypass the deductible.'),
    metDeductible: f.money({
      label: 'Already paid toward deductible',
      min: 0,
      max: 1e12,
      default: 0,
      advanced: true,
    }),
    metMaximum: f.money({
      label: 'Already paid toward maximum',
      help: 'Including what went toward the deductible.',
      min: 0,
      max: 1e12,
      default: 0,
      advanced: true,
    }),
    premiums: extra('Premiums for the year'),
  },
  outputs: {
    youPay: money('You pay for care'),
    planPays: money('Plan pays'),
    toDeductible: money('Toward the deductible'),
    toCoinsurance: money('Coinsurance'),
    toCopays: f.optional(money('Copays paid')),
    totalCost: f.optional(money('Total cost with premiums')),
    planShare: f.optional(pct('Share paid by the plan')),
    capAt: f.optional(money('Bills at which you hit the maximum')),
    curve: f.table({
      label: 'Cost by size of bills',
      columns: { at: money('Medical bills'), you: money('You pay'), plan: money('Plan pays') },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'at',
    y: ['you', 'plan'],
    title: 'Who pays as bills grow',
  },
  compute: (i) => {
    check(
      i.maximum >= i.deductible,
      'The out-of-pocket maximum cannot be below the deductible.',
      'maximum',
    );
    const met = Math.max(i.metMaximum, i.metDeductible);
    const room = Math.max(0, i.maximum - met);
    const dedLeft = Math.max(0, i.deductible - i.metDeductible);
    const c = i.coinsurance / 100;
    const cop = Math.min(i.copays, room);
    const split = (b: number) => {
      const d = Math.min(b, dedLeft, room - cop);
      // Once the cap is reached inside the deductible, nothing further is owed.
      const co = Math.min(Math.max(0, b - dedLeft) * c, room - cop - d);
      return { d, co, you: d + co };
    };
    const s = split(i.bills);
    const left = room - cop;
    const capAt = left <= dedLeft ? left : c > 0 ? dedLeft + (left - dedLeft) / c : null;
    const end = Math.max(
      i.bills * 1.5,
      capAt !== null ? Math.min(capAt * 1.25, Math.max(i.bills * 4, dedLeft * 4, 1000)) : 0,
      dedLeft * 2,
      1000,
    );
    const xs = [
      ...new Set([
        ...steps(0, end, 21),
        ...[dedLeft, capAt ?? 0, i.bills].filter((x) => x > 0 && x < end),
      ]),
    ].sort((a, b) => a - b);
    const all = i.bills + i.copays;
    const you = s.you + cop;
    return {
      youPay: you,
      planPays: all - you,
      toDeductible: s.d,
      toCoinsurance: s.co,
      toCopays: i.copays > 0 ? cop : null,
      totalCost: i.premiums > 0 ? you + i.premiums : null,
      planShare: all > 0 ? ((all - you) / all) * 100 : null,
      capAt,
      curve: xs.map((at) => {
        const y = split(at).you;
        return { at, you: y, plan: at - y };
      }),
    };
  },
  examples: [
    {
      title: 'A $10,000 procedure',
      inputs: { bills: 10000, deductible: 2000, coinsurance: 20, maximum: 6000, premiums: 4800 },
      outputs: {
        youPay: 3600,
        planPays: 6400,
        toCoinsurance: 1600,
        totalCost: 8400,
        capAt: 22000,
        planShare: 64,
      },
    },
    {
      title: 'Reaching the maximum',
      inputs: { bills: 50000, deductible: 2000, coinsurance: 20, maximum: 6000, copays: 300 },
      outputs: { youPay: 6000, toCoinsurance: 3700, toCopays: 300, planPays: 44300, capAt: 20500 },
    },
    {
      title: 'Partway through the year',
      inputs: {
        bills: 3000,
        deductible: 1500,
        coinsurance: 30,
        maximum: 5000,
        metDeductible: 1000,
        metMaximum: 1200,
      },
      outputs: { toDeductible: 500, toCoinsurance: 750, youPay: 1250 },
    },
    {
      title: 'Plan pays everything after the deductible',
      inputs: { bills: 8000, deductible: 3000, coinsurance: 0, maximum: 3000 },
      outputs: { youPay: 3000, capAt: 3000 },
    },
  ],
  refusals: [
    {
      inputs: { bills: 100, deductible: 5000, coinsurance: 20, maximum: 4000 },
      message: 'cannot be below',
    },
  ],
});
