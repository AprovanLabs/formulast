export const DIGITS = [
  'black',
  'brown',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
  'gray',
  'white',
] as const;

export const SWATCH: Record<string, string> = {
  black: '#18181b',
  brown: '#7e4b26',
  red: '#d92d20',
  orange: '#f08a24',
  yellow: '#f2d024',
  green: '#2e9e4f',
  blue: '#2563c9',
  violet: '#8b3fd1',
  gray: '#8a8a93',
  white: '#ffffff',
  gold: '#c9a227',
  silver: '#c0c4c8',
  pink: '#f4a6b8',
};

export const NAMES: Record<string, string> = Object.fromEntries(
  Object.keys(SWATCH).map((k) => [k, k[0].toUpperCase() + k.slice(1)]),
);

export const pick = (keys: readonly string[], suffix?: (k: string) => string) =>
  Object.fromEntries(keys.map((k) => [k, suffix ? `${NAMES[k]} (${suffix(k)})` : NAMES[k]]));
