import { check, defineFormula, f } from 'formulast';
import { up } from '../_shared/press';

export default defineFormula({
  title: 'Book royalty',
  summary:
    'Works out what an author earns per copy and in total after the retailer’s share and printing cost.',
  about:
    'Platforms split the price in two ways. Print-on-demand services such as KDP take a percentage of the list price and then subtract the printing cost. Ebook stores usually subtract a delivery fee first and pay a percentage of what remains. Traditional publishers pay a percentage of the list price, or of their net receipts after the retailer’s discount. Rates and printing costs change, so take them from your contract or dashboard. The examples use KDP’s published figures as of 2026. A publisher credits the full royalty against an advance, and an agent takes the same share of the advance and of later royalties, so commission does not change how many copies earn out. Costs you paid yourself, such as editing and design, come back out of what reaches you after commission, including the advance.',
  tags: [
    'kdp royalty',
    'author earnings',
    'self publishing',
    'ebook royalty',
    'earn out advance',
    'how much do authors earn',
    'ingramspark',
  ],
  equation:
    'net price = list price ÷ (1 + VAT) × (1 − retailer discount)\ncost after share: royalty = rate × net price − cost\ncost before share: royalty = rate × (net price − cost)\ncost = fixed cost + pages × cost per page\ncopies to earn out = ⌈advance ÷ royalty before commission⌉\ncopies to recover costs = ⌈upfront costs ÷ royalty after commission⌉',
  sources: [
    {
      title: 'Amazon KDP: Paperback royalty',
      url: 'https://kdp.amazon.com/en_US/help/topic/G201834330',
    },
    {
      title: 'Amazon KDP: Paperback printing cost',
      url: 'https://kdp.amazon.com/en_US/help/topic/G201834340',
    },
    {
      title: 'Amazon KDP: eBook royalties',
      url: 'https://kdp.amazon.com/en_US/help/topic/G200644210',
    },
    {
      title: 'Authors Guild: All about advances',
      url: 'https://authorsguild.org/resource/all-about-advances-what-authors-should-expect/',
    },
  ],
  inputs: {
    price: f.money({ label: 'List price', min: 0.01, max: 100000 }),
    rate: f.percent({
      label: 'Royalty rate',
      min: 0.1,
      max: 100,
      help: 'Your share. KDP paperbacks pay 50% or 60% depending on price; KDP ebooks pay 35% or 70%.',
    }),
    model: f.choice({
      label: 'How cost is taken',
      default: 'after',
      options: {
        after: 'After the share (print on demand)',
        before: 'Before the share (ebook delivery)',
      },
    }),
    fixed: f.money({
      label: 'Fixed cost per copy',
      min: 0,
      max: 10000,
      default: 0,
      help: 'The whole printing cost, the fixed part of it, or an ebook delivery fee.',
    }),
    pages: f.integer({
      label: 'Page count',
      min: 0,
      max: 5000,
      default: 0,
      help: 'Needed only with a cost per page.',
    }),
    perPage: f.money({ label: 'Cost per page', min: 0, max: 10, default: 0, decimals: 4 }),
    copies: f.integer({ label: 'Copies sold', min: 0, max: 100_000_000, default: 500 }),
    advance: f.optional(
      f.money({
        label: 'Advance from the publisher',
        min: 0,
        max: 1e8,
        help: 'The full advance in the contract, before any agent’s commission.',
      }),
    ),
    upfront: f.optional(
      f.money({
        label: 'Upfront costs you paid',
        min: 0,
        max: 1e8,
        help: 'Editing, design, or other costs to recover from your earnings.',
      }),
    ),
    discount: f.percent({
      label: 'Retailer discount off list',
      min: 0,
      max: 95,
      default: 0,
      advanced: true,
      help: 'For royalties on net receipts or wholesale compensation, often 40–55%. Leave 0 when the rate applies to list price.',
    }),
    vat: f.percent({
      label: 'VAT included in the price',
      min: 0,
      max: 50,
      default: 0,
      advanced: true,
    }),
    agent: f.percent({ label: 'Agent’s commission', min: 0, max: 50, default: 0, advanced: true }),
  },
  outputs: {
    royalty: f.money({ label: 'Royalty per copy' }),
    total: f.money({ label: 'Total royalties' }),
    share: f.percent({ label: 'Royalty as share of list price', decimals: 1 }),
    cost: f.optional(f.money({ label: 'Cost per copy' })),
    minimum: f.optional(
      f.money({ label: 'List price that just covers cost', help: 'At this same royalty rate.' }),
    ),
    grossRoyalty: f.optional(f.money({ label: 'Royalty per copy before commission' })),
    earnOut: f.optional(f.integer({ label: 'Copies to earn out the advance' })),
    statement: f.optional(
      f.money({
        label: 'Balance against the advance',
        help: 'As on the publisher’s statement, before commission. Negative means not yet earned out.',
      }),
    ),
    owed: f.optional(f.money({ label: 'Royalties due after the advance' })),
    breakEven: f.optional(f.integer({ label: 'Copies to recover upfront costs' })),
    balance: f.optional(
      f.money({
        label: 'Earnings beyond upfront costs',
        help: 'Includes any advance you received.',
      }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    check(
      i.perPage === 0 || i.pages > 0,
      'Enter the page count to apply a cost per page.',
      'pages',
    );
    const keep = (1 - i.discount / 100) / (1 + i.vat / 100);
    const net = i.price * keep;
    const cost = i.fixed + i.pages * i.perPage;
    const r = i.rate / 100;
    const gross = i.model === 'after' ? r * net - cost : r * (net - cost);
    const kept = 1 - i.agent / 100;
    const royalty = gross > 0 ? gross * kept : gross;
    const total = royalty * i.copies;
    const advance = i.advance ?? 0;
    // Royalties credited against an advance never go below zero.
    const statement = Math.max(0, gross) * i.copies - advance;
    const owed = Math.max(0, statement) * kept;
    const received = i.advance === null ? total : advance * kept + owed;
    let breakEven: number | null = null;
    if (i.upfront !== null) {
      if (i.upfront <= advance * kept) breakEven = 0;
      else if (royalty > 0) breakEven = up(i.upfront / royalty);
    }
    return {
      royalty,
      total,
      share: (royalty / i.price) * 100,
      cost: cost > 0 ? cost : null,
      minimum: cost > 0 ? (i.model === 'after' ? cost / r : cost) / keep : null,
      grossRoyalty: i.agent > 0 ? gross : null,
      earnOut: i.advance !== null && gross > 0 ? up(advance / gross) : null,
      statement: i.advance !== null ? statement : null,
      owed: i.advance !== null ? owed : null,
      breakEven,
      balance: i.upfront !== null ? received - i.upfront : null,
      note: gross < 0 ? 'Each copy costs more than it brings in at this price.' : null,
    };
  },
  examples: [
    {
      title: 'KDP example: $15 paperback',
      inputs: { price: 15, rate: 60, fixed: 5, copies: 400, upfront: 1500 },
      outputs: { royalty: 4, total: 1600, breakEven: 375, balance: 100, minimum: 8.333333 },
    },
    {
      title: '300 pages at KDP’s 2026 US print cost',
      inputs: { price: 14.99, rate: 60, fixed: 1, pages: 300, perPage: 0.012 },
      outputs: { cost: 4.6, royalty: 4.394 },
    },
    {
      title: 'KDP example: expanded distribution',
      inputs: { price: 15, rate: 40, fixed: 5 },
      outputs: { royalty: 1, minimum: 12.5 },
    },
    {
      title: '70% ebook with delivery fee',
      inputs: { price: 4.99, rate: 70, model: 'before', fixed: 0.15 },
      outputs: { royalty: 3.388 },
    },
    {
      title: 'KDP example: 35% ebook with 20% VAT',
      inputs: { price: 0.99, rate: 35, model: 'before', vat: 20 },
      outputs: { royalty: 0.28875 },
    },
    {
      title: 'Traditional royalty with an agent',
      inputs: { price: 20, rate: 10, discount: 50, agent: 15, copies: 3000, advance: 5000 },
      outputs: {
        royalty: 0.85,
        total: 2550,
        grossRoyalty: 1,
        earnOut: 5000,
        statement: -2000,
        owed: 0,
      },
    },
    {
      title: 'Authors Guild example with an agent',
      inputs: { price: 20, rate: 7.5, advance: 20000, agent: 15, copies: 15000 },
      outputs: { earnOut: 13334, statement: 2500, owed: 2125 },
    },
    {
      title: 'Costs recovered after commission',
      inputs: {
        price: 20,
        rate: 10,
        advance: 2000,
        agent: 20,
        copies: 1500,
        upfront: 2000,
      },
      outputs: { earnOut: 1000, owed: 800, breakEven: 1250, balance: 400 },
    },
  ],
  refusals: [{ inputs: { price: 10, rate: 60, perPage: 0.01 }, message: 'page count' }],
});
