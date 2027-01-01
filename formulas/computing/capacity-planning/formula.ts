import { check, defineFormula, f } from 'formulast';
import { ceilSafe, showRate } from '../_shared/units';

export default defineFormula({
  title: 'Server capacity planning',
  summary:
    'Turns expected traffic into the number of servers to run, with headroom and spare capacity.',
  about:
    'Size a fleet from its busiest moment. Start with the average request rate, multiply by how much higher the peak runs, and load each server only to a target share of its tested maximum so latency stays steady. Spare servers cover failures and deployments. If you spread across several zones, the fleet is enlarged so that losing one whole zone still leaves enough servers for the peak. Measure the per-server maximum with a realistic load test.',
  tags: [
    'capacity planning',
    'rps',
    'qps',
    'requests per second',
    'servers',
    'autoscaling',
    'system design',
    'infrastructure',
    'sre',
    'how many servers do i need',
  ],
  equation:
    'peak = average × peak factor × (1 + growth)\nactive = ceil(peak ÷ (per server × target utilization))\nwith z zones = max(active + spare, ceil(active × z ÷ (z − 1)))',
  inputs: {
    average: f.number({ label: 'Average traffic', unit: 'req/s', min: 0.001, max: 1e10 }),
    perServer: f.number({
      label: 'Maximum one server handles',
      unit: 'req/s',
      min: 0.001,
      max: 1e9,
    }),
    peakFactor: f.number({
      label: 'Peak to average ratio',
      unit: '×',
      min: 1,
      max: 1000,
      default: 2,
      step: 0.5,
    }),
    utilization: f.percent({ label: 'Target utilization at peak', min: 1, max: 100, default: 70 }),
    spare: f.integer({ label: 'Minimum spare servers', min: 0, max: 10000, default: 1 }),
    zones: f.integer({
      label: 'Availability zones',
      min: 1,
      max: 20,
      default: 1,
      help: 'With two or more, the fleet survives losing one.',
    }),
    growth: f.percent({
      label: 'Expected traffic growth',
      min: 0,
      max: 10000,
      default: 0,
      advanced: true,
    }),
    responseSize: f.number({
      label: 'Average response size',
      unit: 'kB',
      min: 0,
      max: 1e7,
      default: 20,
      advanced: true,
    }),
  },
  outputs: {
    servers: f.integer({ label: 'Servers to run' }),
    peak: f.number({ label: 'Planned peak traffic', unit: 'req/s' }),
    active: f.integer({ label: 'Servers needed for the peak' }),
    perZone: f.integer({ label: 'Servers per zone' }),
    load: f.percent({ label: 'Fleet utilization at peak', decimals: 1 }),
    daily: f.number({ label: 'Requests per day', decimals: 0 }),
    egress: f.text({ label: 'Peak outbound bandwidth' }),
    monthlyEgress: f.number({ label: 'Outbound data per 30 days', unit: 'TB' }),
  },
  compute: ({
    average,
    perServer,
    peakFactor,
    utilization,
    spare,
    zones,
    growth,
    responseSize,
  }) => {
    const avg = average * (1 + growth / 100);
    const peak = avg * peakFactor;
    const active = Math.max(1, ceilSafe(peak / ((perServer * utilization) / 100)));
    check(
      active <= 1e9,
      'That needs over a billion servers. Check the traffic and per-server figures.',
      'perServer',
    );
    let servers = active + spare;
    if (zones > 1) servers = Math.max(servers, ceilSafe((active * zones) / (zones - 1)));
    const perZone = Math.ceil(servers / zones);
    servers = perZone * zones;
    const daily = avg * 86400;
    return {
      servers,
      peak,
      active,
      perZone,
      load: (peak / (servers * perServer)) * 100,
      daily,
      egress: showRate(peak * responseSize * 8000),
      monthlyEgress: (daily * 30 * responseSize * 1000) / 1e12,
    };
  },
  examples: [
    {
      title: 'API across three zones',
      inputs: { average: 4000, perServer: 500, peakFactor: 2.5, zones: 3 },
      outputs: {
        peak: 10000,
        active: 29,
        perZone: 15,
        servers: 45,
        load: 44.44444444,
        daily: 345600000,
        egress: '1.60 Gbit/s',
        monthlyEgress: 207.36,
      },
    },
    {
      title: 'Single zone with one spare',
      inputs: { average: 1000, perServer: 250, peakFactor: 2, utilization: 80 },
      outputs: { active: 10, servers: 11 },
    },
    {
      title: 'Planning for 50% growth',
      inputs: {
        average: 600,
        perServer: 100,
        peakFactor: 1.5,
        utilization: 75,
        growth: 50,
        spare: 2,
      },
      outputs: { peak: 1350, active: 18, servers: 20 },
    },
  ],
});
