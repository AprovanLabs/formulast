import { check, defineFormula, f, refuse, round } from 'formulast';
import { need } from '../_shared/sea';

function seconds(s: string, who: string): number {
  const m = /^(?:(\d{1,4}):)?(\d{1,4}):(\d{2})$/.exec(s.trim());
  if (!m) return refuse(`Enter the elapsed time for ${who} as h:mm:ss or mm:ss.`, 'fleet');
  const [h, min, sec] = [+(m[1] ?? 0), +m[2], +m[3]];
  check(
    sec < 60 && (m[1] === undefined || min < 60),
    `Check the elapsed time for ${who}: minutes and seconds run to 59.`,
    'fleet',
  );
  const t = h * 3600 + min * 60 + sec;
  check(t > 0, `The elapsed time for ${who} must be above zero.`, 'fleet');
  return t;
}
const two = (n: number) => String(n).padStart(2, '0');
const hms = (t: number) => `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
const tod = { system: ['tod', 'orcTod'] };

export default defineFormula({
  title: 'Sailing corrected time',
  summary: 'Applies handicap ratings to elapsed times and ranks the finishers of a race.',
  about:
    'Time on distance subtracts a fixed allowance per mile. Time on time multiplies elapsed time by a factor, which suits unusually slow or fast races. For PHRF time on time, US Sailing suggests A = 650 and B = 480 in heavy air, 550 in average conditions, and 600 in light air. Corrected times are rounded to the nearest second, and equal times share a place. Your sailing instructions decide which method and constants apply.',
  tags: [
    'phrf',
    'handicap racing',
    'time on time',
    'time on distance',
    'irc tcc',
    'orc scoring',
    'portsmouth yardstick',
    'race results',
  ],
  equation:
    'PHRF time on distance: CT = ET − rating × miles\nORC time on distance: CT = ET − (rating − lowest rating) × miles\nPHRF time on time: CT = ET × A ÷ (B + rating)\nIRC or ORC time on time: CT = ET × factor\nPortsmouth: CT = ET × 1000 ÷ PN (RYA) or ET × 100 ÷ D-PN (US)',
  sources: [
    { title: 'US Sailing, PHRF', url: 'https://www.ussailing.org/competition/offshore/phrf/' },
    {
      title:
        'Nils Nordenstrøm, Fair racing between different types of boats on handicapping systems',
      url: 'https://www.sailing.org/tools/documents/Nilsdoc_chapter4-%5B959%5D.pdf',
    },
    { title: 'World Sailing, Racing Rules of Sailing, rule A3' },
  ],
  inputs: {
    system: f.choice({
      label: 'Scoring',
      default: 'tod',
      options: {
        tod: 'PHRF time on distance',
        tot: 'PHRF time on time',
        tcf: 'Time correction factor (IRC, ORC)',
        orcTod: 'ORC time on distance',
        rya: 'RYA Portsmouth number',
        dpn: 'US Portsmouth (D-PN)',
      },
    }),
    distance: f.optional(
      f.number({ label: 'Course length', unit: 'nmi', min: 0.1, max: 5000, when: tod }),
    ),
    fleet: f.table({
      label: 'Finishers',
      help: 'Rating in seconds per mile, as a time correction factor, or as a Portsmouth number.',
      min: 1,
      max: 100,
      columns: {
        boat: f.text({ label: 'Boat', maxLength: 40, default: 'Boat' }),
        rating: f.number({
          label: 'Rating',
          min: -300,
          max: 3000,
          help: 'Seconds per mile, a time correction factor, or a Portsmouth number.',
        }),
        elapsed: f.text({ label: 'Elapsed (h:mm:ss)', maxLength: 12 }),
      },
    }),
    a: f.number({ label: 'A factor', min: 300, max: 1000, default: 650, when: { system: 'tot' } }),
    b: f.number({
      label: 'B factor',
      min: 350,
      max: 900,
      default: 550,
      when: { system: 'tot' },
      help: '480 heavy air, 550 average, 600 light air.',
    }),
  },
  outputs: {
    winner: f.text({ label: 'Winner' }),
    winning: f.text({ label: 'Winning corrected time' }),
    margin: f.optional(f.text({ label: 'Margin over second' })),
    results: f.table({
      label: 'Results',
      columns: {
        place: f.integer({ label: 'Place' }),
        name: f.text({ label: 'Boat' }),
        corrected: f.text({ label: 'Corrected' }),
        behind: f.text({ label: 'Behind' }),
        sailed: f.text({ label: 'Elapsed' }),
        allowance: f.text({ label: 'Correction' }),
      },
    }),
  },
  compute: ({ system, distance, fleet, a, b }) => {
    const miles =
      system === 'tod' || system === 'orcTod' ? need(distance, 'distance', 'the course length') : 0;
    const low = Math.min(...fleet.map((r) => r.rating));
    const rows = fleet.map((r) => {
      const et = seconds(r.elapsed, r.boat);
      let ct: number;
      let allowance: string;
      if (system === 'tod' || system === 'orcTod') {
        const off = (r.rating - (system === 'orcTod' ? low : 0)) * miles;
        ct = et - off;
        allowance = `${off < 0 ? '+' : '−'}${hms(round(Math.abs(off)))}`;
      } else {
        if (system !== 'tot')
          check(r.rating > 0, `The rating for ${r.boat} must be above zero.`, 'fleet');
        if (system === 'tcf')
          check(
            r.rating < 5,
            `${r.rating} is too large for a time correction factor. Factors are near 1.`,
            'fleet',
          );
        const k =
          system === 'tot'
            ? a / (b + r.rating)
            : system === 'tcf'
              ? r.rating
              : (system === 'rya' ? 1000 : 100) / r.rating;
        ct = et * k;
        allowance = `× ${k.toFixed(4)}`;
      }
      const t = round(ct);
      check(
        t > 0,
        `The allowance for ${r.boat} is longer than its elapsed time. Check the rating and distance.`,
        'fleet',
      );
      return { name: r.boat, t, et, allowance };
    });
    rows.sort((x, y) => x.t - y.t);
    const top = rows[0].t;
    const places: number[] = [];
    rows.forEach((r, n) => {
      places.push(n > 0 && r.t === rows[n - 1].t ? places[n - 1] : n + 1);
    });
    const winners = rows.filter((r) => r.t === top).map((r) => r.name);
    return {
      winner:
        winners.length === 1
          ? winners[0]
          : `Tie: ${winners.slice(0, 3).join(', ')}${winners.length > 3 ? ` and ${winners.length - 3} more` : ''}`,
      winning: hms(top),
      margin: rows.length > 1 ? hms(rows[1].t - top) : null,
      results: rows.map((r, n) => ({
        place: places[n],
        name: r.name,
        corrected: hms(r.t),
        behind: hms(r.t - top),
        sailed: hms(r.et),
        allowance: r.allowance,
      })),
    };
  },
  examples: [
    {
      title: 'Club race on PHRF',
      inputs: {
        distance: 8,
        fleet: [
          { boat: 'Kestrel', rating: 90, elapsed: '1:32:10' },
          { boat: 'Bluefin', rating: 150, elapsed: '1:38:45' },
          { boat: 'Mistral', rating: 120, elapsed: '1:37:00' },
        ],
      },
      outputs: {
        winner: 'Bluefin',
        winning: '1:18:45',
        margin: '0:01:25',
        results: [
          { place: 1, corrected: '1:18:45' },
          { place: 2, name: 'Kestrel', corrected: '1:20:10' },
          { place: 3, corrected: '1:21:00' },
        ],
      },
    },
    {
      title: 'WindCheck time-on-time example',
      inputs: {
        system: 'tot',
        fleet: [
          { boat: 'Alpha', rating: 105, elapsed: '2:32:55' },
          { boat: 'Beta', rating: 148, elapsed: '2:43:23' },
        ],
      },
      outputs: { winner: 'Alpha', winning: '2:31:45', margin: '0:00:24' },
    },
    {
      title: 'IRC factors',
      inputs: {
        system: 'tcf',
        fleet: [
          { boat: 'Osprey', rating: 1.05, elapsed: '2:00:00' },
          { boat: 'Tern', rating: 0.98, elapsed: '2:08:00' },
        ],
      },
      outputs: { winner: 'Tern', winning: '2:05:26', margin: '0:00:34' },
    },
    {
      title: 'ORC time on distance',
      inputs: {
        system: 'orcTod',
        distance: 10,
        fleet: [
          { boat: 'One', rating: 600, elapsed: '1:40:00' },
          { boat: 'Two', rating: 660, elapsed: '1:51:00' },
        ],
      },
      outputs: { winner: 'One', winning: '1:40:00', margin: '0:01:00' },
    },
    {
      title: 'Dinghies on RYA Portsmouth',
      inputs: {
        system: 'rya',
        fleet: [
          { boat: 'Fast', rating: 1000, elapsed: '50:00' },
          { boat: 'Slow', rating: 1200, elapsed: '1:00:00' },
        ],
      },
      outputs: {
        winner: 'Tie: Fast, Slow',
        winning: '0:50:00',
        results: [{ place: 1 }, { place: 1 }],
      },
    },
    {
      title: 'One boat on US Portsmouth',
      inputs: { system: 'dpn', fleet: [{ boat: 'Solo', rating: 90, elapsed: '45:00' }] },
      outputs: { winning: '0:50:00', margin: null },
    },
  ],
  refusals: [
    { inputs: { distance: 5, fleet: [{ rating: 100, elapsed: 'soon' }] }, message: 'h:mm:ss' },
  ],
});
