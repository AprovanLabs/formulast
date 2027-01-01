import { check, defineFormula, f } from 'formulast';

/** Degrees turned per mouse count at sensitivity 1. */
const GAMES = {
  cs2: { name: 'Counter-Strike 2', yaw: 0.022 },
  valorant: { name: 'Valorant', yaw: 0.07 },
  apex: { name: 'Apex Legends', yaw: 0.022 },
  overwatch: { name: 'Overwatch 2', yaw: 0.0066 },
  cod: { name: 'Call of Duty', yaw: 0.0066 },
  fortnite: { name: 'Fortnite (percent)', yaw: 0.005555 },
  r6: { name: 'Rainbow Six Siege', yaw: (0.0001 * 180) / Math.PI },
  tf2: { name: 'Team Fortress 2', yaw: 0.022 },
  quake: { name: 'Quake', yaw: 0.022 },
};
type Game = keyof typeof GAMES;
const keys = Object.keys(GAMES) as Game[];
const options = {
  ...(Object.fromEntries(keys.map((k) => [k, GAMES[k].name])) as Record<Game, string>),
  custom: 'Custom yaw',
};
const inches = { units: { us: { unit: 'in' } } };

export default defineFormula({
  title: 'Mouse sensitivity',
  summary:
    'Works out eDPI and the mouse distance for a full turn, and matches that sensitivity in other games.',
  about:
    'Enter either your in-game sensitivity or the distance you want for a full 360° turn. Each game turns the view by a fixed angle, its yaw, for every mouse count. Matching keeps the distance for a full turn the same, so your hand moves equally far in every game. eDPI is DPI times sensitivity and only compares setups within games that share a yaw. Most yaw values are community measurements for hip fire with default settings; KovaaK’s lists 0.06996 for Valorant, under 0.1% from the 0.07 used here. Scoped aim, mouse acceleration, and games with curved sensitivity scales are outside this method. For Fortnite, enter the percentage as a number, such as 8 for 8%. Rainbow Six Siege assumes the default 0.02 multiplier.',
  tags: [
    'edpi',
    'cm/360',
    'sensitivity converter',
    'dpi',
    'aim',
    'fps',
    'valorant',
    'cs2',
    'what is my cm per 360',
  ],
  equation:
    'eDPI = DPI × sensitivity\ninches per 360° = 360 ÷ (DPI × sensitivity × yaw)\ncm per 360° = inches per 360° × 2.54\nnew sensitivity = sensitivity × (yaw ÷ new yaw) × (DPI ÷ new DPI)',
  sources: [
    { title: 'KovaaK, Sensitivity Matcher', url: 'https://www.kovaak.com/sensitivity-matcher/' },
    {
      title: 'KovaaK’s, Mouse Sens Converter',
      url: 'https://kovaaks.com/kovaaks/sens-converter',
    },
    {
      title: 'ScrollTest, Game sensitivity: yaw values and their sources',
      url: 'https://www.scrolltest.io/methodology',
    },
  ],
  inputs: {
    game: f.choice({ label: 'Game', options, default: 'cs2' }),
    customYaw: f.optional(
      f.number({
        label: 'Yaw',
        unit: '° per count',
        min: 0.0001,
        max: 10,
        when: { game: 'custom' },
        help: 'Degrees the view turns per mouse count at sensitivity 1.',
      }),
    ),
    dpi: f.number({ label: 'Mouse DPI', min: 50, max: 50000 }),
    sensitivity: f.optional(
      f.number({
        label: 'In-game sensitivity',
        min: 0.001,
        max: 1000,
        help: 'Fill in this or the distance per full turn.',
      }),
    ),
    distance: f.optional(
      f.number({
        label: 'Distance per full turn',
        unit: 'cm',
        min: 0.5,
        max: 1000,
        follows: { units: { us: { unit: 'in', min: 0.2, max: 400 } } },
      }),
    ),
    newDpi: f.optional(
      f.number({
        label: 'New DPI for matched settings',
        min: 50,
        max: 50000,
        help: 'Leave empty to keep the same DPI.',
      }),
    ),
    units: f.choice({
      label: 'Distance unit',
      options: { metric: 'Centimeters', us: 'Inches' },
      default: 'metric',
    }),
  },
  outputs: {
    lead: f.text({ label: 'Leading result' }),
    turn: f.number({ label: 'Distance per full turn', unit: 'cm', decimals: 2, follows: inches }),
    setting: f.number({ label: 'In-game sensitivity', decimals: 3 }),
    edpi: f.number({ label: 'eDPI', decimals: 1 }),
    matches: f.table({
      label: 'Matched sensitivity in each game',
      help: 'Each setting gives the same distance per full turn, at the new DPI if you entered one.',
      columns: {
        name: f.text({ label: 'Game' }),
        value: f.number({ label: 'Sensitivity', decimals: 3 }),
        matchedEdpi: f.number({ label: 'eDPI', decimals: 1 }),
      },
    }),
  },
  headline: 'lead',
  solve: { inputs: ['sensitivity', 'distance'], count: 1 },
  compute: ({ game, customYaw, dpi, sensitivity, distance, newDpi, units }) => {
    check(
      (sensitivity === null) !== (distance === null),
      'Enter either a sensitivity or a distance per full turn.',
      'sensitivity',
    );
    let yaw: number;
    if (game === 'custom') {
      check(customYaw !== null, 'Enter the game’s yaw in degrees per count.', 'customYaw');
      yaw = customYaw;
    } else yaw = GAMES[game].yaw;
    const perInch = units === 'us' ? 1 : 2.54;
    // Degrees turned per inch of mouse travel.
    const rate = sensitivity !== null ? dpi * sensitivity * yaw : 360 / (distance! / perInch);
    const setting = sensitivity ?? rate / (dpi * yaw);
    const target = newDpi ?? dpi;
    const row = (name: string, y: number) => ({
      name,
      value: rate / (target * y),
      matchedEdpi: rate / y,
    });
    const matches = keys.map((k) => row(GAMES[k].name, GAMES[k].yaw));
    if (game === 'custom') matches.unshift(row('Custom yaw', yaw));
    return {
      lead: sensitivity !== null ? 'turn' : 'setting',
      turn: distance ?? (360 / rate) * perInch,
      setting,
      edpi: dpi * setting,
      matches,
    };
  },
  examples: [
    {
      title: 'Counter-Strike 2 at 800 DPI',
      inputs: { game: 'cs2', dpi: 800, sensitivity: 1.2 },
      outputs: {
        turn: 43.29545,
        edpi: 960,
        matches: [
          { value: 1.2 },
          { value: 0.377143 },
          { value: 1.2 },
          { value: 4 },
          { value: 4 },
          { value: 4.752475 },
          { value: 4.607669 },
          { value: 1.2 },
          { value: 1.2 },
        ],
      },
      tolerance: 0.00001,
    },
    {
      title: 'Quake 1.5 becomes Overwatch 5',
      inputs: { game: 'quake', dpi: 400, sensitivity: 1.5 },
      outputs: {
        turn: 69.27273,
        matches: [{}, {}, {}, { name: 'Overwatch 2', value: 5 }, {}, {}, {}, {}, {}],
      },
      tolerance: 0.00001,
    },
    {
      title: 'Valorant setting for 40 cm per turn',
      inputs: { game: 'valorant', dpi: 800, distance: 40 },
      outputs: { lead: 'setting', setting: 0.408214, edpi: 326.57143 },
      tolerance: 0.00001,
    },
    {
      title: 'Doubling DPI, shown in inches',
      inputs: { game: 'cs2', dpi: 800, sensitivity: 1, newDpi: 1600, units: 'us' },
      outputs: {
        turn: 20.45455,
        edpi: 800,
        matches: [{ value: 0.5, matchedEdpi: 800 }, {}, {}, {}, {}, {}, {}, {}, {}],
      },
      tolerance: 0.00001,
    },
    {
      title: 'A game with a custom yaw',
      inputs: { game: 'custom', customYaw: 0.01, dpi: 1600, sensitivity: 2 },
      outputs: { turn: 28.575, edpi: 3200 },
    },
  ],
  refusals: [
    { inputs: { dpi: 800 }, message: 'either' },
    { inputs: { game: 'custom', dpi: 800, sensitivity: 1 }, message: 'yaw' },
  ],
});
