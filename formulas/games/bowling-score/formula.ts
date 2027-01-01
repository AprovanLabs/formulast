import { defineFormula, f, plural } from 'formulast';
import { readRolls, scoreGame } from './score';

export default defineFormula({
  title: 'Bowling score',
  summary: 'Scores a game of ten-pin bowling frame by frame from the rolls so far.',
  about:
    'Enter rolls in order, either as scorecard marks (X for a strike, / for a spare, - for a miss) or as pin counts separated by spaces. A strike earns 10 plus the next two rolls, and a spare earns 10 plus the next roll, so those frames stay unscored until the bonus rolls are in. A strike in the tenth frame earns two more rolls there and a spare earns one. A “10” on its own counts as ten pins; write 1- for one pin followed by a miss. Fouls, written F, count as zero. The strike and spare counts include bonus rolls in the tenth frame.',
  tags: [
    'bowling',
    'ten-pin bowling',
    'bowling scorecard',
    'strike',
    'spare',
    'tenth frame',
    'how to score bowling',
  ],
  equation:
    'strike = 10 + next two rolls\nspare = 10 + next roll\nopen frame = pins knocked down\ntenth frame = all pins knocked down in that frame',
  sources: [{ title: 'USBC, Keeping Score', url: 'https://bowl.com/keeping-score' }],
  inputs: {
    rolls: f.text({
      label: 'Rolls',
      maxLength: 200,
      help: 'For example X 7/ 9- or 10 7 3 9 0.',
    }),
  },
  outputs: {
    total: f.integer({
      label: 'Score so far',
      help: 'The total of every frame whose score is settled.',
    }),
    status: f.text({ label: 'Status' }),
    best: f.optional(
      f.integer({
        label: 'Highest possible final score',
        help: 'If every remaining roll knocks down all standing pins.',
      }),
    ),
    strikes: f.integer({ label: 'Strikes' }),
    spares: f.integer({ label: 'Spares' }),
    open: f.integer({ label: 'Open frames' }),
    frames: f.table({
      label: 'Scorecard',
      columns: {
        frame: f.integer({ label: 'Frame' }),
        marks: f.text({ label: 'Rolls' }),
        points: f.optional(f.integer({ label: 'Frame score' })),
        total: f.optional(f.integer({ label: 'Running total' })),
      },
    }),
  },
  compute: ({ rolls }) => {
    const g = scoreGame(readRolls(rolls));
    const status = g.over
      ? 'Game over'
      : g.pending
        ? `In progress, ${plural(g.pending, 'frame')} waiting to be scored`
        : `In progress, frame ${g.frames.length + 1} next`;
    return {
      total: g.total,
      status,
      best: g.over ? null : g.best,
      strikes: g.strikes,
      spares: g.spares,
      open: g.open,
      frames: g.frames,
    };
  },
  examples: [
    {
      title: 'USBC’s sample game',
      inputs: { rolls: '8- 5/ 35 81 71 X 9/ X X 8/6' },
      outputs: {
        total: 150,
        status: 'Game over',
        strikes: 3,
        spares: 3,
        open: 4,
        frames: [8, 21, 29, 38, 46, 66, 86, 114, 134, 150].map((total) => ({ total })),
      },
    },
    {
      title: 'Perfect game',
      inputs: { rolls: 'X X X X X X X X X XXX' },
      outputs: { total: 300, strikes: 12, best: null },
    },
    {
      title: 'Midgame, waiting on bonus rolls',
      inputs: { rolls: '7 2 10 6 4 10' },
      outputs: {
        total: 49,
        status: 'In progress, 1 frame waiting to be scored',
        best: 259,
        frames: [
          { marks: '72', total: 9 },
          { marks: 'X', total: 29 },
          { marks: '6/', total: 49 },
          { marks: 'X', total: null },
        ],
      },
    },
    {
      title: 'All spares',
      inputs: { rolls: '5/ 5/ 5/ 5/ 5/ 5/ 5/ 5/ 5/ 5/5' },
      outputs: { total: 150, spares: 10, strikes: 0 },
    },
  ],
  refusals: [
    { inputs: { rolls: '7 5' }, message: 'too many' },
    { inputs: { rolls: 'XXXXXXXXXXXXX' }, message: 'already over' },
  ],
});
