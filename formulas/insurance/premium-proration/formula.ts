import { check, daysBetween, defineFormula, f } from 'formulast';
import { extra, money, POLICY, pct, positive } from '../_shared/fields';

export default defineFormula({
  title: 'Premium proration',
  summary: 'Calculates the refund due when an insurance policy is cancelled before it ends.',
  about:
    'A pro rata cancellation returns the premium for every unused day. A short rate cancellation, sometimes used when the policyholder cancels, keeps a penalty on top, often 10% of the unearned premium. Some insurers use their own short rate tables instead, so check the policy. Cover is counted in whole days from the start date up to the cancellation date. If you have paid only part of the premium, the result is the refund or balance due after settling up.',
  tags: [
    'return premium',
    'unearned premium',
    'short rate cancellation',
    'pro rata cancellation',
    'earned premium',
    'cancel insurance refund',
    'how much refund will i get',
  ],
  equation:
    'earned share = days covered ÷ days in term\nunearned = premium × (1 − earned share)\nrefund = premium paid − earned − penalty − fee\nshort rate penalty = unearned × penalty %',
  sources: [
    {
      title: 'NAIC, Glossary of insurance terms',
      url: 'https://content.naic.org/glossary-insurance-terms',
    },
  ],
  caution: POLICY,
  inputs: {
    premium: positive('Premium for the full term'),
    start: f.date({ label: 'Policy start' }),
    end: f.date({ label: 'Policy end' }),
    cancel: f.date({ label: 'Cancellation date' }),
    method: f.choice({
      label: 'Method',
      default: 'prorata',
      options: { prorata: 'Pro rata', short: 'Short rate' },
    }),
    penaltyRate: f.percent({
      label: 'Short rate penalty',
      help: 'Share of the unearned premium the insurer keeps.',
      min: 0,
      max: 100,
      default: 10,
      when: { method: 'short' },
    }),
    fee: extra('Cancellation fee'),
    minimum: f.percent({
      label: 'Minimum earned premium',
      help: 'Share of the premium the insurer keeps regardless.',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
    paid: f.optional(
      f.money({
        label: 'Premium paid so far',
        help: 'Leave blank if paid in full.',
        min: 0,
        max: 1e12,
      }),
    ),
  },
  outputs: {
    lead: f.text({ label: 'Lead' }),
    refund: money('Refund'),
    owed: f.optional(money('Balance still owed')),
    earned: money('Earned premium'),
    unearned: money('Unearned premium'),
    penalty: f.optional(money('Short rate penalty')),
    kept: money('Total kept by insurer'),
    term: f.integer({ label: 'Days in term', unit: 'days' }),
    used: f.integer({ label: 'Days covered', unit: 'days' }),
    unused: f.integer({ label: 'Days unused', unit: 'days' }),
    factor: pct('Share of term used', 2),
  },
  headline: 'lead',
  compute: (i) => {
    const term = daysBetween(i.start, i.end);
    check(term > 0, 'The policy end must come after its start.', 'end');
    const used = daysBetween(i.start, i.cancel);
    check(
      used >= 0 && used <= term,
      'The cancellation date must fall within the policy term.',
      'cancel',
    );
    const earned = (i.premium * used) / term;
    const unearned = i.premium - earned;
    const penalty = i.method === 'short' ? (unearned * i.penaltyRate) / 100 : 0;
    const kept = Math.min(
      i.premium,
      Math.max(earned + penalty + i.fee, (i.premium * i.minimum) / 100),
    );
    const net = (i.paid ?? i.premium) - kept;
    return {
      lead: net < 0 ? 'owed' : 'refund',
      refund: Math.max(0, net),
      owed: net < 0 ? -net : null,
      earned,
      unearned,
      penalty: i.method === 'short' ? penalty : null,
      kept,
      term,
      used,
      unused: term - used,
      factor: (used / term) * 100,
    };
  },
  examples: [
    {
      title: 'Cancelled after 146 days',
      inputs: { premium: 1825, start: '2026-01-01', end: '2027-01-01', cancel: '2026-05-27' },
      outputs: { used: 146, earned: 730, refund: 1095, factor: 40 },
    },
    {
      title: 'Short rate with a 10% penalty',
      inputs: {
        premium: 1825,
        start: '2026-01-01',
        end: '2027-01-01',
        cancel: '2026-05-27',
        method: 'short',
      },
      outputs: { penalty: 109.5, refund: 985.5 },
    },
    {
      title: 'Minimum earned premium',
      inputs: {
        premium: 1200,
        start: '2026-03-01',
        end: '2027-03-01',
        cancel: '2026-03-11',
        minimum: 25,
      },
      outputs: { kept: 300, refund: 900 },
    },
    {
      title: 'Instalments behind the earned premium',
      inputs: {
        premium: 1810,
        start: '2026-01-01',
        end: '2026-07-01',
        cancel: '2026-04-01',
        paid: 600,
      },
      outputs: { term: 181, earned: 900, refund: 0, owed: 300 },
    },
  ],
  refusals: [
    {
      inputs: { premium: 100, start: '2026-01-01', end: '2027-01-01', cancel: '2027-02-01' },
      message: 'within the policy term',
    },
  ],
});
