import { defineFormula, f } from 'formulast';
import { up } from '../_shared/systems';

export default defineFormula({
  title: 'Serverless cost',
  summary:
    'Estimates the monthly bill for serverless functions from requests, run time, and memory.',
  about:
    'Function platforms bill for each request and for compute measured in gigabyte-seconds: allocated memory times run time. The default prices and free allowance are AWS Lambda’s x86 list prices in US East (N. Virginia) as of January 2027. Replace them with the prices for your provider, region, and processor. One GB is 1,024 MB here, as in Lambda billing. The estimate uses a single flat price, so volume discounts, provisioned concurrency, extra disk, and network charges are left out unless you add them as fixed fees.',
  tags: [
    'lambda',
    'faas',
    'cloud functions',
    'gb-seconds',
    'cloud cost',
    'finops',
    'aws',
    'how much does lambda cost',
  ],
  equation:
    'GB-s = requests × billed seconds × MB ÷ 1024\ncompute = max(0, GB-s − free GB-s) × price\nrequests cost = max(0, requests − free) ÷ 10⁶ × price',
  sources: [{ title: 'AWS Lambda pricing', url: 'https://aws.amazon.com/lambda/pricing/' }],
  inputs: {
    requests: f.integer({ label: 'Requests per month', min: 0, max: 1e13 }),
    duration: f.number({ label: 'Average duration', unit: 'ms', min: 0.1, max: 3.6e6 }),
    memory: f.integer({ label: 'Memory', unit: 'MB', min: 1, max: 1e6, step: 128, default: 512 }),
    requestPrice: f.money({
      label: 'Price per million requests',
      min: 0,
      max: 1e4,
      step: 0.05,
      default: 0.2,
    }),
    computePrice: f.money({
      label: 'Price per GB-second',
      min: 0,
      max: 10,
      step: 0.000001,
      decimals: 10,
      default: 0.0000166667,
    }),
    freeRequests: f.integer({
      label: 'Free requests per month',
      min: 0,
      max: 1e13,
      default: 1e6,
      help: 'Set to 0 if other functions already use up the allowance.',
    }),
    freeCompute: f.number({
      label: 'Free compute per month',
      unit: 'GB-s',
      min: 0,
      max: 1e15,
      default: 400000,
    }),
    increment: f.number({
      label: 'Billing increment',
      unit: 'ms',
      min: 1,
      max: 60000,
      default: 1,
      advanced: true,
      help: 'Each run is rounded up to a multiple of this.',
    }),
    fixed: f.money({
      label: 'Other monthly fees',
      min: 0,
      max: 1e9,
      default: 0,
      advanced: true,
      help: 'API gateway, logging, or storage charges.',
    }),
  },
  outputs: {
    monthly: f.money({ label: 'Monthly cost' }),
    computeCost: f.money({ label: 'Compute' }),
    requestCost: f.money({ label: 'Requests' }),
    perMillion: f.money({
      label: 'Cost per million requests',
      help: 'Before the free allowance and fixed fees.',
    }),
    yearly: f.money({ label: 'Yearly cost' }),
    gbSeconds: f.number({ label: 'Compute used', unit: 'GB-s', decimals: 0 }),
    billed: f.number({ label: 'Billed compute', unit: 'GB-s', decimals: 0 }),
    concurrency: f.number({
      label: 'Average concurrent runs',
      help: 'Requests spread evenly over 30 days.',
    }),
  },
  compute: (i) => {
    const seconds = (up(i.duration / i.increment) * i.increment) / 1000;
    const each = (seconds * i.memory) / 1024;
    const gbSeconds = i.requests * each;
    const billed = Math.max(0, gbSeconds - i.freeCompute);
    const computeCost = billed * i.computePrice;
    const requestCost = (Math.max(0, i.requests - i.freeRequests) / 1e6) * i.requestPrice;
    const monthly = computeCost + requestCost + i.fixed;
    return {
      monthly,
      computeCost,
      requestCost,
      perMillion: each * 1e6 * i.computePrice + i.requestPrice,
      yearly: monthly * 12,
      gbSeconds,
      billed,
      concurrency: (i.requests * i.duration) / 1000 / (30 * 86400),
    };
  },
  examples: [
    {
      title: 'Mobile app backend (AWS example)',
      inputs: { requests: 3000000, duration: 120, memory: 1536 },
      outputs: {
        gbSeconds: 540000,
        billed: 140000,
        computeCost: 2.33,
        requestCost: 0.4,
        monthly: 2.73,
      },
      tolerance: 0.005,
    },
    {
      title: 'Fleet telemetry without free tier',
      inputs: { requests: 7440000, duration: 2000, memory: 1024, freeRequests: 0, freeCompute: 0 },
      outputs: { gbSeconds: 14880000, requestCost: 1.49, computeCost: 248 },
      tolerance: 0.005,
    },
    {
      title: 'Inside the free allowance',
      inputs: { requests: 500000, duration: 200, memory: 512 },
      outputs: { monthly: 0, gbSeconds: 50000, billed: 0 },
    },
    {
      title: '100 ms billing increments',
      inputs: {
        requests: 2592000,
        duration: 250,
        memory: 2048,
        increment: 100,
        computePrice: 0.00002,
        requestPrice: 0.5,
        freeRequests: 0,
        freeCompute: 0,
        fixed: 10,
      },
      outputs: {
        gbSeconds: 1555200,
        computeCost: 31.104,
        requestCost: 1.296,
        monthly: 42.4,
        perMillion: 12.5,
        yearly: 508.8,
        concurrency: 0.25,
      },
    },
  ],
});
