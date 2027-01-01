import { check, defineFormula, f, round } from 'formulast';

const width = (label: string) =>
  f.number({
    label,
    unit: 'in',
    min: 3,
    max: 20,
    step: 0.5,
    help: 'The nominal width, measured between the bead seats.',
  });
const how = (label: string) =>
  f.choice({
    label,
    default: 'offset',
    options: { offset: 'Offset (ET)', backspace: 'Backspacing' },
  });
const pos = (name: string, by: string) =>
  f.number({
    label: `${name} offset`,
    unit: 'mm',
    min: -150,
    max: 200,
    default: 35,
    help: 'Positive offset tucks the wheel in; negative pushes it out.',
    follows: {
      [by]: {
        backspace: {
          label: `${name} backspacing`,
          unit: 'in',
          min: 0.5,
          max: 20,
          step: 0.05,
          default: 6,
          help: 'From the mounting face to the inner lip of the rim.',
        },
      },
    },
  });

function wheel(w: number, by: string, v: number, flange: number, field: string) {
  const half = (w + flange) / 2;
  const et = by === 'offset' ? v : (v - half) * 25.4;
  const back = half + et / 25.4;
  check(
    back > 0 && back < 2 * half,
    'That puts the mounting face outside the rim. Check the width and position.',
    field,
  );
  return { et, back, front: 2 * half - back };
}

const move = (mm: number, plus: string, minus: string) => {
  const r = round(Math.abs(mm), 1);
  return r === 0 ? 'no change' : `${r} mm ${mm > 0 ? plus : minus}`;
};

export default defineFormula({
  title: 'Wheel offset',
  summary:
    'Converts between wheel offset and backspacing and shows how a new wheel sits compared with the old one.',
  about:
    'Offset is the distance from the wheel’s centerline to its mounting face. Backspacing runs from the mounting face to the inner lip. Because nominal width is measured inside the rim, backspacing adds about an inch for the two flanges. Lowering the offset or adding a spacer moves the whole wheel outward. Widening it with the same offset adds half the extra width on each side. The comparison covers the rim only; a wider tire needs more room.',
  tags: [
    'wheel offset',
    'backspacing',
    'offset to backspacing',
    'backspacing to offset',
    'et offset',
    'wheel fitment',
    'wheel spacer',
    'poke',
    'will these wheels fit',
    'rim width',
  ],
  equation:
    'backspacing (in) = (width + flange allowance) ÷ 2 + offset (mm) ÷ 25.4\ninner edge moves in = change in backspacing\nouter edge moves out = change in front spacing',
  sources: [
    {
      title: 'Wheel sizing: offset (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Wheel_sizing#Offset',
    },
  ],
  caution:
    'Geometry only. Large offset changes affect steering and bearing loads, so confirm clearance and fitment with the wheel or vehicle maker.',
  inputs: {
    oldWidth: width('Current width'),
    oldBy: how('Current wheel measured by'),
    oldPos: pos('Current', 'oldBy'),
    newWidth: width('New width'),
    newBy: how('New wheel measured by'),
    newPos: pos('New', 'newBy'),
    spacer: f.number({
      label: 'Spacer on the new wheel',
      unit: 'mm',
      min: 0,
      max: 100,
      default: 0,
    }),
    flange: f.number({
      label: 'Flange allowance',
      unit: 'in',
      min: 0,
      max: 2,
      step: 0.05,
      default: 1,
      advanced: true,
      help: 'Overall width minus nominal width. One inch is the usual assumption.',
    }),
  },
  outputs: {
    change: f.text({ label: 'New wheel position' }),
    inward: f.number({
      label: 'Inner edge moves inward',
      unit: 'mm',
      decimals: 1,
      help: 'Positive means closer to the suspension.',
    }),
    outward: f.number({
      label: 'Outer edge moves outward',
      unit: 'mm',
      decimals: 1,
      help: 'Positive means closer to the fender.',
    }),
    inwardIn: f.number({ label: 'Inner edge moves inward, inches', unit: 'in', decimals: 2 }),
    outwardIn: f.number({ label: 'Outer edge moves outward, inches', unit: 'in', decimals: 2 }),
    track: f.number({ label: 'Change in track width', unit: 'mm', decimals: 1 }),
    wheels: f.table({
      label: 'Measurements',
      columns: {
        wheel: f.text({ label: 'Wheel' }),
        offset: f.number({ label: 'Offset', unit: 'mm', decimals: 1 }),
        backspace: f.number({ label: 'Backspacing', unit: 'in', decimals: 2 }),
        frontspace: f.number({ label: 'Front spacing', unit: 'in', decimals: 2 }),
      },
    }),
  },
  compute: ({ oldWidth, oldBy, oldPos, newWidth, newBy, newPos, spacer, flange }) => {
    const a = wheel(oldWidth, oldBy, oldPos, flange, 'oldPos');
    const b = wheel(newWidth, newBy, newPos, flange, 'newPos');
    const inward = (b.back - a.back) * 25.4 - spacer;
    const outward = (b.front - a.front) * 25.4 + spacer;
    const row = (name: string, w: typeof a) => ({
      wheel: name,
      offset: w.et,
      backspace: w.back,
      frontspace: w.front,
    });
    const wheels = [row('Current', a), row('New', b)];
    if (spacer > 0)
      wheels.push(
        row('New with spacer', {
          et: b.et - spacer,
          back: b.back - spacer / 25.4,
          front: b.front + spacer / 25.4,
        }),
      );
    const none = round(inward, 1) === 0 && round(outward, 1) === 0;
    return {
      change: none
        ? 'Sits in the same place'
        : `Inside: ${move(inward, 'closer to suspension', 'more clearance')}. Outside: ${move(outward, 'further out', 'further in')}.`,
      inward,
      outward,
      inwardIn: inward / 25.4,
      outwardIn: outward / 25.4,
      track: 2 * (a.et - (b.et - spacer)),
      wheels,
    };
  },
  examples: [
    {
      title: 'Wider wheel with less offset',
      inputs: { oldWidth: 8, oldPos: 45, newWidth: 9, newPos: 35 },
      outputs: {
        inward: 2.7,
        outward: 22.7,
        track: 20,
        wheels: [{ backspace: 6.271653543 }, { backspace: 6.377952756 }],
      },
    },
    {
      title: 'Lower offset for a flush fit',
      inputs: { oldWidth: 8, oldPos: 45, newWidth: 8, newPos: 30 },
      outputs: { inward: -15, outward: 15, track: 30 },
    },
    {
      title: 'One inch of offset',
      inputs: { oldWidth: 8, oldPos: 25.4, newWidth: 10, newPos: -19 },
      outputs: { wheels: [{ backspace: 5.5, frontspace: 3.5 }, { backspace: 4.75 }] },
      tolerance: 0.005,
    },
    {
      title: 'Backspacing to offset',
      inputs: { oldWidth: 8, oldBy: 'backspace', oldPos: 5.5, newWidth: 8.5, newPos: 20 },
      outputs: { wheels: [{ offset: 25.4 }, { backspace: 5.54 }] },
      tolerance: 0.005,
    },
    {
      title: 'Truck wheels by backspacing',
      inputs: {
        oldWidth: 9,
        oldBy: 'backspace',
        oldPos: 5.75,
        newWidth: 10,
        newBy: 'backspace',
        newPos: 4.5,
      },
      outputs: { inwardIn: -1.25, outwardIn: 2.25, wheels: [{ offset: 19.05 }, { offset: -25.4 }] },
    },
    {
      title: 'Adding a 10 mm spacer',
      inputs: { oldWidth: 7.5, oldPos: 40, newWidth: 7.5, newPos: 40, spacer: 10 },
      outputs: { inward: -10, outward: 10, wheels: [{}, {}, { offset: 30 }] },
    },
  ],
  refusals: [
    {
      inputs: { oldWidth: 8, oldBy: 'backspace', oldPos: 12, newWidth: 8 },
      message: 'outside the rim',
    },
  ],
});
