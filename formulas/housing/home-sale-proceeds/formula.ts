import { defineFormula, f, sum } from 'formulast';
import { amount, clean, extra, MAX, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Home sale proceeds',
  summary:
    'Estimates the cash you take home from selling a house after commission, closing costs, concessions, and the mortgage payoff.',
  about:
    'The sale price shrinks before it reaches you. Agent commissions, transfer tax, title and escrow fees, credits promised to the buyer, and your unpaid share of property tax all come out at closing, and then any loans on the home are paid off. Use the payoff figure from your servicer, which includes interest up to the closing date. Commission and transfer tax are taken on the full sale price. A negative result is cash you would need to bring. Income tax on any gain is left out; in the US, up to $250,000 of gain on a main home ($500,000 for joint filers) can often be excluded.',
  tags: [
    'home sale proceeds',
    'net proceeds',
    'seller net sheet',
    'selling a house',
    'cost to sell a house',
    'realtor commission',
    'closing costs',
    'seller concessions',
    'transfer tax',
    'how much will i make selling',
  ],
  equation:
    'selling costs = price × (commissions + transfer tax) + fees + concessions + prorated taxes\nnet proceeds = price − selling costs − loan payoffs\nbreak-even price = (fixed costs + payoffs) ÷ (1 − commissions − transfer tax)',
  sources: [
    {
      title: 'Redfin, Home Sale and Net Proceeds Calculator (costs of selling)',
      url: 'https://www.redfin.com/sell-a-home/home-sale-proceeds-calculator',
    },
    { title: 'IRS Tax Topic 701, Sale of your home', url: 'https://www.irs.gov/taxtopics/tc701' },
  ],
  inputs: {
    price: amount('Sale price'),
    payoff: f.money({
      label: 'Mortgage payoff',
      min: 0,
      max: MAX,
      help: 'Enter 0 if the home is paid off.',
    }),
    listing: rate('Listing agent commission', { max: 20, default: 2.5 }),
    buyerAgent: rate('Buyer’s agent commission you pay', { max: 20, default: 2.5 }),
    closing: extra('Title, escrow, and other closing fees', { default: 3000 }),
    transfer: rate('Transfer tax paid by seller', { max: 20, step: 0.1, default: 0 }),
    concessions: extra('Concessions to the buyer', {
      help: 'Closing cost credits or repair credits you agreed to give.',
    }),
    otherLiens: extra('Second mortgage or HELOC payoff', { advanced: true }),
    taxes: f.money({
      label: 'Prorated property tax and HOA dues',
      min: -MAX,
      max: MAX,
      default: 0,
      advanced: true,
      help: 'What you owe at closing. Enter a negative amount if the buyer reimburses you for tax you prepaid.',
    }),
    prep: extra('Repairs and staging', {
      advanced: true,
      help: 'Costs of getting the home ready to sell.',
    }),
  },
  outputs: {
    net: money('Net proceeds'),
    commission: money('Total commission'),
    costs: money('Total selling costs'),
    costShare: pct('Selling costs as a share of price'),
    beforePayoff: money('Proceeds before loan payoffs'),
    payoffs: money('Loan payoffs'),
    breakEven: money('Sale price that breaks even'),
    items: f.table({
      label: 'What comes out of the sale',
      columns: {
        item: f.text({ label: 'Item' }),
        cost: money('Amount'),
      },
    }),
  },
  compute: (i) => {
    const listing = (i.price * i.listing) / 100;
    const buyerAgent = (i.price * i.buyerAgent) / 100;
    const transfer = (i.price * i.transfer) / 100;
    const fixed = i.closing + i.concessions + i.taxes + i.prep;
    const costs = listing + buyerAgent + transfer + fixed;
    const payoffs = i.payoff + i.otherLiens;
    const kept = 1 - (i.listing + i.buyerAgent + i.transfer) / 100;
    const rows: [string, number][] = [
      ['Listing agent commission', listing],
      ['Buyer’s agent commission', buyerAgent],
      ['Transfer tax', transfer],
      ['Closing fees', i.closing],
      ['Concessions to the buyer', i.concessions],
      ['Prorated tax and dues', i.taxes],
      ['Repairs and staging', i.prep],
      ['Mortgage payoff', i.payoff],
      ['Other loan payoffs', i.otherLiens],
    ];
    return {
      net: clean(i.price - costs - payoffs, i.price),
      commission: sum([listing, buyerAgent]),
      costs,
      costShare: (costs / i.price) * 100,
      beforePayoff: i.price - costs,
      payoffs,
      breakEven: Math.max(0, (fixed + payoffs) / kept),
      items: rows.filter(([, c]) => c !== 0).map(([item, cost]) => ({ item, cost })),
    };
  },
  examples: [
    {
      title: 'Typical sale with a mortgage',
      inputs: { price: 450000, payoff: 260000, transfer: 0.5, concessions: 5000, taxes: 1500 },
      outputs: {
        commission: 22500,
        costs: 34250,
        beforePayoff: 415750,
        net: 155750,
        breakEven: 285185.1852,
      },
      tolerance: 0.001,
    },
    {
      title: 'Paid-off home, no buyer’s agent fee',
      inputs: { price: 320000, payoff: 0, listing: 2, buyerAgent: 0, closing: 2500, prep: 4000 },
      outputs: { commission: 6400, costs: 12900, net: 307100, payoffs: 0 },
    },
    {
      title: 'Short sale with a HELOC',
      inputs: { price: 300000, payoff: 270000, otherLiens: 20000, taxes: -500 },
      outputs: { costs: 17500, payoffs: 290000, net: -7500 },
    },
  ],
});
