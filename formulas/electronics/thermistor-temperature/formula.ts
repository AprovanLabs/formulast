import { check, defineFormula, f, solve } from 'formulast';

const K = 273.15;
const ohms = (label: string, extra: object) =>
  f.number({ label, unit: 'Ω', min: 1, max: 1e9, ...extra });
const deg = (label: string, extra: object) =>
  f.number({ label, unit: '°C', min: -100, max: 400, ...extra });

const fitMode = { model: 'fit' };
const shMode = { model: 'steinhart' };

export default defineFormula({
  title: 'Thermistor temperature',
  summary:
    'Converts the resistance of an NTC thermistor to temperature, or back, by the beta or Steinhart–Hart model.',
  about:
    'The resistance of an NTC thermistor falls steeply as it warms. The beta model needs only the nominal resistance and the B constant from the datasheet, and is good near the temperatures that constant was measured between. The three-coefficient Steinhart–Hart model stays accurate over a much wider range. If the datasheet gives only a resistance table, pick three well-spaced points from it to fit the coefficients. You can also enter the voltage from a divider with a fixed resistor to the supply and the thermistor to ground. Self-heating from the measuring current and part tolerances aren’t included, and PTC thermistors follow a different curve.',
  tags: [
    'thermistor',
    'ntc',
    'steinhart-hart',
    'beta constant',
    'b25/85',
    '10k thermistor',
    'temperature sensor',
    'resistance to temperature',
    'how to read a thermistor',
  ],
  equation:
    'beta: 1/T = 1/T₀ + ln(R/R₀) ÷ β\nSteinhart–Hart: 1/T = A + B ln R + C (ln R)³\nT in kelvin, R in ohms\ndivider: R = R fixed × V ÷ (V supply − V)',
  sources: [
    {
      title:
        'Steinhart and Hart, Calibration curves for thermistors, Deep-Sea Research 15(4), 1968',
    },
    {
      title: 'Stanford Research Systems, Thermistor Calculator',
      url: 'https://www.thinksrs.com/downloads/programs/therm%20calc/ntccalibrator/ntccalculator.html',
    },
  ],
  inputs: {
    find: f.choice({
      label: 'Convert',
      default: 'resistance',
      options: {
        resistance: 'Resistance to temperature',
        voltage: 'Divider voltage to temperature',
        temperature: 'Temperature to resistance',
      },
    }),
    resistance: f.optional(
      f.number({
        label: 'Measured resistance',
        unit: 'Ω',
        min: 0.1,
        max: 1e10,
        when: { find: 'resistance' },
      }),
    ),
    measured: f.optional(
      f.number({
        label: 'Voltage across the thermistor',
        unit: 'V',
        min: 0,
        max: 100,
        when: { find: 'voltage' },
      }),
    ),
    supply: f.number({
      label: 'Divider supply voltage',
      unit: 'V',
      min: 0.1,
      max: 100,
      default: 3.3,
      when: { find: 'voltage' },
    }),
    fixed: ohms('Fixed resistor', { default: 10000, when: { find: 'voltage' } }),
    given: f.optional(
      f.number({
        label: 'Temperature',
        unit: '°C',
        min: -100,
        max: 400,
        when: { find: 'temperature' },
      }),
    ),
    model: f.choice({
      label: 'Model',
      default: 'beta',
      options: {
        beta: 'Beta',
        steinhart: 'Steinhart–Hart coefficients',
        fit: 'Steinhart–Hart from three points',
      },
    }),
    nominal: ohms('Nominal resistance', { default: 10000, when: { model: 'beta' } }),
    beta: f.number({
      label: 'Beta constant',
      unit: 'K',
      min: 1000,
      max: 10000,
      default: 3950,
      when: { model: 'beta' },
    }),
    reference: deg('Reference temperature', { default: 25, when: { model: 'beta' } }),
    a: f.number({
      label: 'Coefficient A',
      min: -0.1,
      max: 0.1,
      default: 1.129148e-3,
      when: shMode,
      help: 'The defaults describe a typical 10 kΩ part. Use your own datasheet values.',
    }),
    b: f.number({ label: 'Coefficient B', min: -0.1, max: 0.1, default: 2.34125e-4, when: shMode }),
    c: f.number({
      label: 'Coefficient C',
      min: -0.01,
      max: 0.01,
      default: 8.76741e-8,
      when: shMode,
    }),
    t1: deg('Point 1 temperature', { default: 0, when: fitMode }),
    r1: ohms('Point 1 resistance', { default: 32650, when: fitMode }),
    t2: deg('Point 2 temperature', { default: 25, when: fitMode }),
    r2: ohms('Point 2 resistance', { default: 10000, when: fitMode }),
    t3: deg('Point 3 temperature', { default: 50, when: fitMode }),
    r3: ohms('Point 3 resistance', { default: 3603, when: fitMode }),
  },
  outputs: {
    celsius: f.number({ label: 'Temperature', unit: '°C', decimals: 2 }),
    result: f.number({ label: 'Resistance', unit: 'Ω' }),
    fahrenheit: f.number({ label: 'Temperature in °F', unit: '°F', decimals: 2 }),
    kelvin: f.number({ label: 'Temperature in kelvin', unit: 'K', decimals: 2 }),
    sensitivity: f.percent({ label: 'Resistance change per °C', decimals: 2 }),
    fitA: f.optional(f.number({ label: 'Fitted A', unit: '× 10⁻³' })),
    fitB: f.optional(f.number({ label: 'Fitted B', unit: '× 10⁻⁴' })),
    fitC: f.optional(f.number({ label: 'Fitted C', unit: '× 10⁻⁸' })),
    curve: f.table({
      label: 'Resistance curve',
      columns: {
        temp: f.number({ label: 'Temperature', unit: '°C', decimals: 0 }),
        ohms: f.number({ label: 'Resistance', unit: 'Ω' }),
      },
    }),
  },
  headline: { find: { temperature: 'result' } },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'temp',
    y: ['ohms'],
    title: 'Resistance against temperature',
    scale: 'log',
  },
  compute: (x) => {
    let A = x.a;
    let B = x.b;
    let C = x.c;
    if (x.model === 'beta') {
      B = 1 / x.beta;
      C = 0;
      A = 1 / (x.reference + K) - B * Math.log(x.nominal);
    } else if (x.model === 'fit') {
      const p = [
        [x.t1, x.r1],
        [x.t2, x.r2],
        [x.t3, x.r3],
      ].sort((u, v) => u[0] - v[0]);
      check(
        p[1][0] - p[0][0] >= 1 && p[2][0] - p[1][0] >= 1,
        'Use three temperatures at least 1 °C apart.',
        't2',
      );
      check(
        p[0][1] > p[1][1] && p[1][1] > p[2][1],
        'For an NTC thermistor, resistance must fall as temperature rises.',
        'r2',
      );
      const [l1, l2, l3] = p.map((q) => Math.log(q[1]));
      const [y1, y2, y3] = p.map((q) => 1 / (q[0] + K));
      const g2 = (y2 - y1) / (l2 - l1);
      const g3 = (y3 - y1) / (l3 - l1);
      C = (g3 - g2) / (l3 - l2) / (l1 + l2 + l3);
      B = g2 - C * (l1 * l1 + l1 * l2 + l2 * l2);
      A = y1 - (B + C * l1 * l1) * l1;
    }
    const inv = (l: number) => A + B * l + C * l * l * l;
    const slope = (l: number) => B + 3 * C * l * l;

    // Keep to the stretch of the curve where resistance falls with temperature.
    let lo = -10;
    let hi = 30;
    if (C !== 0) {
      const turn = -B / (3 * C);
      if (C > 0) {
        if (turn > 0) lo = Math.sqrt(turn);
      } else {
        check(turn > 0, 'These coefficients don’t describe an NTC thermistor.', 'b');
        hi = Math.min(hi, Math.sqrt(turn));
      }
    }
    check(
      slope(hi) >= 0 && inv(hi) > inv(lo),
      'These coefficients don’t describe an NTC thermistor.',
      'b',
    );
    const lnR = (t: number) => solve((l) => inv(l) - 1 / t, lo, hi);

    let l: number;
    let t: number;
    if (x.find === 'temperature') {
      check(x.given !== null, 'Enter a temperature.', 'given');
      t = x.given + K;
      const found = lnR(t);
      check(found !== null, 'The model gives no sensible resistance at that temperature.', 'given');
      l = found;
    } else {
      let r: number;
      if (x.find === 'voltage') {
        check(x.measured !== null, 'Enter the measured voltage.', 'measured');
        check(
          x.measured > 0 && x.measured < x.supply,
          'The measured voltage must be between zero and the supply voltage.',
          'measured',
        );
        r = (x.fixed * x.measured) / (x.supply - x.measured);
      } else {
        check(x.resistance !== null, 'Enter the measured resistance.', 'resistance');
        r = x.resistance;
      }
      l = Math.log(r);
      check(
        l >= lo && l <= hi && inv(l) > 0,
        'That resistance is outside the range of this model.',
      );
      t = 1 / inv(l);
      check(
        t - K >= -150 && t - K <= 600,
        'That works out beyond −150 to 600 °C. Check the resistance and the model values.',
      );
    }
    const celsius = t - K;
    const curve: { temp: number; ohms: number }[] = [];
    const start = Math.max(-100, Math.min(300, Math.round(celsius / 10) * 10 - 50));
    for (let i = 0; i <= 20; i++) {
      const temp = start + 5 * i;
      const v = lnR(temp + K);
      if (v !== null) curve.push({ temp, ohms: Math.exp(v) });
    }
    const fit = x.model === 'fit';
    return {
      celsius,
      result: Math.exp(l),
      fahrenheit: celsius * 1.8 + 32,
      kelvin: t,
      sensitivity: -100 / (slope(l) * t * t),
      fitA: fit ? A * 1e3 : null,
      fitB: fit ? B * 1e4 : null,
      fitC: fit ? C * 1e8 : null,
      curve,
    };
  },
  examples: [
    {
      title: '10 kΩ thermistor reading 5 kΩ',
      inputs: { resistance: 5000 },
      outputs: { celsius: 41.4602348, sensitivity: -3.99072133 },
    },
    {
      title: 'Divider reading 1.1 V',
      inputs: { find: 'voltage', measured: 1.1 },
      outputs: { result: 5000, celsius: 41.4602348 },
    },
    {
      title: '100 kΩ hotend thermistor at 100 °C',
      inputs: { find: 'temperature', given: 100, nominal: 100000 },
      outputs: { result: 6975.19773, fahrenheit: 212 },
    },
    {
      title: 'Steinhart–Hart at 3 kΩ',
      inputs: { model: 'steinhart', resistance: 3000 },
      outputs: { celsius: 54.8656293 },
    },
    {
      title: 'Steinhart–Hart resistance at 60 °C',
      inputs: { model: 'steinhart', find: 'temperature', given: 60 },
      outputs: { result: 2487.10688 },
    },
    {
      title: 'Fit from three table points',
      inputs: {
        model: 'fit',
        resistance: 3000,
        t1: 25,
        r1: 10000,
        t2: 45,
        r2: 4367,
        t3: 65,
        r3: 2082,
      },
      outputs: {
        celsius: 54.8641394,
        fitA: 1.1308014,
        fitB: 2.3384334,
        fitC: 8.88734247,
      },
    },
  ],
  refusals: [
    { inputs: { find: 'voltage', measured: 3.3 }, message: 'between zero' },
    { inputs: { model: 'fit', resistance: 5000, r3: 20000 }, message: 'must fall' },
  ],
});
