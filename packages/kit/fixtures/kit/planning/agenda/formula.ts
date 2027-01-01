import { addSeconds, check, defineFormula, f } from 'formulast';
import { ics } from 'formulast/lib/clock';
import { convertZone, TZ_SOURCE } from 'formulast/lib/zones';

export default defineFormula({
  title: 'Agenda across zones',
  summary: 'Lays out agenda items one after another in another time zone.',
  about: 'A fixture for tests. It chains agenda items and converts them between time zones.',
  tags: ['agenda', 'zones'],
  sources: [TZ_SOURCE],
  inputs: {
    start: f.datetime({ label: 'Start' }),
    from: f.zone({ label: 'From zone', default: 'America/Chicago' }),
    to: f.zone({ label: 'To zone', default: 'Europe/Paris' }),
    gap: f.duration({ label: 'Break', min: 0, max: 7200, default: 600 }),
    cutoff: f.time({ label: 'Cutoff', default: '18:00' }),
    items: f.table({
      label: 'Items',
      min: 1,
      max: 30,
      columns: {
        topic: f.text({ label: 'Topic', maxLength: 60 }),
        length: f.duration({ label: 'Length', min: 60, max: 14400 }),
        owner: f.choice({ label: 'Owner', options: { ana: 'Ana', ben: 'Ben' }, default: 'ana' }),
      },
    }),
  },
  outputs: {
    finish: f.datetime({ label: 'Finish' }),
    total: f.duration({ label: 'Total time' }),
    plan: f.table({
      label: 'Plan',
      columns: {
        topic: f.text({ label: 'Topic' }),
        owner: f.choice({ label: 'Owner', options: { ana: 'Ana', ben: 'Ben' } }),
        begins: f.datetime({ label: 'Begins' }),
        ends: f.datetime({ label: 'Ends' }),
      },
    }),
    limit: f.hidden(f.datetime({ label: 'Limit' })),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics' }),
  },
  chart: {
    type: 'timeline',
    table: 'plan',
    label: 'topic',
    start: 'begins',
    end: 'ends',
    lane: 'owner',
    group: 'owner',
    lines: [{ x: 'limit', label: 'Cutoff' }],
  },
  compute: ({ start, from, to, gap, cutoff, items }) => {
    check(
      items.every((i) => i.topic.trim()),
      'Name every topic.',
      'items',
    );
    let at = convertZone(start, from, to, 'start');
    const limit = `${at.slice(0, 10)}T${cutoff}`;
    const plan = items.map((i) => {
      const row = { topic: i.topic, owner: i.owner, begins: at, ends: addSeconds(at, i.length) };
      at = addSeconds(row.ends, gap);
      return row;
    });
    return {
      finish: plan[plan.length - 1].ends,
      total: items.reduce((t, i) => t + i.length, 0),
      plan,
      limit,
      calendar: ics(
        plan.map((p) => ({ title: p.topic, start: p.begins, end: p.ends })),
        { zone: to },
      ),
    };
  },
  checks: {
    'Items never overlap': (o) => o.plan.every((p, i) => !i || p.begins >= o.plan[i - 1].ends),
  },
  examples: [
    {
      title: 'Morning',
      inputs: {
        start: '2027-03-01T08:00',
        items: [
          { topic: 'Welcome', length: 1800, owner: 'ana' },
          { topic: 'Demo', length: 3600, owner: 'ben' },
          { topic: 'Questions', length: 2700, owner: 'ana' },
        ],
      },
      outputs: { finish: '2027-03-01T17:35', total: 8100 },
    },
    {
      title: 'One item',
      inputs: {
        start: '2027-07-01T09:00',
        to: 'Asia/Tokyo',
        items: [{ topic: 'Sync', length: 900 }],
      },
      outputs: {},
    },
  ],
});
