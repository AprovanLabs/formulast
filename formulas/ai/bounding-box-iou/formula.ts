import { check, defineFormula, f } from 'formulast';
import { compare, type Raw, toBox } from './boxes';

const num = (label: string, xywh: string, cxcywh: string) =>
  f.number({
    label,
    min: -1e7,
    max: 1e7,
    follows: { format: { xywh: { label: xywh }, cxcywh: { label: cxcywh } } },
  });
const cols = () => ({
  a: num('Left', 'Left', 'Center x'),
  b: num('Top', 'Top', 'Center y'),
  c: num('Right', 'Width', 'Width'),
  d: num('Bottom', 'Height', 'Height'),
});

export default defineFormula({
  title: 'Bounding box IoU',
  summary: 'Measures the overlap of bounding boxes and matches detections to ground truth.',
  about:
    'Intersection over union (IoU) divides the area two boxes share by the area either one covers. Object detectors usually count a detection as correct at 0.5 or more. Generalized IoU also penalizes the gap between boxes that don’t touch, so it runs from −1 to 1. With several boxes, detections are taken in order of confidence and each claims the unmatched ground-truth box it overlaps most, as in the PASCAL VOC and COCO evaluations. Areas use plain coordinate differences, without the extra pixel some older tools add. Boxes are axis-aligned and treated as one class.',
  tags: [
    'iou',
    'intersection over union',
    'jaccard index',
    'giou',
    'object detection',
    'bounding box',
    'dice coefficient',
    'how to calculate iou',
  ],
  equation:
    'IoU = |A ∩ B| ÷ |A ∪ B|\nGIoU = IoU − (|C| − |A ∪ B|) ÷ |C|, C the smallest enclosing box\nDice = 2|A ∩ B| ÷ (|A| + |B|)',
  sources: [
    {
      title: 'Everingham et al., The PASCAL Visual Object Classes (VOC) Challenge (2010)',
      url: 'https://doi.org/10.1007/s11263-009-0275-4',
    },
    {
      title: 'Rezatofighi et al., Generalized Intersection over Union (2019)',
      url: 'https://arxiv.org/abs/1902.09630',
    },
  ],
  inputs: {
    format: f.choice({
      label: 'Box format',
      default: 'xyxy',
      options: {
        xyxy: 'Corners (x1, y1, x2, y2)',
        xywh: 'Corner and size (x, y, w, h)',
        cxcywh: 'Center and size (cx, cy, w, h)',
      },
    }),
    truth: f.table({ label: 'Ground-truth boxes', columns: cols(), min: 1, max: 50 }),
    predicted: f.table({
      label: 'Predicted boxes',
      columns: { ...cols(), score: f.number({ label: 'Confidence', min: 0, max: 1, default: 1 }) },
      min: 1,
      max: 50,
    }),
    threshold: f.number({ label: 'IoU threshold', min: 0.01, max: 1, step: 0.05, default: 0.5 }),
  },
  outputs: {
    iou: f.optional(f.number({ label: 'IoU', decimals: 4 })),
    f1: f.optional(f.number({ label: 'F1', decimals: 4 })),
    giou: f.optional(f.number({ label: 'Generalized IoU', decimals: 4 })),
    dice: f.optional(f.number({ label: 'Dice coefficient', decimals: 4 })),
    inter: f.optional(f.number({ label: 'Intersection area' })),
    union: f.optional(f.number({ label: 'Union area' })),
    tp: f.integer({ label: 'Matched detections' }),
    fp: f.integer({ label: 'False detections' }),
    fn: f.integer({ label: 'Missed objects' }),
    precision: f.percent({ label: 'Precision', decimals: 1 }),
    recall: f.percent({ label: 'Recall', decimals: 1 }),
    meanIou: f.optional(f.number({ label: 'Mean IoU of matches', decimals: 4 })),
    lead: f.text({ label: 'Leading result' }),
    matches: f.table({
      label: 'Matches',
      columns: {
        pred: f.integer({ label: 'Prediction' }),
        target: f.optional(f.integer({ label: 'Ground truth' })),
        overlap: f.number({ label: 'IoU', decimals: 3 }),
        ok: f.boolean({ label: 'Match' }),
      },
    }),
  },
  headline: 'lead',
  compute: ({ format, truth, predicted, threshold }) => {
    const read = (rows: Raw[], field: string) =>
      rows.map((r, j) => {
        const b = toBox(r, format);
        check(
          b[2] - b[0] > 1e-9 && b[3] - b[1] > 1e-9,
          `Box ${j + 1} needs a positive width and height.`,
          field,
        );
        return b;
      });
    const T = read(truth, 'truth');
    const P = read(predicted, 'predicted');
    const grid = P.map((p) => T.map((t) => compare(p, t).iou));
    const taken = T.map(() => false);
    const order = P.map((_, j) => j).sort(
      (x, y) => predicted[y].score - predicted[x].score || x - y,
    );
    const matches = P.map((_, j) => ({
      pred: j + 1,
      target: null as number | null,
      overlap: 0,
      ok: false,
    }));
    let tp = 0;
    let total = 0;
    for (const j of order) {
      let best = -1;
      for (let t = 0; t < T.length; t++)
        if (
          !taken[t] &&
          grid[j][t] >= threshold - 1e-12 &&
          (best < 0 || grid[j][t] >= grid[j][best])
        )
          best = t;
      if (best >= 0) {
        taken[best] = true;
        tp++;
        total += grid[j][best];
        matches[j] = { pred: j + 1, target: best + 1, overlap: grid[j][best], ok: true };
      } else matches[j].overlap = Math.max(...grid[j]);
    }
    const single = T.length === 1 && P.length === 1;
    return {
      ...(single
        ? compare(P[0], T[0])
        : { iou: null, giou: null, dice: null, inter: null, union: null }),
      lead: single ? 'iou' : 'f1',
      f1: single ? null : (2 * tp) / (T.length + P.length),
      tp,
      fp: P.length - tp,
      fn: T.length - tp,
      precision: (tp / P.length) * 100,
      recall: (tp / T.length) * 100,
      meanIou: tp && !single ? total / tp : null,
      matches,
    };
  },
  examples: [
    {
      title: 'Two overlapping boxes',
      inputs: {
        truth: [{ a: 100, b: 80, c: 300, d: 260 }],
        predicted: [{ a: 140, b: 100, c: 340, d: 300 }],
      },
      outputs: {
        iou: 0.5079365079,
        giou: 0.4624819625,
        dice: 0.6736842105,
        inter: 25600,
        union: 50400,
        tp: 1,
      },
    },
    {
      title: 'Matching three detections',
      inputs: {
        truth: [
          { a: 50, b: 60, c: 200, d: 220 },
          { a: 260, b: 100, c: 400, d: 300 },
          { a: 420, b: 40, c: 560, d: 160 },
        ],
        predicted: [
          { a: 60, b: 70, c: 210, d: 230, score: 0.9 },
          { a: 250, b: 120, c: 380, d: 310, score: 0.8 },
          { a: 70, b: 80, c: 220, d: 240, score: 0.6 },
        ],
      },
      outputs: {
        tp: 2,
        fp: 1,
        fn: 1,
        f1: 0.6666666667,
        meanIou: 0.7361557699,
        matches: [{ target: 1 }, { target: 2 }, { target: null, ok: false }],
      },
    },
    {
      title: 'Boxes that don’t touch',
      inputs: {
        format: 'xywh',
        truth: [{ a: 0, b: 0, c: 2, d: 2 }],
        predicted: [{ a: 3, b: 0, c: 2, d: 2 }],
      },
      outputs: { iou: 0, giou: -0.2, dice: 0, inter: 0, union: 8 },
    },
    {
      title: 'Normalized center format',
      inputs: {
        format: 'cxcywh',
        truth: [{ a: 0.5, b: 0.5, c: 0.4, d: 0.4 }],
        predicted: [{ a: 0.6, b: 0.5, c: 0.4, d: 0.2 }],
      },
      outputs: { iou: 0.3333333333, giou: 0.2333333333, dice: 0.5, inter: 0.06, union: 0.18 },
    },
  ],
  refusals: [
    {
      inputs: { truth: [{ a: 5, b: 0, c: 1, d: 4 }], predicted: [{ a: 0, b: 0, c: 1, d: 1 }] },
      message: 'positive width',
    },
  ],
});
