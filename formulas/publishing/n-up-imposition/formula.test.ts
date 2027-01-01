import { expect, it } from 'vitest';
import { bestLayout, extent } from './layout';

it('keeps mixed layouts inside the sheet and never below a single grid', () => {
  for (let w = 2; w < 12; w += 0.7)
    for (let h = 1.5; h < 10; h += 0.9) {
      const one = bestLayout(23, 35, w, h, 0.2, 'turn');
      const mix = bestLayout(23, 35, w, h, 0.2, 'mixed');
      const e = extent(mix, 0.2);
      expect(mix.count).toBeGreaterThanOrEqual(one.count);
      expect(e.w).toBeLessThanOrEqual(23 + 1e-9);
      expect(e.h).toBeLessThanOrEqual(35 + 1e-9);
    }
});
