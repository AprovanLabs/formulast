import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Ration blend',
  summary: 'Mixes two feeds to hit a protein or other nutrient target using the Pearson square.',
  about:
    'The Pearson square finds the proportions of two ingredients that average out to a target. Each feed’s share is the gap between the target and the other feed. It works for crude protein, energy, dry matter, or any nutrient given as a concentration, provided both feeds and the target are on the same basis, all dry matter or all as fed. The batch can be in any weight unit. Balancing one nutrient does not balance a whole ration, so check energy, minerals, and fiber separately.',
  tags: [
    'pearson square',
    'ration',
    'feed mix',
    'crude protein',
    'feed',
    'livestock',
    'how to mix feed',
    'blending',
  ],
  equation: 'share of A = (target − B) ÷ (A − B)\nshare of B = 1 − share of A',
  sources: [
    {
      title: 'Ohio 4-H: Pearson Square Example Scenario',
      url: 'https://ohio4h.org/sites/ohio4h/files/imce/animal_science/Feed_Kits/Pearson%20Square%20Example%20Scenario.pdf',
    },
  ],
  inputs: {
    feedA: f.percent({ label: 'Nutrient in feed A', min: 0, max: 100 }),
    feedB: f.percent({ label: 'Nutrient in feed B', min: 0, max: 100 }),
    target: f.percent({ label: 'Target nutrient level', min: 0, max: 100 }),
    batch: f.number({
      label: 'Batch size',
      min: 0.01,
      max: 1e9,
      default: 2000,
      help: 'In any weight unit, such as pounds or kilograms.',
    }),
    priceA: f.optional(
      f.money({
        label: 'Price of feed A',
        min: 0,
        max: 1e6,
        help: 'Optional. Use the same unit for both prices, such as per ton.',
      }),
    ),
    priceB: f.optional(f.money({ label: 'Price of feed B', min: 0, max: 1e6 })),
  },
  outputs: {
    shareA: f.percent({ label: 'Share of feed A', decimals: 1 }),
    shareB: f.percent({ label: 'Share of feed B', decimals: 1 }),
    amountA: f.number({ label: 'Amount of feed A', decimals: 1 }),
    amountB: f.number({ label: 'Amount of feed B', decimals: 1 }),
    partsA: f.number({ label: 'Pearson square parts of A', decimals: 2 }),
    partsB: f.number({ label: 'Pearson square parts of B', decimals: 2 }),
    blendPrice: f.optional(f.money({ label: 'Price of the blend' })),
  },
  compute: ({ feedA, feedB, target, batch, priceA, priceB }) => {
    check(feedA !== feedB, 'The two feeds need different nutrient levels.', 'feedB');
    check(
      target >= Math.min(feedA, feedB) && target <= Math.max(feedA, feedB),
      'The target must lie between the levels of the two feeds.',
      'target',
    );
    const a = (target - feedB) / (feedA - feedB);
    return {
      shareA: a * 100,
      shareB: (1 - a) * 100,
      amountA: a * batch,
      amountB: (1 - a) * batch,
      partsA: Math.abs(target - feedB),
      partsB: Math.abs(feedA - target),
      blendPrice: priceA === null || priceB === null ? null : a * priceA + (1 - a) * priceB,
    };
  },
  examples: [
    {
      title: 'Corn and soybean meal to 18% protein',
      inputs: { feedA: 9, feedB: 45, target: 18, priceA: 180, priceB: 380 },
      outputs: {
        shareA: 75,
        shareB: 25,
        amountA: 1500,
        amountB: 500,
        partsA: 27,
        partsB: 9,
        blendPrice: 230,
      },
    },
    {
      title: 'Grain and meal to 16% protein',
      inputs: { feedA: 10.3, feedB: 44, target: 16, batch: 1000 },
      outputs: {
        shareA: 83.08605341,
        shareB: 16.91394659,
        amountA: 830.8605341,
        amountB: 169.1394659,
        partsA: 28,
        partsB: 5.7,
      },
    },
    {
      title: 'Richer feed entered first',
      inputs: { feedA: 20, feedB: 8, target: 14, batch: 500 },
      outputs: { shareA: 50, shareB: 50, amountA: 250, amountB: 250, partsA: 6, partsB: 6 },
    },
  ],
  refusals: [{ inputs: { feedA: 9, feedB: 45, target: 50 }, message: 'between' }],
});
