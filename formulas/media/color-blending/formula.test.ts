import { run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const blend = (layer: string, opacity: number, background: string, mode = 'normal') =>
  run(formula, { layer, opacity, background, mode }).result;

describe('color blending', () => {
  it('matches reference overlay and soft light results', () => {
    expect(blend('#ff8000', 75, '#3366cc', 'overlay')).toBe('#5966a6');
    expect(blend('#e0a020', 80, '#2040a0', 'softLight')).toBe('#424d7c');
  });

  it('keeps the background at 0% in every mode', () => {
    for (const mode of Object.keys(formula.spec.inputs.mode.options!))
      expect(blend('#c86432', 0, '#3366cc', mode)).toBe('#3366cc');
  });

  it('follows the defining cases of each mode', () => {
    expect(blend('#ffffff', 100, '#3366cc', 'multiply')).toBe('#3366cc');
    expect(blend('#000000', 100, '#3366cc', 'screen')).toBe('#3366cc');
    expect(blend('#ffffff', 100, '#3366cc', 'difference')).toBe('#cc9933');
    expect(blend('#000000', 100, '#3366cc', 'colorDodge')).toBe('#3366cc');
    expect(blend('#ffffff', 100, '#3366cc', 'colorBurn')).toBe('#3366cc');
    expect(blend('#ff0000', 100, '#00ff00', 'lighten')).toBe('#ffff00');
    expect(blend('#ff0000', 100, '#00ff00', 'darken')).toBe('#000000');
  });
});
