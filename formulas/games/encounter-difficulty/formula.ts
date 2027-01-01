import { check, defineFormula, f } from 'formulast';
import { SRD_NOTICE, SRD_SOURCES } from '../_shared/games-expansion';

/** Low, moderate, and high XP budget per character, levels 1 to 20. */
const BUDGETS = [
  [50, 75, 100],
  [100, 150, 200],
  [150, 225, 400],
  [250, 375, 500],
  [500, 750, 1100],
  [600, 1000, 1400],
  [750, 1300, 1700],
  [1000, 1700, 2100],
  [1300, 2000, 2600],
  [1600, 2300, 3100],
  [1900, 2900, 4100],
  [2200, 3700, 4700],
  [2600, 4200, 5400],
  [2900, 4900, 6200],
  [3300, 5400, 7800],
  [3800, 6100, 9800],
  [4500, 7200, 11700],
  [5000, 8700, 14200],
  [5500, 10700, 17200],
  [6400, 13200, 22000],
];

const XP_BY_CR = [
  10, 200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000,
  15000, 18000, 20000, 22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000,
  135000, 155000,
];

const RATINGS: Record<string, { label: string; cr: number; xp: number }> = {
  cr0none: { label: '0 (0 XP)', cr: 0, xp: 0 },
  cr0: { label: '0 (10 XP)', cr: 0, xp: 10 },
  crEighth: { label: '1/8', cr: 0.125, xp: 25 },
  crQuarter: { label: '1/4', cr: 0.25, xp: 50 },
  crHalf: { label: '1/2', cr: 0.5, xp: 100 },
};
for (let c = 1; c <= 30; c++) RATINGS[`cr${c}`] = { label: String(c), cr: c, xp: XP_BY_CR[c] };
const OPTIONS: Record<string, string> = {};
for (const k of Object.keys(RATINGS)) OPTIONS[k] = RATINGS[k].label;

export default defineFormula({
  title: 'Encounter difficulty',
  summary:
    'Rates a tabletop combat encounter against the party’s XP budgets using the SRD 5.2.1 rules.',
  about: `Follows the combat encounter guidelines in SRD 5.2.1, the openly licensed fifth edition (2024) rules. Add up each character’s budget and compare it with the creatures’ total XP, with no multiplier for groups. An encounter gets the lowest difficulty whose budget covers it. Mixed-level parties sum each level’s budget. Leave the creatures empty to see only the budgets. ${SRD_NOTICE}`,
  tags: [
    'encounter builder',
    'xp budget',
    'challenge rating',
    'combat encounter',
    'game master',
    '5e',
    'srd 5.2',
    'tabletop rpg',
    'how hard is this encounter',
  ],
  equation:
    'budget = Σ (XP budget per character at that level × characters)\nencounter XP = Σ (XP per creature × creatures)\nunspent XP = budget − encounter XP',
  sources: SRD_SOURCES,
  inputs: {
    party: f.table({
      label: 'Party',
      min: 1,
      max: 20,
      columns: {
        level: f.integer({ label: 'Level', min: 1, max: 20 }),
        count: f.integer({ label: 'Characters', min: 1, max: 20, default: 1 }),
      },
    }),
    creatures: f.table({
      label: 'Creatures',
      max: 30,
      default: [],
      columns: {
        name: f.optional(f.text({ label: 'Name', maxLength: 60 })),
        rating: f.choice({ label: 'Challenge rating', options: OPTIONS }),
        count: f.integer({ label: 'Count', min: 1, max: 100, default: 1 }),
        customXp: f.optional(
          f.integer({
            label: 'Other XP each',
            min: 0,
            max: 500000,
            help: 'Overrides the table value, for example for a creature fought in its lair.',
          }),
        ),
      },
    }),
  },
  outputs: {
    difficulty: f.optional(f.text({ label: 'Difficulty' })),
    totalXp: f.optional(f.integer({ label: 'Encounter XP', unit: 'XP' })),
    share: f.optional(f.percent({ label: 'Share of the high budget', decimals: 0 })),
    low: f.integer({ label: 'Low budget', unit: 'XP' }),
    moderate: f.integer({ label: 'Moderate budget', unit: 'XP' }),
    high: f.integer({ label: 'High budget', unit: 'XP' }),
    perCharacter: f.optional(f.number({ label: 'XP per character', unit: 'XP', decimals: 0 })),
    notes: f.optional(f.text({ label: 'Watch for' })),
    budgets: f.table({
      label: 'Budgets',
      columns: {
        tier: f.text({ label: 'Difficulty' }),
        budget: f.integer({ label: 'Budget', unit: 'XP' }),
        unspent: f.optional(
          f.integer({
            label: 'Unspent XP',
            unit: 'XP',
            help: 'Negative values are over that budget.',
          }),
        ),
      },
    }),
    roster: f.table({
      label: 'Creatures',
      columns: {
        name: f.text({ label: 'Creature' }),
        rating: f.text({ label: 'CR' }),
        count: f.integer({ label: 'Count' }),
        each: f.integer({ label: 'XP each' }),
        subtotal: f.integer({ label: 'Total XP' }),
      },
    }),
  },
  compute: ({ party, creatures }) => {
    check(party.length > 0, 'Add at least one character.', 'party');
    const sums = [0, 0, 0];
    let size = 0;
    let lowest = 20;
    for (const p of party) {
      for (let t = 0; t < 3; t++) sums[t] += BUDGETS[p.level - 1][t] * p.count;
      size += p.count;
      lowest = Math.min(lowest, p.level);
    }
    let total = 0;
    let number = 0;
    let strongest = false;
    const roster = creatures.map((c) => {
      const r = RATINGS[c.rating];
      const each = c.customXp ?? r.xp;
      total += each * c.count;
      number += c.count;
      if (r.cr > lowest) strongest = true;
      return {
        name: c.name?.trim() || `CR ${r.label} creature`,
        rating: r.label,
        count: c.count,
        each,
        subtotal: each * c.count,
      };
    });
    const tiers = ['Low', 'Moderate', 'High'];
    const any = creatures.length > 0;
    const tier = sums.findIndex((b) => total <= b);
    const notes: string[] = [];
    if (number > 2 * size)
      notes.push('More than two creatures per character: include fragile ones that fall quickly.');
    if (strongest)
      notes.push(
        'A creature’s CR is above a character’s level, so a single action could take that character out.',
      );
    return {
      difficulty: any ? (tier < 0 ? 'Above high' : tiers[tier]) : null,
      totalXp: any ? total : null,
      share: any ? (total / sums[2]) * 100 : null,
      low: sums[0],
      moderate: sums[1],
      high: sums[2],
      perCharacter: any ? total / size : null,
      notes: notes.length ? notes.join(' ') : null,
      budgets: tiers.map((name, t) => ({
        tier: name,
        budget: sums[t],
        unspent: any ? sums[t] - total : null,
      })),
      roster,
    };
  },
  examples: [
    {
      title: 'Moderate fight for five level 3 characters',
      inputs: {
        party: [{ level: 3, count: 5 }],
        creatures: [
          { name: 'Wight', rating: 'cr3' },
          { name: 'Warhorse Skeleton', rating: 'crHalf' },
          { name: 'Skeleton', rating: 'crQuarter', count: 6 },
        ],
      },
      outputs: {
        difficulty: 'Moderate',
        totalXp: 1100,
        low: 750,
        moderate: 1125,
        high: 2000,
        perCharacter: 220,
        notes: null,
        budgets: [{ unspent: -350 }, { unspent: 25 }, { unspent: 900 }],
      },
    },
    {
      title: 'Low fight for four level 1 characters',
      inputs: {
        party: [{ level: 1, count: 4 }],
        creatures: [{ name: 'Bugbear Warrior', rating: 'cr1' }],
      },
      outputs: { difficulty: 'Low', totalXp: 200, low: 200 },
    },
    {
      title: 'High fight for six level 15 characters',
      inputs: {
        party: [{ level: 15, count: 6 }],
        creatures: [
          { name: 'Adult Red Dragon', rating: 'cr17', count: 2 },
          { name: 'Fire Giant', rating: 'cr9', count: 2 },
        ],
      },
      outputs: { difficulty: 'High', totalXp: 46000, high: 46800 },
    },
    {
      title: 'Budgets for a mixed-level party',
      inputs: {
        party: [
          { level: 5, count: 2 },
          { level: 6, count: 2 },
        ],
      },
      outputs: { difficulty: null, low: 2200, moderate: 3500, high: 5000 },
    },
  ],
});
