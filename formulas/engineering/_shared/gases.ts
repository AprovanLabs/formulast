import { f } from 'formulast';
import { need, only } from './fields';

// Molar mass in g/mol and heat capacity ratio near 300 K.
const GASES = {
  air: ['Air', 28.96, 1.4],
  nitrogen: ['Nitrogen', 28.013, 1.4],
  oxygen: ['Oxygen', 31.999, 1.395],
  argon: ['Argon', 39.948, 1.667],
  helium: ['Helium', 4.0026, 1.667],
  hydrogen: ['Hydrogen', 2.016, 1.405],
  co2: ['Carbon dioxide', 44.01, 1.289],
  methane: ['Methane', 16.043, 1.304],
  custom: ['Custom gas', 0, 0],
} as const;
export type Gas = keyof typeof GASES;

export const gasInputs = {
  gas: f.choice({
    label: 'Gas',
    default: 'air',
    options: Object.fromEntries(Object.entries(GASES).map(([k, v]) => [k, v[0]])) as Record<
      Gas,
      string
    >,
  }),
  molar: only({ gas: 'custom' }, 'Molar mass', 'g/mol', 1, 500),
  gamma: only({ gas: 'custom' }, 'Heat capacity ratio k = cp/cv', '', 1.01, 1.67, { step: 0.01 }),
};

export function gasOf(gas: Gas, molar: number | null, gamma: number | null) {
  if (gas !== 'custom') return { M: GASES[gas][1] as number, k: GASES[gas][2] as number };
  return {
    M: need(molar, 'molar', 'the molar mass'),
    k: need(gamma, 'gamma', 'the heat capacity ratio'),
  };
}
