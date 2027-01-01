import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const mode = { width: 1920, height: 1080, refresh: 60, timing: 'none' };

it('keeps compressed video off links without DSC', () => {
  const links = run(formula, { ...mode, dsc: 8 }).links as { link: string; fits: boolean }[];
  expect(links.filter((l) => !l.fits).map((l) => l.link)).toEqual([
    'HDMI 1.4, no DSC',
    'HDMI 2.0, no DSC',
    'DisplayPort 1.1 (HBR), no DSC',
    'DisplayPort 1.2 (HBR2), no DSC',
  ]);
});

it('says when no link fits', () => {
  const big = { width: 16384, height: 16384, refresh: 120, timing: 'none' };
  expect(run(formula, big).hdmi).toBe('None without compression');
  expect(run(formula, { ...big, dsc: 12 }).dp).toBe('None at this compression');
});
