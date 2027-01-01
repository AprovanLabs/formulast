import { check, defineFormula, f } from 'formulast';

const YEAR = 8760;

export default defineFormula({
  title: 'Storage durability',
  summary:
    'Estimates the yearly chance of losing data kept as replicas or as erasure-coded fragments.',
  about:
    'Data survives until more copies or fragments fail than the scheme can spare before repair finishes. This uses a continuous-time Markov chain for one group: each surviving device fails independently at a constant rate, and a repair restores the whole group after an exponentially distributed time. The annual failure rate is the share of devices that fail in a year. Real losses are usually dominated by correlated failures, software bugs, and operator error, which the model leaves out, so treat the result as a way to compare schemes.',
  tags: [
    'durability',
    'erasure coding',
    'replication',
    'mttdl',
    'eleven nines',
    'reed-solomon',
    'object storage',
    'afr',
    'data loss probability',
  ],
  equation:
    'λ = −ln(1 − AFR) ÷ 8760 h, μ = 1 ÷ repair time\nWith i of n devices down: fail at (n − i)λ, repair all at μ\nloss per year = 1 − e^(−8760 ÷ MTTDL)\nnines = −log₁₀(loss per year)',
  sources: [
    {
      title:
        'Greenan, Plank, and Wylie, Mean Time to Meaningless: MTTDL, Markov Models, and Storage System Reliability (HotStorage 2010)',
      url: 'https://www.usenix.org/legacy/event/hotstorage10/tech/full_papers/Greenan.pdf',
    },
  ],
  caution: 'Independent-failure models overstate real durability. Keep a separate backup.',
  inputs: {
    scheme: f.choice({
      label: 'Protection',
      default: 'replicas',
      options: { replicas: 'Full replicas', erasure: 'Erasure coding' },
    }),
    copies: f.integer({
      label: 'Copies',
      min: 1,
      max: 10,
      default: 3,
      when: { scheme: 'replicas' },
    }),
    data: f.integer({
      label: 'Data fragments (k)',
      min: 1,
      max: 200,
      default: 6,
      when: { scheme: 'erasure' },
    }),
    parity: f.integer({
      label: 'Parity fragments (m)',
      min: 0,
      max: 20,
      default: 3,
      when: { scheme: 'erasure' },
    }),
    afr: f.percent({
      label: 'Annual failure rate per device',
      min: 0.01,
      max: 90,
      step: 0.5,
      default: 2,
    }),
    repair: f.number({ label: 'Mean repair time', unit: 'h', min: 0.1, max: 8760, default: 24 }),
    groups: f.integer({
      label: 'Independent groups',
      min: 1,
      max: 1e12,
      default: 1,
      advanced: true,
      help: 'Separate stripes or replica sets that share no devices.',
    }),
  },
  outputs: {
    loss: f.percent({ label: 'Chance of loss per year' }),
    nines: f.number({ label: 'Durability', unit: 'nines', decimals: 2 }),
    mttdl: f.number({ label: 'Mean time to data loss', unit: 'years' }),
    tolerated: f.integer({ label: 'Failures tolerated' }),
    overhead: f.number({ label: 'Storage overhead', unit: '×', decimals: 2 }),
    anyLoss: f.optional(f.percent({ label: 'Chance any group loses data per year' })),
    expected: f.optional(f.number({ label: 'Expected groups lost per year' })),
  },
  compute: (i) => {
    const k = i.scheme === 'replicas' ? 1 : i.data;
    const m = i.scheme === 'replicas' ? i.copies - 1 : i.parity;
    const n = k + m;
    const lambda = -Math.log1p(-i.afr / 100) / YEAR;
    const mu = 1 / i.repair;
    // Time to loss from state j is a + b·T₀. Walk back from the state just before loss.
    let a = 0;
    let b = 0;
    for (let j = m; j >= 1; j--) {
      const fail = (n - j) * lambda;
      const out = fail + mu;
      a = (1 + fail * a) / out;
      b = (mu + fail * b) / out;
    }
    // T₀ = 1/(nλ) + a + b·T₀. 1 − b is the chance that an episode ends in loss.
    let reach = 1;
    for (let j = 1; j <= m; j++) reach *= ((n - j) * lambda) / ((n - j) * lambda + mu);
    const hours = (1 / (n * lambda) + a) / reach;
    const yearly = YEAR / hours;
    const p = -Math.expm1(-yearly);
    check(
      p > 1e-100,
      'The modeled chance of loss is below 10⁻¹⁰⁰, far beyond what this model can meaningfully say.',
      'parity',
    );
    return {
      loss: p * 100,
      nines: -Math.log10(p),
      mttdl: hours / YEAR,
      tolerated: m,
      overhead: n / k,
      anyLoss: i.groups > 1 ? -Math.expm1(-yearly * i.groups) * 100 : null,
      expected: i.groups > 1 ? p * i.groups : null,
    };
  },
  examples: [
    {
      title: 'Three replicas',
      inputs: { copies: 3, afr: 2, repair: 24 },
      outputs: {
        loss: 3.712359356e-8,
        nines: 9.43034999,
        mttdl: 2693704741.42,
        tolerated: 2,
        overhead: 3,
      },
    },
    {
      title: 'Reed-Solomon 6+3',
      inputs: { scheme: 'erasure', data: 6, parity: 3, afr: 2, repair: 24 },
      outputs: { loss: 1.03423766e-9, overhead: 1.5, tolerated: 3 },
      tolerance: 1e-15,
    },
    {
      title: 'Reed-Solomon 10+4 with slow repair',
      inputs: { scheme: 'erasure', data: 10, parity: 4, afr: 4, repair: 72 },
      outputs: { loss: 1.21816177e-8, tolerated: 4 },
      tolerance: 1e-14,
    },
    {
      title: 'Mirrored pair',
      inputs: { copies: 2, afr: 5, repair: 10 },
      outputs: { loss: 0.000600578097 },
      tolerance: 1e-11,
    },
    {
      title: 'Single copy across 100 devices',
      inputs: { copies: 1, afr: 2, groups: 100 },
      outputs: { loss: 2, expected: 2, anyLoss: 86.73804 },
    },
  ],
});
