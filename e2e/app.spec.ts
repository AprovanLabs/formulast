import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page, test } from '@playwright/test';

const widget = (page: Page) => page.frameLocator('.frame iframe');
const out = (page: Page, name: string) => widget(page).locator(`[data-output="${name}"]`);
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('finds a formula and uses it @phone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole('searchbox').fill('loan payment');
  await expect(page).toHaveURL(/q=loan/);
  await page.locator('.rows a[href="/formulas/loan-payment"]').click();
  await expect(out(page, 'payment')).toHaveText('$1,798.65');

  await widget(page).getByLabel('Loan amount').fill('200,000');
  await expect(out(page, 'payment')).toHaveText('$1,199.10');
  await expect(page).toHaveURL(/principal=200000/);
  await page.reload();
  await expect(out(page, 'payment')).toHaveText('$1,199.10');

  await widget(page).getByLabel('Term').fill('0');
  await expect(widget(page).getByText('Must be at least 1.')).toBeVisible();
  await page.getByRole('button', { name: 'Interest-free', exact: true }).click();
  await expect(out(page, 'payment')).toHaveText('$500.00');
  await widget(page).getByText('Show yearly schedule').click();
  await expect(widget(page).getByRole('table')).toBeVisible();
  expect(await fits(page)).toBe(true);

  await page.getByRole('tab', { name: 'Use from an agent' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('finance.loanPayment');
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('loan payment');
  expect(errors).toEqual([]);
});

test('browses a category and handles no results @phone', async ({ page, isMobile }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Categories' })
    .getByRole('link', { name: /Business and accounting/ })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Business and accounting');
  expect(await fits(page)).toBe(true);
  if (isMobile) await expect(page.getByLabel('Category')).toHaveValue('business');
  await expect(page.locator('.rows a[href="/formulas/current-ratio"]')).toBeVisible();
  await page.getByRole('searchbox').fill('qqqzzz');
  await expect(page.getByText('Nothing matches')).toBeVisible();
  await page.getByRole('link', { name: 'Search all categories' }).click();
  await expect(page).toHaveURL(/\/\?q=qqqzzz/);
});

test('edits tables, lists, dates, and custom views', async ({ page }) => {
  await page.goto('/formulas/recipe-scaling');
  await widget(page).getByRole('button', { name: 'Add row' }).click();
  await widget(page).getByLabel('Ingredient, row 5').fill('Salt');
  await widget(page).getByLabel('Quantity, row 5').fill('1');
  await expect(widget(page).locator('.fx-table')).toContainText('Salt1.5');
  await widget(page).getByRole('button', { name: 'Remove row 5' }).click();
  await expect(widget(page).locator('.fx-table')).not.toContainText('Salt');

  await page.goto('/formulas/descriptive-statistics');
  await widget(page).getByLabel('Numbers').fill('1, 2, 6');
  await expect(out(page, 'average')).toHaveText('3');

  await page.goto('/formulas/business-days');
  await widget(page).getByLabel('End date', { exact: true }).fill('2026-01-01');
  await expect(widget(page).getByText('must be on or after')).toBeVisible();
  await widget(page).getByLabel('End date', { exact: true }).fill('2027-01-08');
  await expect(out(page, 'workdays')).toHaveText('5 days');

  await page.goto('/formulas/color-contrast');
  await widget(page).getByRole('button', { name: 'Swap colors' }).click();
  await expect(widget(page).getByLabel('Text color')).toHaveValue('#ffffff');
});

test('resets inputs a later example omits to their defaults', async ({ page }) => {
  await page.goto('/formulas/compound-interest');
  await expect(out(page, 'balance')).toHaveText('$171,714.31');
  const later = page.getByRole('button', { name: 'Lump sum, yearly', exact: true });
  await later.click();
  await expect(out(page, 'balance')).toHaveText('$1,210.00');
  await expect(widget(page).getByLabel('Monthly deposit')).toHaveValue('0');
  await expect(later).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/monthly=0/);
  await page.reload();
  await expect(out(page, 'balance')).toHaveText('$1,210.00');
  await expect(later).toHaveAttribute('aria-pressed', 'true');
});

test('copies results and links', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/formulas/current-ratio?currentAssets=300000');
  await expect(out(page, 'ratio')).toHaveText('2.40');
  await widget(page).getByRole('button', { name: 'Copy results' }).click();
  await expect(widget(page).getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Current ratio: 2.40',
  );
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('currentAssets=300000');
});

test('shows missing pages and recovers from a failed load', async ({ page }) => {
  expect((await page.goto('/formulas/does-not-exist'))!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.route('**/api/catalog', (r) => r.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Couldn’t reach');
  await page.unroute('**/api/catalog');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'For agents' })
    .click();
  await expect(page.getByText('/mcp').first()).toBeVisible();
});

test('follows a link from the 2021 site', async ({ page }) => {
  await page.goto('/formulas/hexadecimal-and-binary-converter');
  await expect(page).toHaveURL(/\/formulas\/number-base-converter$/);
  await expect(out(page, 'hex')).toBeVisible();
});

test('isolates the widget on another origin', async ({ page, baseURL }) => {
  await page.goto('/formulas/current-ratio');
  await expect(out(page, 'ratio')).toBeVisible();
  const el = page.locator('.frame iframe');
  expect(await el.getAttribute('sandbox')).toBe('allow-scripts');
  expect(new URL((await el.getAttribute('src'))!).origin).not.toBe(baseURL);
  const inner = page.frames()[1];
  const seen = await inner.evaluate(async () => {
    const attempt = async (f: () => unknown) => {
      try {
        await f();
        return 'allowed';
      } catch {
        return 'blocked';
      }
    };
    return [
      await attempt(() => parent.document.title),
      await attempt(() => localStorage.length),
      await attempt(() => fetch('https://example.com')),
    ];
  });
  expect(seen).toEqual(['blocked', 'blocked', 'blocked']);
});

test('embeds on another site and fits its height', async ({ page, baseURL }) => {
  const host = createServer((_, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(
      `<!doctype html><body><div data-formulast="current-ratio" data-inputs="currentAssets=500000"></div><script src="${baseURL}/embed.js" async></script>`,
    );
  });
  await new Promise<void>((ok) => host.listen(0, '127.0.0.1', ok));
  try {
    await page.goto(`http://127.0.0.1:${(host.address() as AddressInfo).port}/`);
    const outer = page.frameLocator('iframe');
    const inner = outer.frameLocator('iframe');
    await expect(inner.getByRole('heading', { name: 'Current ratio' })).toBeVisible();
    await expect(inner.locator('[data-output="ratio"]')).toHaveText('4.00');
    await inner.getByLabel('Current assets').fill('125000');
    await expect(inner.locator('[data-output="ratio"]')).toHaveText('1.00');
    await expect
      .poll(() => page.locator('iframe').evaluate((f: HTMLElement) => f.style.height))
      .not.toBe('420px');
  } finally {
    host.close();
  }
});

test('clears the search from the site header @phone', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.getByRole('searchbox').fill('how do I work out my loan payment?');
  await expect(page.locator('.rows a').first()).toHaveAttribute('href', '/formulas/loan-payment');
  if (isMobile) await expect(page.getByLabel('Category')).toContainText('All categories (');
  else await expect(page.locator('.cats a[href^="/c/finance"]')).toBeVisible();
  await page.locator('.top a.brand').click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.locator('.group').first()).toBeVisible();
});

test('hides empty outputs and keeps table cells readable @phone', async ({ page, isMobile }) => {
  await page.goto('/formulas/unit-margin');
  await expect(out(page, 'markup')).toBeVisible();
  await page.getByRole('button', { name: 'No unit cost', exact: true }).click();
  await expect(out(page, 'marginPercent')).toHaveText('100.0%');
  await expect(out(page, 'markup')).toHaveCount(0);

  // Both formulas share one frame, and each still shows its own fields.
  const src = await page.locator('.frame iframe').getAttribute('src');
  await page.locator('.related .rows a').first().click();
  await expect(out(page, 'marginPercent')).toHaveCount(0);
  await expect(widget(page).locator('.fx-out')).toBeVisible();

  await page.goto('/formulas/recipe-scaling');
  await expect(page.locator('.frame iframe')).toHaveAttribute('src', src!);
  const cell = widget(page).getByLabel('Ingredient, row 1');
  await expect(cell).toBeVisible();
  const fits = () => cell.evaluate((i) => i.scrollWidth <= i.clientWidth);
  expect(await fits()).toBe(true);
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(widget(page).locator('.fx-cell').first()).toBeVisible();
    expect(await fits()).toBe(true);
  }
  await widget(page).getByLabel('Quantity, row 1').fill('10');
  await expect(widget(page).locator('.fx-table tbody tr').first()).toContainText('15');
});

test('tries a calculator on the home page and carries its inputs over @phone', async ({ page }) => {
  await page.goto('/');
  await expect(out(page, 'balance')).toHaveText('$171,714.31');
  await widget(page).getByLabel('Monthly deposit').fill('0');
  await expect(out(page, 'balance')).not.toHaveText('$171,714.31');
  const now = await out(page, 'balance').textContent();
  await page.getByRole('link', { name: 'Full calculator' }).click();
  await expect(page).toHaveURL(/compound-interest\?monthly=0/);
  await expect(out(page, 'balance')).toHaveText(now!);

  await page.goto('/');
  await page.getByRole('group', { name: 'Calculator to try' }).getByRole('button').nth(1).click();
  await expect(widget(page).locator('.fx-out')).toBeVisible();
  await expect(out(page, 'balance')).toHaveCount(0);
});

test('searches from the header and browses the index', async ({ page }) => {
  await page.goto('/formulas/current-ratio');
  const find = page.getByRole('combobox', { name: 'Search formulas' });
  await find.fill('qqqzzz');
  await expect(page.getByText('Nothing matches')).toBeVisible();
  await find.fill('compound interest');
  await expect(page.getByRole('option').first()).toContainText('Compound interest');
  await find.press('ArrowDown');
  await find.press('Enter');
  await expect(page).toHaveURL(/\/formulas\/compound-interest/);
  await expect(out(page, 'balance')).toBeVisible();

  await page.getByRole('button', { name: 'Load example: Lump sum, yearly' }).click();
  await expect(out(page, 'balance')).toHaveText('$1,210.00');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'All formulas' })
    .click();
  await page
    .getByRole('group', { name: 'First letter' })
    .getByRole('button', { name: 'L', exact: true })
    .click();
  await expect(page.locator('.az h2')).toHaveText(['L']);
  await page.locator('.az a[href="/formulas/loan-payment"]').click();
  await expect(out(page, 'payment')).toBeVisible();
});
