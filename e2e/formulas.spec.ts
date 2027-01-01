import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// Every formula renders its first example. `E2E_ONLY=a,b` narrows the run.
const only = process.env.E2E_ONLY ? process.env.E2E_ONLY.split(',').filter(Boolean) : undefined;
const ids = readdirSync(join('dist/catalog/f'))
  .map((f) => f.replace(/\.json$/, ''))
  .filter((id) => !only || only.includes(id));

for (const id of ids)
  test(`${id} renders`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/embed/${id}`);
    await expect(page.frameLocator('iframe').locator('.fx-out')).toBeVisible();
    expect(errors).toEqual([]);
  });
