import { check, defineFormula, f } from 'formulast';
import { maybe, num, opt, out } from '../_shared/fields';
import { inFeet, lengthUnit, SURVEY_CAUTION } from '../_shared/survey';

const res = (label: string) => out(label, 'm', { decimals: 3, follows: inFeet });
const cell = (label: string) => maybe(label, 'm', { decimals: 3, follows: inFeet });
const rod = (label: string) => opt(label, 'm', 0, 100, { follows: inFeet });

export default defineFormula({
  title: 'Differential leveling',
  summary: 'Reduces a level book to elevations and shares out the closure error.',
  about:
    'Enter rod readings in field order using the height-of-instrument method. The first row is the backsight on the starting benchmark. A row with both readings is a turning point, where the instrument moved; a row with only a foresight is an intermediate sight. When the run closes on a known elevation, the misclosure is the computed minus the known value, and it is taken out in equal steps per instrument setup. The arithmetic check confirms that backsights minus foresights equals the change in elevation.',
  tags: [
    'leveling',
    'levelling',
    'level loop',
    'differential leveling',
    'height of instrument',
    'backsight foresight',
    'benchmark',
    'surveying',
    'how to reduce a level book',
  ],
  equation:
    'HI = elevation + BS\nelevation = HI − FS\nΣBS − ΣFS = last elevation − first elevation\ncorrection after setup k = −misclosure × k ÷ n',
  sources: [
    { title: 'Ghilani and Wolf, Elementary Surveying, chapter on leveling' },
    {
      title: 'NOAA Manual NOS NGS 3, Geodetic Leveling',
      url: 'https://www.ngs.noaa.gov/PUBS_LIB/Geodeticleveling_nos_3.pdf',
    },
  ],
  caution: SURVEY_CAUTION,
  inputs: {
    unit: lengthUnit,
    start: num('Starting elevation', 'm', -1e4, 1e5, { follows: inFeet }),
    readings: f.table({
      label: 'Level book',
      min: 2,
      max: 150,
      help: 'Both readings on a row mark a turning point. A foresight alone is an intermediate sight.',
      columns: {
        point: f.text({ label: 'Point', maxLength: 20, default: '' }),
        bs: rod('Backsight'),
        fs: rod('Foresight'),
      },
    }),
    close: f.choice({
      label: 'Run ends',
      options: {
        loop: 'Back on the starting benchmark',
        known: 'On another known benchmark',
        open: 'Open, no check',
      },
      default: 'loop',
    }),
    end: opt('Known ending elevation', 'm', -1e4, 1e5, {
      follows: inFeet,
      when: { close: 'known' },
    }),
  },
  outputs: {
    misclosure: cell('Misclosure'),
    final: res('Computed ending elevation'),
    change: res('Change in elevation'),
    sumBs: res('Sum of backsights'),
    sumFs: res('Sum of foresights on turning points'),
    setups: f.integer({ label: 'Instrument setups' }),
    perSetup: maybe('Correction per setup', 'm', { decimals: 4, follows: inFeet }),
    book: f.table({
      label: 'Reduced levels',
      columns: {
        point: f.text({ label: 'Point' }),
        hi: cell('HI'),
        elev: res('Elevation'),
        adjusted: cell('Adjusted'),
      },
    }),
  },
  compute: ({ start, readings, close, end }) => {
    const last = readings.length - 1;
    check(
      readings[0].bs !== null && readings[0].fs === null,
      'The first row takes a backsight only.',
      'readings',
    );
    check(
      readings[last].fs !== null && readings[last].bs === null,
      'The last row takes a foresight only.',
      'readings',
    );
    check(close !== 'known' || end !== null, 'Enter the known ending elevation.', 'end');
    let hi = start + readings[0].bs!;
    let sumBs = readings[0].bs!;
    let sumFs = 0;
    let setup = 1;
    const name = (i: number) => readings[i].point.trim() || String(i + 1);
    const rows: { point: string; hi: number | null; elev: number; k: number }[] = [
      { point: name(0), hi, elev: start, k: 0 },
    ];
    for (let i = 1; i <= last; i++) {
      const { bs, fs } = readings[i];
      check(fs !== null, `Row ${i + 1} needs a foresight.`, 'readings');
      const elev = hi - fs;
      if (bs !== null || i === last) sumFs += fs;
      if (bs !== null) {
        hi = elev + bs;
        sumBs += bs;
        rows.push({ point: name(i), hi, elev, k: setup });
        setup++;
      } else rows.push({ point: name(i), hi: null, elev, k: setup });
    }
    const final = rows[last].elev;
    const target = close === 'loop' ? start : close === 'known' ? end : null;
    let mis = target === null ? null : final - target;
    if (mis !== null && Math.abs(mis) < 1e-9) mis = 0;
    const per = mis === null ? null : -mis / setup;
    return {
      misclosure: mis,
      final,
      change: final - start,
      sumBs,
      sumFs,
      setups: setup,
      perSetup: per === null ? null : per + 0,
      book: rows.map((r) => ({
        point: r.point,
        hi: r.hi,
        elev: r.elev,
        adjusted: per === null ? null : r.elev + per * r.k,
      })),
    };
  },
  examples: [
    {
      title: 'Loop over three setups',
      inputs: {
        start: 100,
        readings: [
          { point: 'BM 1', bs: 1.425 },
          { point: 'TP 1', bs: 1.862, fs: 0.934 },
          { point: 'Inlet', fs: 2.105 },
          { point: 'TP 2', bs: 1.118, fs: 1.547 },
          { point: 'BM 1', fs: 1.918 },
        ],
      },
      outputs: {
        misclosure: 0.006,
        final: 100.006,
        setups: 3,
        book: [
          { adjusted: 100 },
          { elev: 100.491, adjusted: 100.489 },
          { elev: 100.248, adjusted: 100.244 },
          { elev: 100.806, adjusted: 100.802 },
          { adjusted: 100 },
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Between two benchmarks in feet',
      inputs: {
        unit: 'ft',
        start: 532.18,
        close: 'known',
        end: 540.02,
        readings: [
          { point: 'BM A', bs: 6.42 },
          { point: 'TP 1', bs: 7.15, fs: 2.31 },
          { point: 'BM B', fs: 3.44 },
        ],
      },
      outputs: { misclosure: -0.02, final: 540, sumBs: 13.57, sumFs: 5.75 },
      tolerance: 1e-6,
    },
    {
      title: 'Open run',
      inputs: {
        start: 50,
        close: 'open',
        readings: [{ bs: 1.2 }, { fs: 0.8 }, { fs: 2.0 }],
      },
      outputs: { misclosure: null, final: 49.2, change: -0.8, setups: 1 },
      tolerance: 1e-6,
    },
  ],
  refusals: [{ inputs: { start: 10, readings: [{ fs: 1 }, { fs: 2 }] }, message: 'first row' }],
});
