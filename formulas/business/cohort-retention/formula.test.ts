import { addDays, seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const base = 'user,date\n';

describe('cohort retention', () => {
  it('matches a brute-force count on random daily events', () => {
    const rnd = seeded(3);
    const ev: [string, number][] = [];
    for (let u = 0; u < 40; u++) {
      const s = Math.floor(rnd() * 10);
      ev.push([`u${u}`, s]);
      for (let k = 0; k < 6; k++) ev.push([`u${u}`, Math.min(15, s + Math.floor(rnd() * 8))]);
    }
    ev.push(['z', 15]);
    const text = ev.map(([u, d]) => `${u},${addDays('2027-02-20', d)}`).join('\n');
    const days = new Map<string, number[]>();
    for (const [u, d] of ev) days.set(u, [...(days.get(u) ?? []), d]);
    for (const method of ['classic', 'rolling']) {
      const o = run(formula, { events: text, period: 'day', method, includeStart: true });
      for (const row of o.curve) {
        let hit = 0;
        let all = 0;
        for (const ds of days.values()) {
          const c = Math.min(...ds);
          if (c + row.age > 15) continue;
          all++;
          const t = c + row.age;
          if (method === 'classic' ? ds.includes(t) : ds.some((d) => d >= t)) hit++;
        }
        expect(row.retained).toBe(hit);
        expect(row.eligible).toBe(all);
      }
    }
  });

  it('ignores order, repeats, and column order', () => {
    const a = run(formula, { events: `${base}1,2027-01-05\n1,2027-02-05\n2,2027-01-09` });
    const b = run(formula, {
      events:
        'created_at\tcustomer_id\n2027/2/5 10:00\t1\n2027-01-09T08:00:00Z\t2\n2027-01\t1\n2027-02-05\t1',
    });
    expect(a.retention).toBe(50);
    expect(b.triangle).toEqual(a.triangle);
  });

  it('starts weeks on Monday', () => {
    // 2027-03-07 is a Sunday.
    const o = run(formula, { events: 'a,2027-03-07\na,2027-03-08\na,2027-03-14', period: 'week' });
    expect(o.cohorts[0].start).toBe('2027-03-01');
    expect(o.retention).toBe(100);
    expect(o.curve.length).toBe(1);
  });

  it('treats odd user names as ordinary', () => {
    const o = run(formula, {
      events:
        '__proto__,2027-01-01\n__proto__,2027-02-01\nconstructor,2027-01-01\ntoString,2027-01-02',
    });
    expect(o.users).toBe(3);
    expect(o.retention).toBeCloseTo(100 / 3, 10);
  });

  it('handles nobody returning', () => {
    const o = run(formula, { events: 'a,2027-01-01\nb,2027-03-01', method: 'rolling' });
    expect(o.retention).toBe(0);
    expect(o.cohorts[1].first).toBeNull();
  });

  it('filters by event and skips activity before the start', () => {
    const events = [
      'user,date,event',
      'a,2027-01-01,visit',
      'a,2027-02-01,signup',
      'a,2027-03-01,visit',
      'b,2027-02-03,signup',
      'c,2027-03-04,visit',
    ].join('\n');
    const o = run(formula, {
      events,
      startEvent: 'Signup',
      returnEvent: 'visit',
      includeStart: true,
    });
    expect(o.users).toBe(2);
    expect(o.curve.map((c: any) => c.retention)).toEqual([0, 50]);
    expect(o.note).toContain('1 user without a start event');
  });

  it('can drop an unfinished period', () => {
    const events = 'a,2027-01-01\na,2027-02-01\nb,2027-01-01\nb,2027-03-10';
    expect(run(formula, { events }).note).toContain('unfinished');
    const o = run(formula, { events, fullOnly: true });
    expect(o.curve.length).toBe(1);
    expect(o.eventsUsed).toBe(3);
  });

  it('caps long histories', () => {
    const events = Array.from(
      { length: 60 },
      (_, k) => `u${k},${addDays('2027-01-01', k)}\nu${k},2027-06-01`,
    ).join('\n');
    const o = run(formula, { events, period: 'day', includeStart: true, later: 24 });
    expect(o.cohortCount).toBe(24);
    expect(o.triangle.columns.length).toBe(25);
    expect(o.note).toContain('latest 24 of 60');
  });

  it('finds the user column among extras and reports it', () => {
    const rows = [
      [1, 'a', '2027-01-10', 'ios', '2026-05-01', 'open'],
      [2, 'b', '2027-01-12', 'ios', '2026-05-01', 'open'],
      [3, 'a', '2027-02-10', 'ios', '2026-05-01', 'buy'],
    ];
    const make = (spec: [string, number][]) =>
      [
        spec.map((c) => c[0]).join(','),
        ...rows.map((r) => spec.map((c) => r[c[1]]).join(',')),
      ].join('\n');
    const cases: [[string, number][], string][] = [
      [
        [
          ['id', 0],
          ['user_id', 1],
          ['created_at', 2],
        ],
        'User “user_id”, date “created_at”',
      ],
      [
        [
          ['device_type', 3],
          ['user_id', 1],
          ['date', 2],
        ],
        'User “user_id”, date “date”, event “device_type”',
      ],
      [
        [
          ['event_id', 0],
          ['device_type', 3],
          ['CustomerID', 1],
          ['ts', 2],
        ],
        'User “CustomerID”, date “ts”, event “event_id”',
      ],
      [
        [
          ['signup_date', 4],
          ['event_date', 2],
          ['email', 1],
          ['event_name', 5],
        ],
        'User “email”, date “event_date”, event “event_name”',
      ],
      [
        [
          ['order_id', 0],
          ['shopper', 1],
          ['ordered_at', 2],
        ],
        'User “shopper”, date “ordered_at”, event “order_id”',
      ],
      [
        [
          ['beta', 1],
          ['alpha', 0],
          ['when', 2],
        ],
        'User “beta”, date “when”, event “alpha”',
      ],
      [
        [
          ['id', 1],
          ['date', 2],
          ['event', 5],
        ],
        'User “id”, date “date”, event “event”',
      ],
    ];
    for (const [spec, used] of cases) {
      const o = run(formula, { events: make(spec) });
      expect(o.columnsUsed).toBe(used);
      expect(o.users).toBe(2);
      expect(o.retention).toBe(50);
    }
    expect(run(formula, { events: '2027-01-01,a\n2027-02-01,a' }).columnsUsed).toBe(
      'User column 2, date column 1',
    );
  });

  it('keeps the leftmost user and date columns beside secondary ones', () => {
    const log = (h: string, extra: string[]) =>
      [
        h,
        ...['a,2027-01-10', 'b,2027-01-12', 'a,2027-02-10'].map((r, i) => `${r},${extra[i]}`),
      ].join('\n');
    const check = (events: string, used: string) => {
      const o = run(formula, { events });
      expect(o.columnsUsed).toContain(used);
      expect([o.users, o.retention]).toEqual([2, 50]);
    };
    for (const [u, other] of [
      ['email', 'subject'],
      ['user_id', 'subject'],
      ['customer_id', 'employee_id'],
      ['user_id', 'driver_id'],
      ['account_id', 'merchant'],
      ['account_id', 'user_id'],
      ['id', 'promo_code'],
      ['id', 'zip_code'],
      ['id', 'store_id'],
      ['billing_email', 'store'],
      ['hashed_email', 'lead'],
      ['alpha', 'contact'],
    ])
      check(log(`${u},date,${other}`, ['x', 'x', 'x']), `User “${u}”, date “date”`);
    check(
      'id,billing_email,date\n1,a,2027-01-10\n2,b,2027-01-12\n3,a,2027-02-10',
      'User “billing_email”',
    );
    check(
      'uuid,distinct_id,date\n1,a,2027-01-10\n2,b,2027-01-12\n3,a,2027-02-10',
      'User “distinct_id”',
    );
    for (const [d, other] of [
      ['created_at', 'shipped_at'],
      ['created_at', 'completed_at'],
      ['created_at', 'order_date'],
      ['created_at', 'loaded_at'],
      ['created_at', 'next_billing_date'],
      ['date', 'previous_order_date'],
      ['date', 'next_order_date'],
    ]) {
      check(log(`customer_id,${d},${other}`, ['2027-01-12', '2027-01-14', '']), `date “${d}”`);
      check(
        log(`customer_id,${d},${other}`, ['2027-03-01', '2027-03-01', '2027-03-01']),
        `date “${d}”`,
      );
    }
    // A date column with gaps gives way to a complete one.
    check(
      'user,shipped_at,created_at\na,2027-01-12,2027-01-10\nb,2027-01-14,2027-01-12\na,,2027-02-10',
      'date “created_at”',
    );
    const named = run(formula, {
      events: 'user_id,date,feature_name,country\na,2027-01-10,signup,US\na,2027-02-10,login,US',
      startEvent: 'signup',
    });
    expect(named.retention).toBe(100);
  });

  it('counts a month-only date as the whole month', () => {
    const events = 'user,month\na,2027-01\na,2027-02';
    const o = run(formula, { events, fullOnly: true });
    expect(o.retention).toBe(100);
    expect(o.note).not.toContain('unfinished');
    expect(run(formula, { events: `${events}\nb,2027-02-10` }).note ?? '').not.toContain(
      'unfinished',
    );
    const q = run(formula, { events: 'a,2027-01\na,2027/6', period: 'quarter', fullOnly: true });
    expect(q.retention).toBe(100);
    expect(run(formula, { events: 'a,2027-01\na,2027-05', period: 'quarter' }).note).toContain(
      'unfinished',
    );
    expect(refusal(formula, { events, period: 'week' })).toContain('only a month');
  });

  it('refuses unusable input', () => {
    expect(refusal(formula, { events: '' })).toContain('one event per row');
    expect(refusal(formula, { events: 'user,date' })).toContain('below the header');
    expect(refusal(formula, { events: 'a,2027-01-01\nb,2027-02-30' })).toContain('row 2');
    expect(refusal(formula, { events: 'a,2027-01-01\n,2027-02-01' })).toContain('no user');
    expect(refusal(formula, { events: 'a,2027-01-01', startEvent: 'x' })).toContain('third column');
    expect(refusal(formula, { events: 'a,2027-01-01,go', returnEvent: 'x' })).toContain('go');
    expect(refusal(formula, { events: 'a,2027-01-01', asOf: '2026-01-01' })).toContain('No events');
  });
});
