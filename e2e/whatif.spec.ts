import { readFileSync } from 'node:fs';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, type Page, test } from '@playwright/test';

const widget = (page: Page) => page.frameLocator('.frame iframe');
const out = (page: Page, name: string) => widget(page).locator(`[data-output="${name}"]`);
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function open(page: Page, id: string, mode: string) {
  await page.goto(`/formulas/${id}`);
  await expect(widget(page).locator('.fx-out')).toBeVisible();
  const panel = page.getByRole('region', { name: 'What if' });
  const button = panel.getByRole('button', { name: mode, exact: true });
  // The frame can still grow just after it appears and move the button mid-click.
  await expect(async () => {
    if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
  }).toPass();
  await expect(panel.locator('.wi')).toBeVisible();
  return panel;
}

test('compares scenarios @phone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const panel = await open(page, 'loan-payment', 'Compare');
  const pay = panel.locator('[data-out="payment"]');
  await expect(pay).toContainText('No change');
  await panel.getByLabel('Loan amount, scenario B').fill('200000');
  await expect(pay).toContainText('$1,199.10');
  await expect(pay).toContainText('−$599.55 (−33%)');

  await panel.getByRole('button', { name: 'Add scenario' }).click();
  await panel
    .getByLabel('Fill scenario C from an example')
    .selectOption({ label: 'Interest-free' });
  await expect(pay).toContainText('$500.00');
  expect(await fits(page)).toBe(true);

  await panel.getByLabel('Term, scenario C').fill('0');
  await expect(panel.getByText('Must be at least 1.')).toBeVisible();
  await panel.getByRole('button', { name: 'Remove scenario C' }).click();

  await panel.getByRole('button', { name: 'Load scenario B into the calculator' }).click();
  await expect(out(page, 'payment')).toHaveText('$1,199.10');
  await expect(page).toHaveURL(/principal=200000/);

  await widget(page).getByLabel('Loan amount').fill('100000');
  await expect(out(page, 'payment')).toHaveText('$599.55');
  await panel
    .getByRole('button', { name: 'Replace scenario A with the calculator’s inputs' })
    .click();
  await expect(pay).toContainText('$599.55');

  // Closing keeps the scenarios.
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(pay).toBeHidden();
  await panel.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(pay).toContainText('$599.55');
  expect(errors).toEqual([]);
});

test('varies one and two inputs @phone', async ({ page }) => {
  const panel = await open(page, 'loan-payment', 'Vary inputs');
  await expect(panel.getByRole('img', { name: 'Monthly payment by Loan amount' })).toBeVisible();
  await panel.getByLabel('From').fill('100000');
  await panel.getByLabel('To', { exact: true }).fill('300000');
  await panel.getByLabel('Number of values').fill('3');
  await expect(panel.getByRole('row')).toHaveCount(4);
  await expect(panel.getByRole('row').nth(2)).toContainText('$1,199.10');

  const [file] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('loan-payment-sweep.csv');
  expect(readFileSync(await file.path(), 'utf8')).toContain('Loan amount,Monthly payment');

  // The calculator's inputs carry over.
  await widget(page).getByLabel('Term').fill('15');
  await expect(panel.getByRole('row').nth(2)).toContainText('$1,687.71');

  await panel.getByLabel('And vary').selectOption({ label: 'Annual interest rate' });
  await expect(panel.locator('.wi-heat tbody tr')).toHaveCount(3);
  expect(await fits(page)).toBe(true);
  await panel.getByLabel('And vary').selectOption({ label: 'Nothing else' });
  await panel.getByRole('button', { name: 'Load Loan amount $200,000' }).click();
  await expect(out(page, 'payment')).toHaveText('$1,687.71');
});

test('works backward to an input @phone', async ({ page }) => {
  const panel = await open(page, 'loan-payment', 'Work backward');
  const find = panel.getByRole('button', { name: 'Find value' });
  await panel.getByLabel('Target').fill('1500');
  await find.click();
  await expect(panel.locator('.fx-headline')).toContainText('$250,187');
  expect(await fits(page)).toBe(true);
  await panel.getByRole('button', { name: 'Use this value' }).click();
  await expect(out(page, 'payment')).toHaveText('$1,500.00');
  await expect(panel.getByText('Now in the calculator.')).toBeVisible();

  await panel.getByLabel('By changing').selectOption({ label: 'Term' });
  await panel.getByLabel('Target').fill('2000');
  await find.click();
  await expect(panel.locator('[data-status="jump"]')).toContainText('jumps from');

  await panel.getByLabel('Target').fill('5');
  await panel.getByLabel('Target').press('Enter');
  await expect(panel.locator('[data-status="none"]')).toContainText('only reaches');
  expect(await fits(page)).toBe(true);
});

test('runs a batch of rows @phone', async ({ page }) => {
  const panel = await open(page, 'loan-payment', 'Batch');
  await panel.getByLabel('Loan amount, row 1').evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/plain', '200000\t6\t30\n100000\t6\t0\n');
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await panel.getByRole('button', { name: /^Run \d+ rows$/ }).click();
  await expect(panel.getByRole('status')).toContainText('1 row with a problem');
  await expect(panel.locator('.fx-table')).toContainText('$1,199.10');
  await expect(panel.locator('.fx-table')).toContainText('must be at least 1');
  expect(await fits(page)).toBe(true);
  await panel.getByRole('button', { name: 'Load row 1' }).click();
  await expect(out(page, 'payment')).toHaveText('$1,199.10');

  await panel.getByRole('button', { name: 'Edit as JSON' }).click();
  await panel.getByLabel('Rows as JSON').fill('[{"principal": 100000}]');
  await panel.getByRole('button', { name: 'Run 1 row' }).click();
  await expect(panel.locator('.fx-table')).toContainText('$599.55');
});

test('handles dates and calculators without single inputs', async ({ page }) => {
  let panel = await open(page, 'age-in-years', 'Work backward');
  await panel.getByLabel('By changing').selectOption({ label: 'Age on' });
  await panel.getByLabel('Target').fill('40');
  await panel.getByRole('button', { name: 'Find value' }).click();
  await expect(panel.locator('[data-status="found"]')).toBeVisible();

  panel = await open(page, 'gcd-and-lcm', 'Vary inputs');
  await expect(panel).toContainText('no single input to vary');
  await panel.getByRole('button', { name: 'Batch', exact: true }).click();
  await panel.getByRole('button', { name: /^Run/ }).click();
  await expect(panel.locator('.fx-table')).toBeVisible();
});

test('answers what-if requests over MCP', async ({ baseURL }) => {
  const c = new Client({ name: 'e2e', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await c.connect(new StreamableHTTPClientTransport(new URL('/mcp', baseURL)));
  const ask = async (what_if: object) => {
    const r: any = await c.callTool({
      name: 'call_tool',
      arguments: {
        tool_name: 'finance.loanPayment',
        arguments: { principal: 200000, rate: 6, years: 30 },
        what_if,
      },
    });
    return r.structuredContent;
  };
  const s = await ask({ type: 'seek', input: 'principal', target: 1199.1, tolerance: 0.01 });
  expect(s.data.status).toBe('found');
  expect(s.data.value).toBe(200000);
  const b = await ask({ type: 'batch', rows: [{}, { years: 15 }], outputs: ['payment'] });
  expect(b.data.rows[1].outputs.payment).toBeCloseTo(1687.71, 2);
  expect(b.meta.runs).toBe(2);
  await c.close();
});
