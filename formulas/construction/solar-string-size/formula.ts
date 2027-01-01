import { check, defineFormula, f } from 'formulast';
import { down, M, unitsInput, up } from '../_shared/measures';

export default defineFormula({
  title: 'Solar string size',
  summary:
    'Finds how many solar panels fit in a string and how many strings a controller or inverter accepts.',
  about:
    'Panel voltage rises in the cold, so the longest string is set by the open-circuit voltage on the coldest morning. Voltage falls in the heat, so the shortest string is set by the operating voltage on the hottest day, which must stay inside the MPPT range. Cells in full sun run about 25 to 35 °C hotter than the air. Datasheets often omit the coefficient for Vmp; the one for power is a common stand-in. An optional upper MPPT limit also keeps the cold operating voltage in range. Parallel strings are limited by the input’s current rating. The default 125% current factor follows common design practice for bright conditions.',
  tags: [
    'solar string sizing',
    'string sizing',
    'mppt',
    'solar panels',
    'charge controller',
    'open circuit voltage',
    'temperature coefficient',
    'photovoltaic',
    'how many panels in series',
  ],
  equation:
    'Voc cold = Voc × (1 + β × (T cold − 25 °C))\nmax panels = floor(max input voltage ÷ Voc cold)\nVmp hot = Vmp × (1 + γ × (T hot − 25 °C))\nmin panels = ceil(min MPPT voltage ÷ Vmp hot)\nwith a max MPPT voltage: max panels ≤ floor(max MPPT ÷ Vmp cold)\nstrings = floor(current limit ÷ (Isc × current factor))',
  sources: [
    {
      title: 'Penn State AE 868, String sizing',
      url: 'https://courses.ems.psu.edu/ae868/node/906',
    },
    {
      title: 'Avila Solar, String Sizing for Solar: 2 Worked Examples',
      url: 'https://avilasolar.com/string-sizing/',
    },
  ],
  caution:
    'Exceeding the voltage limit can destroy equipment and create a shock or fire hazard. Check the result against the manufacturer’s sizing tool and local electrical code.',
  inputs: {
    units: unitsInput('°C', '°F'),
    voc: f.number({ label: 'Panel open-circuit voltage (Voc)', unit: 'V', min: 1, max: 300 }),
    vmp: f.number({ label: 'Panel max power voltage (Vmp)', unit: 'V', min: 1, max: 300 }),
    isc: f.number({ label: 'Panel short-circuit current (Isc)', unit: 'A', min: 0.1, max: 100 }),
    beta: f.number({
      label: 'Temperature coefficient of Voc',
      unit: '%/°C',
      min: -1,
      max: 0,
      step: 0.01,
      default: -0.3,
    }),
    gamma: f.number({
      label: 'Temperature coefficient of Vmp',
      unit: '%/°C',
      min: -1,
      max: 0,
      step: 0.01,
      default: -0.38,
    }),
    cold: M.temp.def('Lowest expected temperature', -15, 5, -60, 40, { us: [-76, 104] }),
    hot: M.temp.def('Highest cell temperature', 70, 158, 20, 100, {
      us: [68, 212],
      help: 'Cell temperature, about 30 °C above the hottest air.',
      usHelp: 'Cell temperature, about 55 °F above the hottest air.',
    }),
    vmax: f.number({ label: 'Maximum input voltage', unit: 'V', min: 5, max: 2000 }),
    vmin: f.number({ label: 'Minimum MPPT voltage', unit: 'V', min: 1, max: 2000 }),
    vmppt: f.optional(
      f.number({
        label: 'Maximum MPPT voltage',
        unit: 'V',
        min: 5,
        max: 2000,
        help: 'Optional. Shortens strings so they stay in the tracking range when cold.',
      }),
    ),
    imax: f.number({
      label: 'Input current limit',
      unit: 'A',
      min: 0.5,
      max: 1000,
      help: 'For one MPPT input.',
    }),
    margin: f.percent({
      label: 'Current design factor',
      min: 100,
      max: 200,
      default: 125,
      help: 'Use 100% only if the maker says to compare Isc directly with this limit.',
    }),
  },
  outputs: {
    range: f.text({ label: 'Panels per string' }),
    maxPanels: f.integer({ label: 'Most panels in series' }),
    minPanels: f.integer({ label: 'Fewest panels in series' }),
    strings: f.integer({ label: 'Most strings in parallel' }),
    total: f.integer({ label: 'Most panels on this input' }),
    vocCold: f.number({ label: 'Voc per panel when cold', unit: 'V', decimals: 2 }),
    vmpHot: f.number({ label: 'Vmp per panel when hot', unit: 'V', decimals: 2 }),
    stringVoc: f.number({ label: 'Cold Voc of the longest string', unit: 'V', decimals: 1 }),
    stringVmp: f.number({ label: 'Hot Vmp of the shortest string', unit: 'V', decimals: 1 }),
    current: f.number({ label: 'Design current of all strings', unit: 'A', decimals: 1 }),
  },
  compute: (i) => {
    const u = i.units;
    check(i.vmp < i.voc, 'Vmp must be lower than Voc.', 'vmp');
    check(
      i.vmin < i.vmax,
      'The minimum MPPT voltage must be below the maximum input voltage.',
      'vmin',
    );
    const tc = M.temp.si(i.cold, u);
    const th = M.temp.si(i.hot, u);
    check(th > tc, 'The highest cell temperature must be above the lowest temperature.', 'hot');
    const vc = i.voc * (1 + (i.beta / 100) * (tc - 25));
    const vh = i.vmp * (1 + (i.gamma / 100) * (th - 25));
    let hi = down(i.vmax / vc);
    if (i.vmppt !== null) {
      check(i.vmppt > i.vmin, 'The maximum MPPT voltage must be above the minimum.', 'vmppt');
      hi = Math.min(hi, down(i.vmppt / (i.vmp * (1 + (i.gamma / 100) * (tc - 25)))));
    }
    const lo = Math.max(1, up(i.vmin / vh));
    check(hi >= 1, 'Even one panel exceeds the voltage limit in the cold.', 'vmax');
    check(
      lo <= hi,
      `No string length works: the MPPT range needs ${lo} panels but the voltage limit allows ${hi}.`,
    );
    const amps = (i.isc * i.margin) / 100;
    const n = down(i.imax / amps);
    check(n >= 1, 'One string exceeds the input current limit.', 'imax');
    return {
      range: lo === hi ? `${hi}` : `${lo} to ${hi}`,
      maxPanels: hi,
      minPanels: lo,
      strings: n,
      total: hi * n,
      vocCold: vc,
      vmpHot: vh,
      stringVoc: vc * hi,
      stringVmp: vh * lo,
      current: amps * n,
    };
  },
  examples: [
    {
      title: '600 V inverter in a cold climate',
      inputs: {
        voc: 39.88,
        vmp: 33.33,
        isc: 13.9,
        beta: -0.24,
        gamma: -0.29,
        cold: -21,
        hot: 60,
        vmax: 600,
        vmin: 180,
        imax: 30,
        margin: 100,
      },
      outputs: {
        maxPanels: 13,
        minPanels: 7,
        strings: 2,
        vocCold: 44.2828,
        vmpHot: 29.947,
        stringVoc: 575.6758,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Same array kept inside the MPPT range',
      inputs: {
        voc: 39.88,
        vmp: 33.33,
        isc: 13.9,
        beta: -0.24,
        gamma: -0.29,
        cold: -21,
        hot: 60,
        vmax: 600,
        vmin: 180,
        vmppt: 480,
        imax: 30,
        margin: 100,
      },
      outputs: { maxPanels: 12, minPanels: 7, stringVoc: 531.393 },
      tolerance: 0.001,
    },
    {
      title: '150 V charge controller',
      inputs: {
        units: 'imperial',
        voc: 45,
        vmp: 37.5,
        isc: 11,
        beta: -0.28,
        gamma: -0.35,
        cold: 14,
        hot: 158,
        vmax: 150,
        vmin: 60,
        imax: 30,
      },
      outputs: {
        range: '2 to 3',
        strings: 2,
        total: 6,
        vocCold: 49.41,
        stringVmp: 63.1875,
        current: 27.5,
      },
    },
  ],
  refusals: [
    {
      inputs: { voc: 50, vmp: 40, isc: 13.9, vmax: 100, vmin: 70, imax: 30 },
      message: 'No string length',
    },
  ],
});
