import { check, f } from 'formulast';
import { inUs } from './shop';

/** Diameter and pitch of a 60° thread, metric or inch. */
export const threadInputs = {
  units: f.choice({
    label: 'Thread system',
    options: { metric: 'Metric (mm)', us: 'Inch (UN)' },
    default: 'metric',
  }),
  diameter: f.number({
    label: 'Major diameter',
    unit: 'mm',
    min: 0.05,
    max: 300,
    follows: inUs({
      unit: 'in',
      help: 'Numbered screws: 0.060 + 0.013 × number, so #10 is 0.190 in.',
    }),
  }),
  pitch: f.number({
    label: 'Pitch',
    unit: 'mm',
    min: 0.2,
    max: 100,
    follows: inUs({ label: 'Threads per inch', unit: 'TPI' }),
  }),
};

/** Pitch in the working unit, checked against the diameter. */
export function pitchOf(units: 'metric' | 'us', d: number, pitch: number) {
  const p = units === 'us' ? 1 / pitch : pitch;
  check(p <= d / 2, 'That pitch is too coarse for this diameter.', 'pitch');
  return p;
}

/** Height of the sharp V of a 60° thread, per unit of pitch. */
export const H = Math.sqrt(3) / 2;
