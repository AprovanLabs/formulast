import { check, defineFormula, f } from 'formulast';
import { duration, PLANNING } from '../_shared/flight';

export default defineFormula({
  title: 'Equal time point',
  summary:
    'Locates the point where continuing and turning back take equally long, and the point of no return.',
  about:
    'Before the equal time point, also called the critical point, it is quicker to return; after it, quicker to go on. Wind pushes it upwind. With a safe endurance, the time you can fly before touching reserves, you also get the point of no return, beyond which you can’t get home. For an engine failure, enter the reduced airspeed: you fly out normally and continue or return at the reduced speed. The point of no return assumes one fixed endurance, though fuel flow usually changes after a failure. One steady wind component is assumed along the whole route.',
  tags: [
    'critical point',
    'point of no return',
    'etp',
    'pet',
    'pnr',
    'point of safe return',
    'radius of action',
    'flight planning',
  ],
  equation:
    'O = TAS − headwind, H = TAS + headwind (after any failure)\nETP distance = D × H ÷ (O + H)\ntime from ETP to either end = D ÷ (O + H)\nN = normal TAS − headwind\nPNR distance = E × N × H ÷ (N + H)\ntime to PNR = E × H ÷ (N + H)',
  sources: [
    {
      title: 'CASA, ATPL(A) examination information book, section 4.2',
      url: 'https://www.casa.gov.au/air-transport-pilot-licence-examination-information-book-aeroplane',
    },
  ],
  caution: PLANNING,
  inputs: {
    distance: f.number({ label: 'Distance between airports', unit: 'nmi', min: 1, max: 15000 }),
    airspeed: f.number({ label: 'True airspeed', unit: 'kt', min: 20, max: 1500 }),
    headwind: f.number({
      label: 'Headwind outbound',
      unit: 'kt',
      min: -300,
      max: 300,
      default: 0,
      help: 'Negative for a tailwind.',
    }),
    reduced: f.optional(
      f.number({
        label: 'Airspeed after a failure',
        unit: 'kt',
        min: 20,
        max: 1500,
        help: 'Leave blank to use the same airspeed.',
      }),
    ),
    endurance: f.optional(
      f.number({
        label: 'Safe endurance',
        unit: 'h',
        min: 0.1,
        max: 50,
        help: 'Flying time before reserves. Treated as fixed, even after a failure.',
      }),
    ),
  },
  outputs: {
    etp: f.number({ label: 'Equal time point from departure', unit: 'nmi', decimals: 1 }),
    toEtp: f.text({ label: 'Time to reach it' }),
    either: f.text({ label: 'Time from there to either airport' }),
    eitherMinutes: f.number({
      label: 'Time to either airport in minutes',
      unit: 'min',
      decimals: 1,
    }),
    onward: f.number({ label: 'Ground speed onward', unit: 'kt', decimals: 0 }),
    home: f.number({ label: 'Ground speed home', unit: 'kt', decimals: 0 }),
    pnr: f.optional(
      f.number({ label: 'Point of no return from departure', unit: 'nmi', decimals: 1 }),
    ),
    toPnr: f.optional(f.text({ label: 'Time to point of no return' })),
  },
  compute: ({ distance, airspeed, headwind, reduced, endurance }) => {
    const v = reduced ?? airspeed;
    check(
      Math.abs(headwind) < Math.min(v, airspeed),
      'The wind must be slower than the airspeed.',
      'headwind',
    );
    const out = airspeed - headwind;
    const onward = v - headwind;
    const home = v + headwind;
    const etp = (distance * home) / (onward + home);
    const eitherMinutes = (distance / (onward + home)) * 60;
    const t = endurance === null ? null : (endurance * home) / (out + home);
    return {
      etp,
      toEtp: duration((etp / out) * 60),
      either: duration(eitherMinutes),
      eitherMinutes,
      onward,
      home,
      pnr: t === null ? null : t * out,
      toPnr: t === null ? null : duration(t * 60),
    };
  },
  examples: [
    {
      title: 'Headwind outbound',
      inputs: { distance: 600, airspeed: 150, headwind: 30, endurance: 5 },
      outputs: {
        etp: 360,
        pnr: 360,
        toPnr: '3 h 00 min',
        either: '2 h 00 min',
        toEtp: '3 h 00 min',
      },
    },
    {
      title: 'Long overwater leg',
      inputs: { distance: 1200, airspeed: 400, headwind: 50 },
      outputs: { etp: 675, toEtp: '1 h 56 min', eitherMinutes: 90, pnr: null },
    },
    {
      title: 'Tailwind outbound',
      inputs: { distance: 1000, airspeed: 240, headwind: -30, endurance: 6 },
      outputs: { pnr: 708.75, etp: 437.5 },
    },
    {
      title: 'After an engine failure',
      inputs: { distance: 800, airspeed: 300, headwind: 50, reduced: 200, endurance: 4 },
      outputs: { etp: 500, toEtp: '2 h 00 min', eitherMinutes: 120, pnr: 500, toPnr: '2 h 00 min' },
    },
    {
      title: 'Point of no return with a failure',
      inputs: { distance: 1500, airspeed: 250, headwind: 30, reduced: 180, endurance: 6 },
      outputs: { pnr: 644.6511628, toPnr: '2 h 56 min' },
    },
  ],
  refusals: [{ inputs: { distance: 100, airspeed: 80, headwind: 90 }, message: 'slower' }],
});
