import { check, dayNumber, defineFormula, f, plural } from 'formulast';
import {
  clock12,
  clock24,
  dateOf,
  dayName,
  offsetField,
  offsetMinutes,
  readClock,
  split,
} from '../_shared/clock';
import { duration } from '../_shared/common';

export default defineFormula({
  title: 'Flight arrival time',
  summary: 'Works out the local arrival date and time of a flight across time zones.',
  about:
    'Give the departure in local time, the scheduled flight length, and the UTC offsets at both airports. Offsets are fixed, so choose the one in effect on the travel date, including daylight saving time. Add any layover to the duration to cover a connecting itinerary. Crossing the date line can put arrival two days later or on the day before departure.',
  tags: [
    'flight arrival',
    'arrival time',
    'flight time',
    'time zones',
    'jet lag',
    'date line',
    'travel',
    'layover',
    'when will my flight land',
  ],
  equation:
    'arrival (UTC) = departure − origin offset + duration\nlocal arrival = arrival (UTC) + destination offset',
  inputs: {
    departDate: f.date({ label: 'Departure date' }),
    departTime: f.text({
      label: 'Departure time',
      maxLength: 12,
      help: 'Local time, such as 18:45 or 6:45 pm.',
    }),
    from: offsetField('Origin time zone', false),
    to: offsetField('Destination time zone'),
    hours: f.integer({ label: 'Flight hours', unit: 'h', min: 0, max: 96 }),
    minutes: f.integer({ label: 'Flight minutes', unit: 'min', min: 0, max: 59, default: 0 }),
  },
  outputs: {
    arrival: f.text({ label: 'Local arrival' }),
    arrivalDate: f.date({ label: 'Arrival date' }),
    arrivalTime: f.text({ label: 'Arrival time (24-hour)' }),
    arrival12: f.text({ label: 'Arrival time (12-hour)' }),
    dayShift: f.text({ label: 'Compared with departure date' }),
    daysLater: f.integer({ label: 'Calendar days later' }),
    zoneChange: f.number({ label: 'Clock change', unit: 'h' }),
    length: f.text({ label: 'Flight duration' }),
    arrivalUtc: f.text({ label: 'Arrival in UTC' }),
  },
  compute: ({ departDate, departTime, from, to, hours, minutes }) => {
    const len = hours * 60 + minutes;
    check(len > 0, 'Enter a flight duration above zero.', 'hours');
    const d0 = dayNumber(departDate);
    const a = offsetMinutes(from);
    const b = offsetMinutes(to);
    const utc = d0 * 1440 + readClock(departTime, 'departTime') - a + len;
    const local = split(utc + b);
    const u = split(utc);
    const shift = local.day - d0;
    return {
      arrival: `${dayName(local.day).slice(0, 3)} ${clock24(local.minute)}`,
      arrivalDate: dateOf(local.day, 'departDate'),
      arrivalTime: clock24(local.minute),
      arrival12: clock12(local.minute),
      dayShift:
        shift === 0
          ? 'Same day'
          : shift === 1
            ? 'Next day'
            : shift === -1
              ? 'Previous day'
              : shift > 0
                ? `${plural(shift, 'day')} later`
                : `${plural(-shift, 'day')} earlier`,
      daysLater: shift,
      zoneChange: (b - a) / 60,
      length: duration(len),
      arrivalUtc: `${dateOf(u.day, 'departDate')} ${clock24(u.minute)}`,
    };
  },
  examples: [
    {
      title: 'Chicago to London overnight',
      inputs: {
        departDate: '2027-01-15',
        departTime: '18:30',
        from: 'UTC-06:00',
        to: 'UTC',
        hours: 7,
        minutes: 55,
      },
      outputs: {
        arrival: 'Sat 08:25',
        arrivalDate: '2027-01-16',
        dayShift: 'Next day',
        zoneChange: 6,
        arrivalUtc: '2027-01-16 08:25',
      },
    },
    {
      title: 'Tokyo to Honolulu across the date line',
      inputs: {
        departDate: '2027-03-01',
        departTime: '9:00 pm',
        from: 'UTC+09:00',
        to: 'UTC-10:00',
        hours: 7,
      },
      outputs: { arrivalDate: '2027-03-01', arrivalTime: '09:00', dayShift: 'Same day' },
    },
    {
      title: 'Arriving the day before',
      inputs: {
        departDate: '2027-03-01',
        departTime: '08:00',
        from: 'UTC+12:00',
        to: 'UTC-10:00',
        hours: 9,
      },
      outputs: {
        arrivalDate: '2027-02-28',
        arrivalTime: '19:00',
        arrival12: '7:00 PM',
        daysLater: -1,
      },
    },
    {
      title: 'Dubai to Kathmandu',
      inputs: {
        departDate: '2027-06-10',
        departTime: '22:10',
        from: 'UTC+04:00',
        to: 'UTC+05:45',
        hours: 4,
        minutes: 20,
      },
      outputs: { arrivalDate: '2027-06-11', arrivalTime: '04:15', zoneChange: 1.75 },
    },
  ],
  refusals: [
    {
      inputs: { departDate: '2027-01-15', departTime: 'noonish', from: 'UTC', to: 'UTC', hours: 2 },
      message: 'Write the time',
    },
  ],
});
