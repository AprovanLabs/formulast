import { addDays, check, defineFormula, f } from 'formulast';
import { fromMetric, measure, systemInput, toMetric } from 'formulast/lib/units';

const who = { ana: 'Ana', ben: 'Ben' };

export default defineFormula({
  title: 'Duty rota',
  summary: 'Takes turns on duty and converts a walking distance.',
  about: 'A fixture for tests. It alternates duty between two people and converts a distance.',
  tags: ['rota', 'duty'],
  inputs: {
    start: f.date({ label: 'Start' }),
    units: systemInput(),
    walk: measure('Walk', 'km', 'mi', { min: 0, max: 100, default: 10 }),
    detour: measure('Detour', 'km', 'mi', { min: 0, max: 100, default: 5 }),
    people: f.table({
      label: 'People',
      min: 1,
      max: 5,
      columns: {
        person: f.choice({ label: 'Person', options: who }),
        zone: f.zone({ label: 'Zone' }),
        since: f.optional(f.datetime({ label: 'Since' })),
      },
    }),
  },
  outputs: {
    twice: measure('There and back', 'km', 'mi'),
    rota: f.table({
      label: 'Rota',
      columns: {
        day: f.date({ label: 'Day' }),
        person: f.choice({ label: 'Person', options: who }),
        task: f.text({ label: 'Task' }),
      },
    }),
  },
  chart: { type: 'calendar', table: 'rota', date: 'day', label: 'task', group: 'person' },
  compute: ({ start, units, walk, detour, people }) => {
    check(start < '9000-01-01', 'Pick an earlier start.', 'start');
    return {
      twice: fromMetric(2 * toMetric(walk + detour, units, 'km', 'mi'), units, 'km', 'mi'),
      rota: Array.from({ length: 10 }, (_, i) => ({
        day: addDays(start, i),
        person: people[i % people.length].person,
        task: i % 2 ? 'Evening round' : 'Morning round',
      })),
    };
  },
  examples: [
    {
      title: 'Pair',
      inputs: {
        start: '2027-03-08',
        people: [
          { person: 'ana', zone: 'Europe/London' },
          { person: 'ben', zone: 'Asia/Tokyo' },
        ],
      },
      outputs: { twice: 30 },
    },
    {
      title: 'Miles',
      inputs: {
        start: '2027-03-08',
        units: 'us',
        walk: 5,
        detour: 0,
        people: [{ person: 'ben', zone: 'UTC' }],
      },
      outputs: { twice: 10 },
    },
  ],
});
