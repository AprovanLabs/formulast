import { check, defineFormula, f, plural } from 'formulast';
import { SRD_NOTICE, SRD_SOURCES } from '../_shared/games-expansion';

const ABILITIES = {
  strength: 'Strength',
  dexterity: 'Dexterity',
  constitution: 'Constitution',
  intelligence: 'Intelligence',
  wisdom: 'Wisdom',
  charisma: 'Charisma',
};
type Ability = keyof typeof ABILITIES;
const KEYS = Object.keys(ABILITIES) as Ability[];
/** Cost of scores 8 through 15. */
const COST = [0, 1, 2, 3, 4, 5, 7, 9];
const BUDGET = 27;

const score = (label: string) => f.integer({ label, min: 8, max: 15 });
const modifier = (s: number) => Math.floor((s - 10) / 2);

export default defineFormula({
  title: 'Ability score point buy',
  summary:
    'Counts the points spent on six ability scores and gives each modifier, using the SRD 5.2.1 rules.',
  about: `Follows the Point Cost method in SRD 5.2.1, the openly licensed fifth edition (2024) rules. You have 27 points to buy scores from 8 to 15. After buying, your background raises one score by 2 and another by 1, or three scores by 1 each. Those increases cost no points. ${SRD_NOTICE}`,
  tags: [
    'point buy',
    'point cost',
    'ability scores',
    'ability modifier',
    'character creation',
    '5e',
    'srd 5.2',
    'tabletop rpg',
    'how many points do i have left',
  ],
  equation:
    'cost of 8, 9, 10, 11, 12, 13, 14, 15 = 0, 1, 2, 3, 4, 5, 7, 9\npoints left = 27 − total cost\nmodifier = ⌊(score − 10) ÷ 2⌋',
  sources: SRD_SOURCES,
  inputs: {
    strength: score('Strength'),
    dexterity: score('Dexterity'),
    constitution: score('Constitution'),
    intelligence: score('Intelligence'),
    wisdom: score('Wisdom'),
    charisma: score('Charisma'),
    background: f.choice({
      label: 'Background increases',
      options: { none: 'None yet', split: '+2 and +1', even: '+1 to three abilities' },
      default: 'none',
    }),
    first: f.choice({
      label: 'Ability raised by 2',
      options: ABILITIES,
      default: 'strength',
      when: { background: ['split', 'even'] },
      follows: { background: { even: { label: 'First ability raised by 1' } } },
    }),
    second: f.choice({
      label: 'Ability raised by 1',
      options: ABILITIES,
      default: 'constitution',
      when: { background: ['split', 'even'] },
      follows: { background: { even: { label: 'Second ability raised by 1' } } },
    }),
    third: f.choice({
      label: 'Third ability raised by 1',
      options: ABILITIES,
      default: 'dexterity',
      when: { background: 'even' },
    }),
  },
  outputs: {
    spent: f.integer({ label: 'Points spent (of 27)' }),
    status: f.text({ label: 'Budget' }),
    scores: f.table({
      label: 'Ability scores',
      columns: {
        ability: f.text({ label: 'Ability' }),
        bought: f.integer({ label: 'Bought' }),
        cost: f.integer({ label: 'Cost' }),
        final: f.integer({ label: 'Final score' }),
        modifier: f.text({ label: 'Modifier' }),
      },
    }),
  },
  compute: (i) => {
    const bonus: Partial<Record<Ability, number>> = {};
    if (i.background !== 'none') {
      check(i.first !== i.second, 'Choose a different ability for each increase.', 'second');
      bonus[i.first] = i.background === 'split' ? 2 : 1;
      bonus[i.second] = 1;
      if (i.background === 'even') {
        check(
          i.third !== i.first && i.third !== i.second,
          'Choose a different ability for each increase.',
          'third',
        );
        bonus[i.third] = 1;
      }
    }
    let spent = 0;
    const scores = KEYS.map((k) => {
      const bought = i[k];
      const cost = COST[bought - 8];
      spent += cost;
      const final = Math.min(20, bought + (bonus[k] ?? 0));
      const m = modifier(final);
      return {
        ability: ABILITIES[k],
        bought,
        cost,
        final,
        modifier: m < 0 ? `−${-m}` : `+${m}`,
      };
    });
    const left = BUDGET - spent;
    const status =
      left === 0
        ? 'All 27 points spent'
        : left > 0
          ? `${plural(left, 'point')} left to spend`
          : `${plural(-left, 'point')} over budget`;
    return { spent, status, scores };
  },
  examples: [
    {
      title: 'Standard array spread with +2 and +1',
      inputs: {
        strength: 15,
        dexterity: 14,
        constitution: 13,
        intelligence: 8,
        wisdom: 10,
        charisma: 12,
        background: 'split',
        first: 'strength',
        second: 'constitution',
      },
      outputs: {
        spent: 27,
        status: 'All 27 points spent',
        scores: [
          { cost: 9, final: 17, modifier: '+3' },
          { cost: 7, final: 14, modifier: '+2' },
          { cost: 5, final: 14, modifier: '+2' },
          { cost: 0, final: 8, modifier: '−1' },
          { cost: 2, final: 10, modifier: '+0' },
          { cost: 4, final: 12, modifier: '+1' },
        ],
      },
    },
    {
      title: 'Three 15s, each raised by 1',
      inputs: {
        strength: 15,
        dexterity: 15,
        constitution: 15,
        intelligence: 8,
        wisdom: 8,
        charisma: 8,
        background: 'even',
        first: 'strength',
        second: 'dexterity',
        third: 'constitution',
      },
      outputs: {
        spent: 27,
        scores: [
          { final: 16, modifier: '+3' },
          { final: 16, modifier: '+3' },
          { final: 16, modifier: '+3' },
          { final: 8 },
          { final: 8 },
          { final: 8 },
        ],
      },
    },
    {
      title: 'Points still to spend',
      inputs: {
        strength: 9,
        dexterity: 13,
        constitution: 12,
        intelligence: 14,
        wisdom: 11,
        charisma: 10,
      },
      outputs: { spent: 22, status: '5 points left to spend' },
    },
    {
      title: 'Over budget',
      inputs: {
        strength: 15,
        dexterity: 14,
        constitution: 14,
        intelligence: 10,
        wisdom: 12,
        charisma: 10,
      },
      outputs: { spent: 31, status: '4 points over budget' },
    },
  ],
  refusals: [
    {
      inputs: {
        strength: 10,
        dexterity: 10,
        constitution: 10,
        intelligence: 10,
        wisdom: 10,
        charisma: 10,
        background: 'split',
        first: 'wisdom',
        second: 'wisdom',
      },
      message: 'different ability',
    },
  ],
});
