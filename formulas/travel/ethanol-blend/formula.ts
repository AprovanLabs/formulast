import { check, defineFormula, f } from 'formulast';

const vol = { unit: 'gal', follows: { units: { l: { unit: 'L' } } } };

export default defineFormula({
  title: 'Ethanol blend',
  summary: 'Works out how much pump gas and E85 to add to reach a target ethanol content.',
  about:
    'Blending assumes ethanol content mixes in proportion to volume. The fuel already in the tank counts toward the result. E85 sold at the pump can hold anywhere from 51 to 83% ethanol, often less in winter, so test it with an ethanol tester for an accurate blend. The same arithmetic works for any two fuels. Volumes are treated as additive, ignoring the slight contraction when ethanol and gasoline mix.',
  tags: [
    'e85',
    'ethanol blend',
    'e30',
    'e85 mix',
    'flex fuel',
    'how much e85 for e30',
    'ethanol content',
    'fuel mixing',
    'e50',
    'corn',
  ],
  equation:
    'high-ethanol fuel = [(target − low %) × added + (target − tank %) × in tank] ÷ (high % − low %)\nlow-ethanol fuel = added − high-ethanol fuel',
  sources: [
    {
      title: 'US Department of Energy, Ethanol fuel basics',
      url: 'https://afdc.energy.gov/fuels/ethanol-fuel-basics',
    },
  ],
  caution:
    'Run higher ethanol blends only in a flex-fuel vehicle or one tuned and equipped for them.',
  inputs: {
    units: f.choice({ label: 'Units', default: 'gal', options: { gal: 'Gallons', l: 'Liters' } }),
    add: f.number({ label: 'Total fuel to add', ...vol, min: 0.1, max: 10000 }),
    target: f.percent({ label: 'Target ethanol content', min: 0, max: 100 }),
    inTank: f.number({ label: 'Fuel already in the tank', ...vol, min: 0, max: 10000, default: 0 }),
    tankEthanol: f.percent({ label: 'Ethanol content in the tank', min: 0, max: 100, default: 10 }),
    low: f.percent({ label: 'Ethanol in pump gas', min: 0, max: 100, default: 10 }),
    high: f.percent({
      label: 'Ethanol in E85',
      min: 0,
      max: 100,
      default: 85,
      help: 'Pump E85 is often 51 to 83%. Test it if you can.',
    }),
  },
  outputs: {
    highAdd: f.number({ label: 'E85 to add', ...vol, decimals: 2 }),
    lowAdd: f.number({ label: 'Pump gas to add', ...vol, decimals: 2 }),
    total: f.number({ label: 'Fuel in tank afterward', ...vol, decimals: 2 }),
    lowest: f.percent({ label: 'Lowest reachable content', decimals: 1 }),
    highest: f.percent({ label: 'Highest reachable content', decimals: 1 }),
  },
  compute: ({ add, target, inTank, tankEthanol, low, high }) => {
    check(high > low, 'The E85 content must be higher than the pump gas content.', 'high');
    const total = inTank + add;
    const lowest = (inTank * tankEthanol + add * low) / total;
    const highest = (inTank * tankEthanol + add * high) / total;
    check(
      target >= lowest - 1e-9 && target <= highest + 1e-9,
      `With this much fuel you can reach ${lowest.toFixed(1)}% to ${highest.toFixed(1)}%. Change the target or add more fuel.`,
      'target',
    );
    const h = Math.min(
      add,
      Math.max(0, ((target - low) * add + (target - tankEthanol) * inTank) / (high - low)),
    );
    return { highAdd: h, lowAdd: add - h, total, lowest, highest };
  },
  examples: [
    {
      title: 'E30 with some E10 left in the tank',
      inputs: { add: 12, target: 30, inTank: 3 },
      outputs: { highAdd: 4.0, lowAdd: 8.0, total: 15, lowest: 10, highest: 70 },
    },
    {
      title: 'Empty tank, E50',
      inputs: { add: 15, target: 50 },
      outputs: { highAdd: 8, lowAdd: 7 },
    },
    {
      title: 'Winter E85 in liters',
      inputs: { units: 'l', add: 40, target: 30, inTank: 10, high: 70 },
      outputs: { highAdd: 16.66666667, lowAdd: 23.33333333 },
    },
    {
      title: 'Bringing E50 down to E30',
      inputs: { add: 10, target: 30, inTank: 5, tankEthanol: 50 },
      outputs: { highAdd: 1.333333333, lowAdd: 8.666666667 },
    },
  ],
  refusals: [{ inputs: { add: 5, target: 60, inTank: 10 }, message: 'you can reach' }],
});
