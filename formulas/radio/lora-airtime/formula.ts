import { check, defineFormula, f } from 'formulast';

const BW = {
  b125: 125,
  b250: 250,
  b500: 500,
  b62: 62.5,
  b41: 41.7,
  b31: 31.25,
  b20: 20.8,
  b15: 15.6,
  b10: 10.4,
  b7: 7.8,
};

function airtime(
  sf: number,
  bw: number,
  cr: number,
  pl: number,
  pre: number,
  crc: boolean,
  implicit: boolean,
  de: string,
) {
  const ts = 2 ** sf / bw; // ms
  const low = de === 'on' || (de === 'auto' && ts > 16);
  const bits = 8 * pl - 4 * sf + 28 + 16 * +crc - 20 * +implicit;
  const n = 8 + Math.max(Math.ceil(bits / (4 * (sf - 2 * +low))) * (cr + 4), 0);
  return { ts, low, n, pre: (pre + 4.25) * ts, total: (pre + 4.25 + n) * ts };
}

export default defineFormula({
  title: 'LoRa airtime',
  summary:
    'Calculates how long a LoRa packet stays on air and how often it may be sent under a duty-cycle limit.',
  about:
    'Each step up in spreading factor roughly doubles airtime in exchange for range. This uses the formula in Semtech’s SX1276 datasheet for SF7 to SF12, with low data rate optimization switched on when a symbol lasts longer than 16 ms. LoRaWAN adds at least 13 bytes to your application payload. Duty-cycle limits depend on region and sub-band, such as 1 percent in much of the European 868 MHz band, and networks may set stricter limits of their own.',
  tags: [
    'lora time on air',
    'lorawan',
    'spreading factor',
    'duty cycle',
    'meshtastic',
    'toa',
    'how long is a lora packet',
  ],
  equation:
    'Tsym = 2^SF ÷ BW\npreamble = (n + 4.25) × Tsym\npayload symbols = 8 + max(ceil((8PL − 4SF + 28 + 16CRC − 20IH) ÷ (4(SF − 2DE))) × (CR + 4), 0)\nbit rate = SF × BW ÷ 2^SF × 4 ÷ (4 + CR)',
  sources: [
    { title: 'Semtech, SX1276/77/78/79 datasheet and AN1200.13 LoRa Modem Designer’s Guide' },
    {
      title: 'Semtech, LoRa Calculator',
      url: 'https://www.semtech.com/design-support/lora-calculator',
    },
  ],
  chart: {
    type: 'bar',
    table: 'bySf',
    x: 'factor',
    y: ['ms'],
    title: 'Airtime by spreading factor',
  },
  inputs: {
    payload: f.integer({ label: 'Payload', unit: 'bytes', min: 0, max: 255 }),
    lorawan: f.boolean({ label: 'Add 13-byte LoRaWAN overhead', default: false }),
    sf: f.integer({ label: 'Spreading factor', min: 7, max: 12, default: 7 }),
    bw: f.choice({
      label: 'Bandwidth',
      default: 'b125',
      options: {
        b125: '125 kHz',
        b250: '250 kHz',
        b500: '500 kHz',
        b62: '62.5 kHz',
        b41: '41.7 kHz',
        b31: '31.25 kHz',
        b20: '20.8 kHz',
        b15: '15.6 kHz',
        b10: '10.4 kHz',
        b7: '7.8 kHz',
      },
    }),
    cr: f.choice({
      label: 'Coding rate',
      default: 'cr5',
      options: { cr5: '4/5', cr6: '4/6', cr7: '4/7', cr8: '4/8' },
    }),
    duty: f.percent({ label: 'Duty-cycle limit', min: 0.01, max: 100, default: 1 }),
    preamble: f.integer({
      label: 'Preamble length',
      unit: 'symbols',
      min: 6,
      max: 65535,
      default: 8,
      advanced: true,
    }),
    crc: f.boolean({ label: 'CRC on', default: true, advanced: true }),
    implicit: f.boolean({ label: 'Implicit header', default: false, advanced: true }),
    de: f.choice({
      label: 'Low data rate optimization',
      default: 'auto',
      advanced: true,
      options: { auto: 'Automatic', on: 'On', off: 'Off' },
    }),
  },
  outputs: {
    airtime: f.number({ label: 'Time on air', unit: 'ms', decimals: 1 }),
    interval: f.number({
      label: 'Shortest interval between packets',
      unit: 's',
      decimals: 1,
      help: 'From the start of one packet to the start of the next.',
    }),
    perHour: f.number({ label: 'Packets per hour allowed', decimals: 1 }),
    rate: f.number({ label: 'Bit rate', unit: 'bit/s', decimals: 0 }),
    symbol: f.number({ label: 'Symbol time', unit: 'ms', decimals: 3 }),
    preambleTime: f.number({ label: 'Preamble time', unit: 'ms', decimals: 1 }),
    symbols: f.integer({ label: 'Payload symbols' }),
    optimized: f.text({ label: 'Low data rate optimization' }),
    bySf: f.table({
      label: 'By spreading factor',
      columns: {
        factor: f.text({ label: 'Spreading factor' }),
        ms: f.number({ label: 'Time on air', unit: 'ms', decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    const pl = i.payload + (i.lorawan ? 13 : 0);
    check(pl <= 255, 'With the LoRaWAN overhead the packet exceeds 255 bytes.', 'payload');
    const bw = BW[i.bw];
    const cr = +i.cr[2] - 4;
    const at = (sf: number) => airtime(sf, bw, cr, pl, i.preamble, i.crc, i.implicit, i.de);
    const r = at(i.sf);
    const interval = r.total / 1000 / (i.duty / 100);
    return {
      airtime: r.total,
      interval,
      perHour: 3600 / interval,
      rate: ((i.sf * bw * 1000) / 2 ** i.sf) * (4 / (4 + cr)),
      symbol: r.ts,
      preambleTime: r.pre,
      symbols: r.n,
      optimized: r.low ? 'On' : 'Off',
      bySf: [7, 8, 9, 10, 11, 12].map((sf) => ({ factor: `SF${sf}`, ms: at(sf).total })),
    };
  },
  examples: [
    {
      title: '20 bytes at SF7',
      inputs: { payload: 20 },
      outputs: { airtime: 56.576, symbols: 43, interval: 5.6576, rate: 5468.75 },
    },
    {
      title: '20 bytes at SF12',
      inputs: { payload: 20, sf: 12 },
      outputs: { airtime: 1318.912, optimized: 'On' },
    },
    {
      title: 'LoRaWAN uplink of 51 bytes at SF12',
      inputs: { payload: 51, lorawan: true, sf: 12 },
      outputs: { airtime: 2793.472 },
    },
    {
      title: '250 kHz, 4/8, implicit header, no CRC',
      inputs: {
        payload: 100,
        sf: 9,
        bw: 'b250',
        cr: 'cr8',
        implicit: true,
        crc: false,
        preamble: 12,
      },
      outputs: { airtime: 410.112 },
    },
  ],
});
