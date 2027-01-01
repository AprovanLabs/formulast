import { check, f, type When } from 'formulast';

export const M_PER_FT = 0.3048;
export const KG_PER_LB = 0.45359237;
export const M3_PER_FT3 = M_PER_FT ** 3;

/** A value that only one branch of the form asks for. */
export function need<T>(v: T | null, label: string, field: string): T {
  check(v !== null, `Enter ${label}.`, field);
  return v;
}

export const units = () =>
  f.choice({
    label: 'Units',
    default: 'us',
    options: { us: 'US (inches, feet, acres)', metric: 'Metric (cm, m, hectares)' },
  });

interface Opts {
  label: string;
  min: number;
  max: number;
  default?: number;
  help?: string;
  step?: number;
  when?: When;
  advanced?: boolean;
}

/** A number whose unit, and optionally range and default, follow the `units` input. */
export const measure = (
  us: string,
  metric: string,
  o: Opts,
  m: { min?: number; max?: number; default?: number; help?: string; label?: string } = {},
) => f.number({ ...o, unit: us, follows: { units: { metric: { unit: metric, ...m } } } });

/** A result whose unit follows the `units` input. */
export const result = (
  label: string,
  us: string,
  metric: string,
  decimals = 1,
  more: { label?: string; decimals?: number } = {},
) =>
  f.number({
    label,
    unit: us,
    decimals,
    follows: { units: { metric: { unit: metric, ...more } } },
  });

/** Cross-section of a stem: in² → ft² for US units, cm² → m² for metric. */
export const section = (d: number, us: boolean) => ((Math.PI / 4) * d * d) / (us ? 144 : 10000);

export type Rule = 'doyle' | 'scribner' | 'international';
export const ruleChoice = () =>
  f.choice({
    label: 'Log rule',
    default: 'doyle',
    options: { doyle: 'Doyle', scribner: 'Scribner', international: 'International ¼-inch' },
  });

export const FNR = {
  title: 'Purdue Extension FNR-191: Log and Tree Scaling Techniques',
  url: 'https://extension.purdue.edu/extmedia/fnr/fnr-191.pdf',
};

/** Turns a record of [name, ...values] into choice options. */
export const names = <K extends string>(t: Record<K, readonly [string, ...unknown[]]>) =>
  Object.fromEntries(Object.entries(t).map(([k, v]) => [k, (v as [string])[0]])) as Record<
    K,
    string
  >;

export const OSU = {
  title: 'Oregon State University Extension EM 9058: Measuring Your Trees',
  url: 'https://extension.oregonstate.edu/catalog/pub/em-9058-measuring-your-trees',
};
export const DENDROMETRY = {
  title: 'Strimbu, B. M. Dendrometry Field Manual. Louisiana Tech University',
  url: 'https://ir.library.oregonstate.edu/downloads/ng451r22g?locale=en',
};
