import { defineFormula, f } from 'formulast';
import { P525, powerUnit, toDbm } from '../_shared/rf';

const loss = (label: string, help?: string) =>
  f.number({ label, unit: 'dB', min: 0, max: 100, default: 0, help });

export default defineFormula({
  title: 'RF link budget',
  summary: 'Adds up gains and losses along a radio path to find received power and fade margin.',
  about:
    'A link budget starts at the transmitter and follows the signal to the receiver. Path loss uses the free-space formula of ITU-R P.525, which assumes a clear line of sight with an unobstructed Fresnel zone. Add an allowance for foliage, walls, rain, or body loss. The fade margin is what remains above the receiver’s sensitivity. Fixed outdoor links are commonly designed with 10 to 30 dB of it.',
  tags: [
    'free space path loss',
    'fspl',
    'fade margin',
    'received signal strength',
    'rssi',
    'friis',
    'wireless range',
    'will my radio link work',
  ],
  equation:
    'FSPL (dB) = 32.4 + 20 log₁₀ f (MHz) + 20 log₁₀ d (km)\nEIRP = Ptx − transmit loss + transmit gain\nPrx = EIRP − FSPL − other loss + receive gain − receive loss\nmargin = Prx − sensitivity',
  sources: [P525],
  inputs: {
    freq: f.number({ label: 'Frequency', unit: 'MHz', min: 1, max: 300000 }),
    distance: f.number({ label: 'Distance', unit: 'km', min: 0.001, max: 1e6 }),
    unit: powerUnit('dbm'),
    power: f.number({
      label: 'Transmit power',
      unit: 'dBm',
      min: -100,
      max: 1e7,
      follows: { unit: { w: { unit: 'W', min: 0.000001 } } },
    }),
    txGain: f.number({
      label: 'Transmit antenna gain',
      unit: 'dBi',
      min: -30,
      max: 100,
      default: 0,
    }),
    rxGain: f.number({
      label: 'Receive antenna gain',
      unit: 'dBi',
      min: -30,
      max: 100,
      default: 0,
    }),
    sensitivity: f.number({ label: 'Receiver sensitivity', unit: 'dBm', min: -200, max: 0 }),
    txLoss: loss('Transmit cable loss'),
    rxLoss: loss('Receive cable loss'),
    other: loss('Other path loss', 'Foliage, walls, rain, polarization, or pointing.'),
  },
  outputs: {
    margin: f.number({ label: 'Fade margin', unit: 'dB', decimals: 1 }),
    received: f.number({ label: 'Received power', unit: 'dBm', decimals: 1 }),
    pathLoss: f.number({ label: 'Free-space path loss', unit: 'dB', decimals: 1 }),
    eirp: f.number({ label: 'EIRP', unit: 'dBm', decimals: 1 }),
    allowed: f.number({ label: 'Most path loss the link allows', unit: 'dB', decimals: 1 }),
    maxRange: f.optional(
      f.number({
        label: 'Range with zero margin',
        unit: 'km',
        decimals: 1,
        help: 'Free space plus the same fixed losses.',
      }),
    ),
    verdict: f.text({ label: 'Link' }),
  },
  compute: (i) => {
    const eirp = toDbm(i.power, i.unit, 'power') - i.txLoss + i.txGain;
    const base = 32.4 + 20 * Math.log10(i.freq);
    const pathLoss = base + 20 * Math.log10(i.distance);
    const allowed = eirp - i.other + i.rxGain - i.rxLoss - i.sensitivity;
    const margin = allowed - pathLoss;
    return {
      margin,
      received: i.sensitivity + margin,
      pathLoss,
      eirp,
      allowed,
      maxRange: allowed > base - 60 ? 10 ** ((allowed - base) / 20) : null,
      verdict: margin < 0 ? 'Doesn’t close' : margin < 10 ? 'Closes with little margin' : 'Closes',
    };
  },
  examples: [
    {
      title: '5.8 GHz point-to-point link',
      inputs: {
        freq: 5800,
        distance: 5,
        power: 20,
        txGain: 23,
        rxGain: 23,
        sensitivity: -80,
        txLoss: 1,
        rxLoss: 1,
      },
      outputs: {
        pathLoss: 121.64796,
        eirp: 42,
        received: -57.64795996,
        margin: 22.35204004,
        maxRange: 65.54989592,
      },
    },
    {
      title: '2 m handheld to a repeater',
      inputs: {
        freq: 146,
        distance: 30,
        unit: 'w',
        power: 5,
        txGain: 0,
        rxGain: 6,
        rxLoss: 2,
        other: 20,
        sensitivity: -119,
      },
      outputs: { eirp: 36.98970004, received: -84.23978217 },
    },
    {
      title: 'Out of range indoors',
      inputs: { freq: 2400, distance: 1, power: 15, other: 30, sensitivity: -80 },
      outputs: { margin: -35.00422483, verdict: 'Doesn’t close' },
    },
  ],
});
