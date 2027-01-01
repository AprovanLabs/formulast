import { defineFormula, f } from 'formulast';
import { DIPOLE, gainFollow, gainUnit, lin, powerUnit, toDbm } from '../_shared/rf';

export default defineFormula({
  title: 'Effective radiated power',
  summary: 'Finds EIRP and ERP from transmitter power, feedline loss, and antenna gain.',
  about:
    'Effective isotropic radiated power (EIRP) is what a perfect point source would need to match your signal in its strongest direction. Effective radiated power (ERP) compares with a half-wave dipole instead and is 2.15 dB lower. Check which one a limit uses and whether your antenna’s gain is quoted in dBi or dBd. With a limit entered, the result also gives the most transmitter power allowed.',
  tags: [
    'eirp',
    'erp',
    'dbi to dbd',
    'antenna gain',
    'radiated power',
    'transmit power limit',
    'what is my eirp',
  ],
  equation: 'EIRP (dBm) = Ptx − losses + gain (dBi)\nERP = EIRP − 2.15 dB\ndBi = dBd + 2.15',
  sources: [{ title: 'ITU Radio Regulations, Article 1, definitions 1.161 and 1.162' }],
  inputs: {
    unit: powerUnit('w'),
    power: f.number({
      label: 'Transmitter power',
      unit: 'W',
      min: 0.000001,
      max: 1e7,
      follows: { unit: { dbm: { unit: 'dBm', min: -100, max: 120 } } },
    }),
    loss: f.number({
      label: 'Feedline and connector loss',
      unit: 'dB',
      min: 0,
      max: 60,
      default: 0,
    }),
    gainRef: gainUnit(),
    gain: f.number({ label: 'Antenna gain', unit: 'dBi', min: -30, max: 80, follows: gainFollow }),
    limit: f.optional(f.number({ label: 'EIRP limit', unit: 'dBm', min: -50, max: 120 })),
  },
  outputs: {
    eirpW: f.number({ label: 'EIRP', unit: 'W' }),
    eirp: f.number({ label: 'EIRP in dBm', unit: 'dBm', decimals: 2 }),
    erpW: f.number({ label: 'ERP', unit: 'W' }),
    erp: f.number({ label: 'ERP in dBm', unit: 'dBm', decimals: 2 }),
    atAntenna: f.number({ label: 'Power reaching the antenna', unit: 'W' }),
    lost: f.number({ label: 'Power lost in the feedline', unit: 'W' }),
    maxTx: f.optional(
      f.number({ label: 'Most transmitter power allowed', unit: 'dBm', decimals: 2 }),
    ),
    maxTxW: f.optional(f.number({ label: 'Most transmitter power in watts', unit: 'W' })),
    status: f.optional(f.text({ label: 'Against the limit' })),
  },
  compute: (i) => {
    const tx = toDbm(i.power, i.unit, 'power');
    const g = i.gain + (i.gainRef === 'dbd' ? DIPOLE : 0);
    const eirp = tx - i.loss + g;
    const w = (d: number) => lin(d - 30);
    const maxTx = i.limit === null ? null : i.limit - g + i.loss;
    return {
      eirpW: w(eirp),
      eirp,
      erpW: w(eirp - DIPOLE),
      erp: eirp - DIPOLE,
      atAntenna: w(tx - i.loss),
      lost: w(tx) - w(tx - i.loss),
      maxTx,
      maxTxW: maxTx === null ? null : w(maxTx),
      status:
        i.limit === null ? null : eirp <= i.limit + 1e-9 ? 'Within the limit' : 'Over the limit',
    };
  },
  examples: [
    {
      title: 'VHF base station',
      inputs: { power: 50, loss: 2, gainRef: 'dbd', gain: 6 },
      outputs: { erpW: 125.5943216, eirpW: 206.0487595, atAntenna: 31.54786722, lost: 18.45213278 },
    },
    {
      title: 'Wi-Fi against a 36 dBm limit',
      inputs: { unit: 'dbm', power: 24, loss: 1, gain: 9, limit: 36 },
      outputs: { eirp: 32, erp: 29.85, maxTx: 28, status: 'Within the limit' },
    },
    {
      title: 'Over the limit',
      inputs: { unit: 'dbm', power: 20, gain: 12, limit: 30 },
      outputs: { eirp: 32, maxTx: 18, status: 'Over the limit' },
    },
  ],
});
