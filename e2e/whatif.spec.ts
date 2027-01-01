import { readFileSync } from 'node:fs';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, type Locator, type Page, test } from '@playwright/test';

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

async function csv(page: Page, panel: Locator) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  return readFileSync(await file.path(), 'utf8')
    .trim()
    .split(/\r?\n/);
}
const num = async (l: Locator) => Number((await l.inputValue()).replace(/[^\d.-]/g, ''));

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

test('exports units, differences, and inherited inputs', async ({ page }) => {
  const panel = await open(page, 'loan-payment', 'Compare');
  await panel.getByLabel('Loan amount, scenario B').fill('200000');
  await expect(panel.locator('[data-out="payment"]')).toContainText('$1,199.10');
  const c = await csv(page, panel);
  expect(c[0]).toBe(',Scenario A,Scenario B,B minus A');
  expect(c).toContain('Loan amount,300000,200000,');
  expect(c.some((l) => l.startsWith('Term (years),30,30'))).toBe(true);
  expect(c.some((l) => l.startsWith('Annual interest rate (%),6,6'))).toBe(true);
  expect(c.find((l) => l.startsWith('Monthly payment,'))).toMatch(/,-599\.5/);

  await panel.getByRole('button', { name: 'Vary inputs', exact: true }).click();
  await panel.getByLabel('And vary').selectOption({ label: 'Term' });
  await expect(panel.locator('.wi-heat')).toBeVisible();
  expect((await csv(page, panel))[0]).toMatch(/^Loan amount,Monthly payment at Term \d+ years/);

  await panel.getByRole('button', { name: 'Batch', exact: true }).click();
  await panel.getByRole('button', { name: 'Edit as JSON' }).click();
  await panel.getByLabel('Rows as JSON').fill('[{"principal":100000},{}]');
  await panel.getByRole('button', { name: 'Run 2 rows' }).click();
  await expect(panel.getByRole('status')).toContainText('2 results');
  const b = await csv(page, panel);
  expect(b[1]).toMatch(/^100000,/);
  expect(b[2]).toMatch(/^300000,/);
});

test('carries JSON rows into the batch table', async ({ page }) => {
  const panel = await open(page, 'loan-payment', 'Batch');
  const json = panel.getByLabel('Rows as JSON');
  const toJson = panel.getByRole('button', { name: 'Edit as JSON' });
  const toTable = panel.getByRole('button', { name: 'Edit as a table' });
  await toJson.click();
  const rows = [
    { principal: 100000, rate: 5, years: 10 },
    { principal: 200000, rate: 5, years: 10 },
  ];
  await json.fill(JSON.stringify(rows));
  await toTable.click();
  expect(await num(panel.getByLabel('Loan amount, row 2'))).toBe(200000);
  await toJson.click();
  expect(JSON.parse(await json.inputValue())).toEqual(rows);

  // Rows a table can't hold stay put until the person agrees to drop them.
  await json.fill('[{"nope":1}]');
  await toTable.click();
  await expect(panel.getByRole('alert')).toContainText('nope');
  await expect(json).toHaveValue('[{"nope":1}]');
  await panel.getByRole('button', { name: /Discard JSON/ }).click();
  expect(await num(panel.getByLabel('Loan amount, row 2'))).toBe(200000);
});

test('moves an untouched range with the calculator', async ({ page }) => {
  const panel = await open(page, 'loan-payment', 'Vary inputs');
  const from = panel.getByLabel('From');
  const to = panel.getByLabel('To', { exact: true });
  await expect(panel.getByRole('row').nth(1)).toBeVisible();
  const before = await from.inputValue();
  // Loading from the results keeps the range.
  await panel
    .getByRole('button', { name: /^Load Loan amount/ })
    .first()
    .click();
  await expect(page).toHaveURL(/principal=/);
  await expect(from).toHaveValue(before);

  await page.getByRole('button', { name: 'Car loan with extra', exact: true }).click();
  await expect.poll(() => num(to)).toBeLessThan(100000);
  expect(await num(from)).toBeLessThanOrEqual(25000);
  expect(await num(to)).toBeGreaterThanOrEqual(25000);
  await expect(panel.getByRole('row').nth(1)).not.toContainText('$175,000');
});

test('works backward with only a lowest value', async ({ page }) => {
  const panel = await open(page, 'net-present-value', 'Work backward');
  await panel.getByLabel('By changing').selectOption({ label: 'Initial cost today' });
  await panel.getByLabel('Target').fill('0');
  await panel.getByText('Limit the range').click();
  await panel.getByLabel('Lowest').fill('0');
  await panel.getByRole('button', { name: 'Find value' }).click();
  await expect(panel.locator('.fx-headline')).toContainText('$60,684');
});

test('keeps results in different units apart', async ({ page }) => {
  const panel = await open(page, 'length-conversion', 'Compare');
  await panel
    .getByLabel('Fill scenario B from an example')
    .selectOption({ label: 'A foot in centimeters' });
  await expect(panel.locator('[data-out="result"]')).toContainText('Different measure');
  await panel.getByRole('button', { name: 'Vary inputs', exact: true }).click();
  await panel.getByLabel('Vary', { exact: true }).selectOption({ label: 'To' });
  await expect(panel.getByText('aren’t charted together')).toBeVisible();
  await expect(panel.getByRole('img')).toHaveCount(0);
});

test.describe('with units that follow an input', () => {
  test.use({ baseURL: 'http://127.0.0.1:3894' });

  test('shows each row in its own unit @phone', async ({ page }) => {
    const panel = await open(page, 'rota', 'Vary inputs');
    await panel.getByLabel('Vary', { exact: true }).selectOption({ label: 'Units' });
    await expect(panel.getByRole('row').nth(1)).toContainText('30 km');
    await expect(panel.getByRole('row').nth(2)).toContainText('18.64 mi');
    await expect(panel.getByText('aren’t charted together')).toBeVisible();
    await expect(panel.getByRole('img')).toHaveCount(0);
    expect(await fits(page)).toBe(true);
    const s = await csv(page, panel);
    expect(s[0]).toBe('Units,There and back,There and back: unit');
    expect(s[1]).toBe('metric,30,km');
    expect(s[2]).toMatch(/^us,18\.6.*,mi$/);

    await panel.getByLabel('Vary', { exact: true }).selectOption({ label: 'Start' });
    await panel.getByLabel('And vary').selectOption({ label: 'Units' });
    await expect(panel.locator('.wi-heat')).toContainText('mi');
    expect((await csv(page, panel))[0]).toContain('There and back: unit');

    await panel.getByRole('button', { name: 'Batch', exact: true }).click();
    await panel.getByRole('button', { name: 'Edit as JSON' }).click();
    await panel.getByLabel('Rows as JSON').fill('[{"units":"us"},{}]');
    await panel.getByRole('button', { name: 'Run 2 rows' }).click();
    await expect(panel.getByRole('table')).toContainText('18.64 mi');
    const b = await csv(page, panel);
    expect(b[0]).toBe(
      'Units,Walk,Walk: unit,Detour,Detour: unit,There and back,There and back: unit',
    );
    expect(b[2]).toBe('metric,10,km,5,km,30,km');
  });

  test('offers no second input that changes the unit of the first', async ({ page }) => {
    const panel = await open(page, 'rota', 'Vary inputs');
    const vary = panel.getByLabel('Vary', { exact: true });
    const also = panel.getByLabel('And vary');
    const offered = () => also.locator('option').allTextContents();
    await vary.selectOption('walk');
    expect(await offered()).toEqual(['Nothing else', 'Detour', 'Start']);
    await vary.selectOption('units');
    expect(await offered()).toEqual(['Nothing else', 'Start']);

    // Choosing a first input that the second would convert drops the second.
    await vary.selectOption('start');
    await also.selectOption('units');
    await expect(panel.locator('.wi-heat')).toBeVisible();
    await vary.selectOption('walk');
    await expect(also).toHaveValue('');
    await expect(panel.locator('.wi-heat')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: /^Load Walk/ }).first()).toBeVisible();
  });

  test('resets a range that no longer fits', async ({ page }) => {
    const panel = await open(page, 'rota', 'Vary inputs');
    const to = panel.getByLabel('To', { exact: true });
    await to.fill('90');
    await expect(panel.getByRole('row').last()).toContainText('90 km');
    await page.getByRole('button', { name: 'Miles', exact: true }).click();
    await expect(panel.getByRole('row').last()).toContainText('mi');
    expect(await num(to)).toBeLessThan(63);
    await expect(panel.getByText(/Must be at most/)).toHaveCount(0);
  });

  test('converts units in every mode', async ({ page }) => {
    const panel = await open(page, 'plan', 'Vary inputs');
    const to = panel.getByLabel('To', { exact: true });
    await to.fill('100');
    await widget(page).getByLabel('Units').selectOption('us');
    await expect.poll(() => num(to)).toBeCloseTo(1076.39, 0);
    await widget(page).getByLabel('Units').selectOption('metric');
    await expect.poll(() => num(to)).toBeCloseTo(100, 0);

    await panel.getByRole('button', { name: 'Work backward', exact: true }).click();
    await panel.getByText('Limit the range').click();
    await panel.getByLabel('Highest').fill('100');
    await widget(page).getByLabel('Units').selectOption('us');
    await expect.poll(() => num(panel.getByLabel('Highest'))).toBeCloseTo(1076.39, 0);
    await widget(page).getByLabel('Units').selectOption('metric');
    await expect.poll(() => num(panel.getByLabel('Highest'))).toBeCloseTo(100, 0);

    await panel.getByRole('button', { name: 'Compare', exact: true }).click();
    await panel.getByLabel('Units, scenario B').selectOption('us');
    await expect.poll(() => num(panel.getByLabel('Floor area, scenario B'))).toBeCloseTo(538.2, 0);

    await panel.getByRole('button', { name: 'Batch', exact: true }).click();
    await panel.getByRole('button', { name: 'Edit as JSON' }).click();
    await panel.getByLabel('Rows as JSON').fill('[{"units":"us"},{"units":"metric","area":50}]');
    await panel.getByRole('button', { name: 'Run 2 rows' }).click();
    await expect(panel.getByRole('table')).toContainText(/538.*ft²/);
    await panel.getByRole('button', { name: 'Edit as a table' }).click();
    await panel.getByLabel('Units, row 2').selectOption('us');
    await expect.poll(() => num(panel.getByLabel('Floor area, row 2'))).toBeCloseTo(538.2, 0);
  });

  test('offers inputs that depend on a result', async ({ page }) => {
    const panel = await open(page, 'plan', 'Vary inputs');
    const vary = panel.getByLabel('Vary', { exact: true });
    await expect(vary.locator('option[value="grant"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'House', exact: true }).click();
    await vary.selectOption('grant');
    await panel.getByLabel('To', { exact: true }).fill('600');
    await expect(panel.getByRole('row').last()).toContainText('$600');
    await expect(panel.getByRole('alert')).toHaveCount(0);

    await panel.getByRole('button', { name: 'Work backward', exact: true }).click();
    await panel.getByLabel('By changing').selectOption('grant');
    const target = panel.getByLabel('Target');
    await target.fill(String((await num(target)) - 10));
    await panel.getByRole('button', { name: 'Find value' }).click();
    await expect(panel.locator('[data-status="found"]')).toContainText('$120');

    await panel.getByRole('button', { name: 'Compare', exact: true }).click();
    await panel.getByLabel('Add an input to compare').selectOption('grant');
    await panel.getByLabel('Grant, scenario B').fill('120');
    await expect(panel.locator('[data-out="cost"]')).toContainText('−$10.00');
    await panel.getByLabel('Fill scenario B from an example').selectOption({ label: 'Flat' });
    await expect(panel.getByLabel('Grant, scenario B')).toHaveCount(0);
    await expect(panel.getByLabel('Grant, scenario A')).toBeVisible();

    await panel.getByRole('button', { name: 'Batch', exact: true }).click();
    await panel.getByLabel('Add a column').selectOption('grant');
    await panel.getByLabel('Grant, row 1').fill('120');
    await panel.getByRole('button', { name: /^Run/ }).click();
    await expect(panel.locator('.fx-table:visible')).toContainText('$120');
  });
});

test('charts results that stay comparable', async ({ page }) => {
  let panel = await open(page, 'trig-functions', 'Vary inputs');
  await expect(panel.getByRole('img').first()).toBeVisible();
  await expect(panel.getByText('aren’t charted together')).toHaveCount(0);
  panel = await open(page, 'aquarium-volume', 'Vary inputs');
  await panel.getByLabel('Vary', { exact: true }).selectOption('units');
  await panel.getByLabel('Show').selectOption('liters');
  await expect(panel.getByRole('table')).toContainText('(Water in liters)');
  await expect(panel.getByRole('img').first()).toBeVisible();
});
