import { check, defineFormula, f } from 'formulast';
import { down, M, unitsInput, up } from '../_shared/measures';

export default defineFormula({
  title: 'Solar string size',
  summary:
    'Finds how many solar panels fit in a string and how many strings a controller or inverter accepts.',
  about:
    'Panel voltage rises in the cold, so the longest string is set by the open-circuit voltage on the coldest morning. Voltage falls in the heat, so the shortest string is set by the operating voltage on the hottest day, which must stay inside the MPPT range. Cells in full sun run about 25 to 35 °C hotter than the air. Datasheets often omit the coefficient for Vmp; the one for power is a common stand-in. An optional upper MPPT limit also keeps the cold operating voltage in range. Parallel strings must fit every limit you give for one input: panel Imp against the operating current limit, Isc times a design factor against the short-circuit limit, and the number of string connections. Give at least one current limit. The 125% factor allows for bright conditions.',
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
    'Voc cold = Voc × (1 + β × (T cold − 25 °C))\nmax panels = floor(max input voltage ÷ Voc cold)\nVmp hot = Vmp × (1 + γ × (T hot − 25 °C))\nmin panels = ceil(min MPPT voltage ÷ Vmp hot)\nwith a max MPPT voltage: max panels ≤ floor(max MPPT ÷ Vmp cold)\nstrings = least of floor(operating limit ÷ Imp), floor(short-circuit limit ÷ (Isc × factor)), and connections',
  sources: [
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
    imp: f.optional(
      f.number({
        label: 'Panel max power current (Imp)',
        unit: 'A',
        min: 0.1,
        max: 100,
        help: 'Optional. If left blank, Isc stands in for it, which is slightly cautious.',
      }),
    ),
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
    maxOperating: f.optional(
      f.number({
        label: 'Operating current limit',
        unit: 'A',
        min: 0.5,
        max: 1000,
        help: 'Maximum input or usable current for one MPPT input, compared with Imp. Give this, the short-circuit limit, or both.',
      }),
    ),
    maxShort: f.optional(
      f.number({
        label: 'Short-circuit current limit',
        unit: 'A',
        min: 0.5,
        max: 1000,
        help: 'Maximum short-circuit current for one MPPT input, compared with Isc times the design factor.',
      }),
    ),
    connections: f.optional(
      f.integer({
        label: 'String connections per input',
        min: 1,
        max: 1000,
        help: 'Optional. The most strings the maker allows on one MPPT input.',
      }),
    ),
    margin: f.percent({
      label: 'Short-circuit design factor',
      min: 100,
      max: 200,
      default: 125,
      help: 'Applies only to the short-circuit check. Use 100% only if the maker says to compare Isc directly with that limit.',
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
    limitedBy: f.text({ label: 'What limits the strings' }),
    operating: f.optional(
      f.number({ label: 'Operating current of all strings', unit: 'A', decimals: 1 }),
    ),
    current: f.optional(
      f.number({ label: 'Short-circuit design current, all strings', unit: 'A', decimals: 1 }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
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
    check(i.imp === null || i.imp <= i.isc, 'Imp can’t be higher than Isc.', 'imp');
    check(
      i.maxOperating !== null || i.maxShort !== null,
      'Enter the operating current limit, the short-circuit current limit, or both.',
      'maxOperating',
    );
    const amps = (i.isc * i.margin) / 100;
    const imp = i.imp ?? i.isc;
    const limits: [number, string][] = [];
    if (i.maxShort !== null) {
      const k = down(i.maxShort / amps);
      check(k >= 1, 'One string exceeds the short-circuit current limit.', 'maxShort');
      limits.push([k, 'Short-circuit current limit']);
    }
    if (i.maxOperating !== null) {
      const k = down(i.maxOperating / imp);
      check(k >= 1, 'One string exceeds the operating current limit.', 'maxOperating');
      limits.push([k, 'Operating current limit']);
    }
    if (i.connections !== null) limits.push([i.connections, 'String connections']);
    const n = Math.min(...limits.map((x) => x[0]));
    const notes: string[] = [];
    if (i.maxOperating === null)
      notes.push('No operating current limit was checked. Add it if the datasheet gives one.');
    else if (i.imp === null) notes.push('Isc was used in place of Imp.');
    if (i.maxShort === null)
      notes.push('No short-circuit current limit was checked. Add it if the datasheet gives one.');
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
      limitedBy: limits
        .filter((x) => x[0] === n)
        .map((x) => x[1])
        .join(', '),
      operating: i.maxOperating === null ? null : imp * n,
      current: i.maxShort === null ? null : amps * n,
      note: notes.length ? notes.join(' ') : null,
    };
  },
  examples: [
    {
      title: '600 V inverter in a cold climate',
      inputs: {
        voc: 39.88,
        vmp: 33.33,
        isc: 13.9,
        imp: 13.2,
        beta: -0.24,
        gamma: -0.29,
        cold: -21,
        hot: 60,
        vmax: 600,
        vmin: 180,
        maxOperating: 15,
        maxShort: 30,
        connections: 1,
      },
      outputs: {
        maxPanels: 13,
        minPanels: 7,
        strings: 1,
        total: 13,
        operating: 13.2,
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
        imp: 13.2,
        beta: -0.24,
        gamma: -0.29,
        cold: -21,
        hot: 60,
        vmax: 600,
        vmin: 180,
        vmppt: 480,
        maxOperating: 15,
        maxShort: 30,
        connections: 1,
      },
      outputs: { maxPanels: 12, minPanels: 7, strings: 1, stringVoc: 531.393 },
      tolerance: 0.001,
    },
    {
      title: 'Same array, operating limit only',
      inputs: {
        voc: 39.88,
        vmp: 33.33,
        isc: 13.9,
        imp: 13.2,
        beta: -0.24,
        gamma: -0.29,
        cold: -21,
        hot: 60,
        vmax: 600,
        vmin: 180,
        maxOperating: 15,
      },
      outputs: {
        strings: 1,
        total: 13,
        limitedBy: 'Operating current limit',
        current: null,
      },
    },
    {
      title: '1000 V commercial inverter',
      inputs: {
        voc: 39.88,
        vmp: 33.33,
        isc: 13.9,
        imp: 13.2,
        beta: -0.24,
        gamma: -0.29,
        cold: -12,
        hot: 61,
        vmax: 1000,
        vmin: 550,
        vmppt: 800,
        maxOperating: 20,
      },
      outputs: { maxPanels: 21, minPanels: 19, strings: 1, total: 21 },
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
        maxShort: 30,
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
    {
      title: 'Short-circuit limit binds first',
      inputs: {
        voc: 45,
        vmp: 37.5,
        isc: 11,
        imp: 10,
        vmax: 150,
        vmin: 60,
        maxOperating: 30,
        maxShort: 30,
      },
      // 30 ÷ 10 = 3; 30 ÷ 13.75 = 2
      outputs: { strings: 2, operating: 20, current: 27.5 },
    },
  ],
  refusals: [
    {
      inputs: { voc: 50, vmp: 40, isc: 13.9, vmax: 100, vmin: 70, maxShort: 30 },
      message: 'No string length',
    },
    {
      inputs: { voc: 45, vmp: 37.5, isc: 11, vmax: 150, vmin: 60 },
      message: 'current limit',
    },
    {
      inputs: { voc: 45, vmp: 37.5, isc: 11, imp: 10, vmax: 150, vmin: 60, maxOperating: 8 },
      message: 'operating current limit',
    },
  ],
});
