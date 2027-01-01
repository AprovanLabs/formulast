import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page, test } from '@playwright/test';

// The kit's newer fields and views, shown through fixture formulas.
test.use({ baseURL: 'http://127.0.0.1:3894' });

const widget = (page: Page) => page.frameLocator('.frame iframe');
const out = (page: Page, name: string) => widget(page).locator(`[data-output="${name}"]`);
const block = (page: Page, name: string) => widget(page).locator(`[data-block="${name}"]`);
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function download(page: Page, button: Locator) {
  // The host accepts one file action every half second.
  await page.waitForTimeout(550);
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}

async function open(page: Page, label: string, name: string, body: string | Buffer) {
  await page.waitForTimeout(550);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    widget(page)
      .getByRole('button', { name: `Open file (${label})` })
      .click(),
  ]);
  await chooser.setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(body) });
}

const paste = (cell: Locator, text: string) =>
  cell.evaluate((el, t) => {
    const data = new DataTransfer();
    data.setData('text/plain', t);
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, text);

for (const id of [
  'agenda',
  'rota',
  'sheet',
  'fan',
  'points',
  'cash',
  'budget',
  'shapes',
  'shapes?view=net',
  'shapes?view=box',
  'shapes?view=tree',
  'curves?sets=four',
  'curves?view=area',
  'curves?view=steps',
  'room',
  'curve',
  'plan?kind=house',
])
  test(`${id} renders and fits @phone`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`/formulas/${id}`);
    await expect(widget(page).locator('.fx-out')).toBeVisible();
    expect(await fits(page)).toBe(true);
    const inner = widget(page).locator('html');
    await expect
      .poll(() => inner.evaluate((h) => h.scrollWidth - h.clientWidth))
      .toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

test('lists only categories that hold formulas', async ({ page }) => {
  await page.goto('/formulas');
  await expect(page.locator('a[href="/c/planning"]').first()).toBeAttached();
  await expect(page.locator('a[href="/c/music"]')).toHaveCount(0);
});

test('edits grids, JSON, and expressions', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/sheet');
  await expect(out(page, 'result')).toHaveText('100');
  await expect(block(page, 'trace')).toHaveCount(0);

  await w.getByLabel('Q1, row 1').fill('20');
  await expect(out(page, 'result')).toHaveText('120');
  await w.getByRole('button', { name: 'Add row and column' }).click();
  await w.getByLabel('3, row 3').fill('5');
  await expect(block(page, 'report')).toContainText('"weight": 15');

  await paste(w.getByLabel('Region, row 1'), 'Item\tCost\nTea\t3\nPie\t7');
  await expect(out(page, 'result')).toHaveText('20');
  const sheet = w.getByRole('group', { name: 'Sheet' });
  await sheet.getByRole('button', { name: 'Edit as text' }).click();
  await w.getByLabel('Sheet as text').fill('a,b\n1,2\n3,4');
  await sheet.getByRole('button', { name: 'Edit as grid' }).click();
  await expect(sheet.getByLabel('b, row 2')).toHaveValue('4');

  await w.getByLabel('Rule', { exact: true }).fill('total +');
  await expect(w.locator('.fx-error')).toBeVisible();
  await w.getByLabel('Rule', { exact: true }).fill('total * 3');
  await expect(out(page, 'result')).toHaveText('30');

  await w.getByLabel('Extra', { exact: true }).fill('{"a":');
  await expect(w.getByText('Enter valid JSON.').first()).toBeVisible();
  await w.getByLabel('Extra', { exact: true }).fill('{"a": [1]}');
  await expect(block(page, 'report')).toContainText('"a"');
});

test('downloads and opens files through the host', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/sheet');
  await expect(out(page, 'result')).toHaveText('100');

  const csv = await download(page, w.getByRole('button', { name: 'Download CSV (CSV)' }));
  expect(csv).toEqual({ name: 'sheet-csv.csv', text: 'Region,Q1,Q2\n0,15,35' });
  const json = await download(page, w.getByRole('button', { name: 'Download JSON (Report)' }));
  expect(JSON.parse(json.text).total).toBe(50);
  await expect
    .poll(() => w.locator('img.fx-svg').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBe(240);
  const svg = await download(page, w.getByRole('button', { name: 'Download SVG (Picture)' }));
  expect(svg.text).toContain('<rect');
  expect(svg.text).not.toContain('script');

  await open(page, 'Notes', 'notes.txt', 'a\nb\nc');
  await expect(out(page, 'lines')).toHaveText('3');
  await open(page, 'Notes', 'big.txt', 'x'.repeat(50_001));
  await expect(w.getByRole('alert')).toContainText('longer than 50,000');
  await open(page, 'Notes', 'bin.txt', Buffer.from([0xff, 0xfe, 0x00]));
  await expect(w.getByRole('alert')).toContainText('plain text');
  await open(page, 'Sheet', 'sheet.csv', 'x,y\n1,2');
  await expect(out(page, 'result')).toHaveText('6');
  await open(page, 'Extra', 'extra.json', 'nope');
  await expect(w.getByText('That file is not valid JSON.')).toBeVisible();
});

test('leaves files out of embeds', async ({ page }) => {
  await page.goto('/embed/sheet');
  const w = page.frameLocator('iframe');
  await expect(w.locator('.fx-out')).toBeVisible();
  await expect(w.getByRole('button', { name: /Download|Open file/ })).toHaveCount(0);
});

test('edits times, durations, and zones @phone', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/agenda');
  await expect(out(page, 'finish')).toContainText('17:35');
  await expect(w.locator('.fx-timeline rect')).toHaveCount(3);
  await expect(w.locator('.fx-rule text')).toHaveText('Cutoff');
  await expect(out(page, 'limit')).toHaveCount(0);

  await w.getByLabel('Break', { exact: true }).fill('0:20');
  await expect(out(page, 'finish')).toContainText('17:55');
  await w.getByLabel('Break', { exact: true }).fill('soon');
  await expect(w.getByText('Enter a duration such as 1 h 30 min.').first()).toBeVisible();
  await w.getByLabel('Break', { exact: true }).fill('10 min');

  const zone = w.getByLabel('To zone');
  await zone.fill('lond');
  await w.getByRole('option', { name: 'Europe/London' }).click();
  await expect(out(page, 'finish')).toContainText('16:35');
  await zone.fill('qqqzzz');
  await expect(w.getByText('No matching zone')).toBeVisible();
  await zone.press('Escape');
  await expect(zone).toHaveValue('Europe/London');

  await paste(w.getByLabel('Topic, row 1'), 'One\t30 min\tAna\nTwo\t1 h\tBen');
  await expect(w.getByLabel('Topic, row 2')).toHaveValue('Two');
  await expect(out(page, 'total')).toHaveText('2 h 15 min');

  await w.getByLabel('Start', { exact: true }).fill('2050-01-01T08:00');
  await expect(w.locator('.fx-error, .fx-failed').first()).toContainText('2025');
  await w.getByRole('button', { name: 'Now (Start)' }).click();
  await expect(w.getByLabel('Start', { exact: true })).not.toHaveValue(/2050/);
});

test('rerolls a seed and switches currency', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/fan');
  await expect(w.locator('.fx-rule text')).toHaveText('Goal');
  await expect(w.getByText('Show path')).toHaveCount(0);
  await w.getByRole('button', { name: 'Reroll (Seed)' }).click();
  await expect(w.getByLabel('Seed', { exact: true })).not.toHaveValue('1');
  await expect(page).toHaveURL(/seed=/);
  await w.getByText('More options').click();
  await w.getByLabel('Currency').selectOption('EUR');
  await expect(w.locator('.fx-chart')).toContainText('€');
});

test('draws scatter charts and calendars', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/points');
  await expect(w.locator('.fx-chart circle')).toHaveCount(5);
  await expect(w.locator('.fx-rule line')).toHaveCount(2);

  await page.goto('/formulas/cash');
  await w.locator('button.fx-day').first().click();
  await expect(w.locator('.fx-picked')).toContainText('$2,120');
  await w.getByLabel('Days', { exact: true }).fill('400');
  await w.getByRole('button', { name: 'Later' }).click();
  await expect(w.locator('.fx-cal')).toContainText('January 2028');
  await w.getByRole('button', { name: 'Today (Start)' }).click();
  await expect(w.getByLabel('Start', { exact: true })).toHaveValue(/^\d{4}-/);

  await page.goto('/formulas/rota');
  const cell = w.getByLabel('Zone, row 2');
  await cell.fill('rome');
  await w.getByRole('option', { name: 'Europe/Rome' }).click();
  await expect(cell).toHaveValue('Europe/Rome');
  await w.getByLabel('Units').selectOption('us');
  await expect(out(page, 'twice')).toContainText('mi');
});

test('refuses pasted and opened tables that are too big', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/rota');
  const zone = w.getByLabel('Zone, row 1');
  await paste(zone, Array(6).fill('UTC').join('\n'));
  await expect(w.getByRole('alert')).toContainText('room for 5. Nothing was pasted.');
  await expect(zone).toHaveValue('Europe/London');
  await paste(zone, 'UTC\nAsia/Tokyo');
  await expect(w.getByRole('alert')).toHaveCount(0);
  await expect(zone).toHaveValue('UTC');

  await page.goto('/formulas/sheet');
  const big = ['a', 'b'].join(',') + '\n1,2'.repeat(501);
  await paste(w.getByLabel('Region, row 1'), big);
  await expect(w.getByRole('alert')).toContainText('Nothing was pasted.');
  await expect(out(page, 'result')).toHaveText('100');
  await open(page, 'Sheet', 'big.csv', big);
  await expect(w.getByRole('alert').last()).toContainText('501 rows');
  const sheet = w.getByRole('group', { name: 'Sheet' });
  await sheet.getByRole('button', { name: 'Edit as text' }).click();
  await w.getByLabel('Sheet as text').fill(big);
  await expect(sheet.getByRole('alert')).toContainText('keeps its last values');
  await sheet.getByRole('button', { name: 'Edit as grid' }).click();
  await expect(w.getByLabel('Region, row 1')).toBeVisible();
});

test('gives date and time cells room @phone', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/rota');
  const cell = w.getByLabel('Since, row 1');
  await cell.fill('2027-03-08T09:30');
  await expect(cell).toHaveValue('2027-03-08T09:30');
  await expect.poll(async () => (await cell.boundingBox())!.width).toBeGreaterThan(200);
  expect(await fits(page)).toBe(true);
});

async function drag(page: Page, from: Locator, dx: number, dy: number) {
  await from.scrollIntoViewIfNeeded();
  const b = (await from.boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

test('draws several views and switches them', async ({ page }) => {
  const w = widget(page);
  const view = (k: string) => w.locator(`[data-view="${k}"]`);
  await page.goto('/formulas/budget');
  await expect(w.locator('.fx-chart')).toHaveCount(3);
  await view('flow').locator('.fx-flow').first().dispatchEvent('click');
  await expect(view('flow').locator('.fx-readout')).toContainText('Salary → Budget: $5,000.00');
  await expect(view('waterfall')).toContainText('Rent');
  await expect(view('treemap')).toContainText('Groceries');

  await page.goto('/formulas/shapes');
  await expect(view('heatmap')).toBeVisible();
  await expect(block(page, 'matrix')).toBeVisible();
  for (const [v, k] of [
    ['net', 'network'],
    ['box', 'box'],
    ['tree', 'tree'],
  ]) {
    await w.getByLabel('View').selectOption(v);
    await expect(view(k)).toBeVisible();
    await expect(w.locator('.fx-chart')).toHaveCount(1);
  }
  await expect(block(page, 'matrix')).toHaveCount(0);

  await page.goto('/formulas/curves');
  await expect(view('venn').locator('ellipse')).toHaveCount(3);
  await expect(w.locator('.fx-headline')).toHaveCount(0);
  await w.getByLabel('Sets').selectOption('four');
  await expect(view('venn').locator('ellipse')).toHaveCount(4);
  await w.getByLabel('View').selectOption('area');
  await expect(w.locator('.fx-chart')).toContainText('Hydro');
  await expect(w.locator('.fx-chart')).toContainText('2020');
  await w.getByLabel('View').selectOption('steps');
  await expect(w.locator('.fx-chart')).toContainText('Control');
});

test('moves shapes on a layout @phone', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/room');
  await expect(out(page, 'free')).toHaveText('19.7 m²');
  const [top, form] = [
    await w.locator('.fx-results').boundingBox(),
    await w.locator('.fx-form').boundingBox(),
  ];
  expect(top!.y).toBeLessThan(form!.y);

  const sofa = w.getByRole('slider', { name: 'Move Sofa' });
  await sofa.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(w.getByLabel('Left, row 1')).toHaveValue('0.6');
  await expect(w.getByLabel('Top, row 1')).toHaveValue('0.6');
  await page.keyboard.press('Home');
  await expect(w.getByLabel('Top, row 1')).toHaveValue('0');

  await drag(page, sofa, 60, 0);
  await expect
    .poll(async () => Number(await w.getByLabel('Left, row 1').inputValue()))
    .toBeGreaterThan(0.6);
  await expect(page).toHaveURL(/items=/);

  await w.getByRole('slider', { name: 'Resize Table' }).focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(w.getByLabel('Width, row 2')).toHaveValue('0.5');
  await expect(out(page, 'free')).toHaveText('20.7 m²');
});

test('edits inputs on a custom canvas', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/curve');
  const first = w.getByRole('slider', { name: 'First control point' });
  await first.focus();
  await page.keyboard.press('Shift+ArrowUp');
  await expect(out(page, 'css')).toHaveText('cubic-bezier(0.25, 0.2, 0.25, 1)');
  await drag(page, first.locator('.fx-knob'), 50, -50);
  await expect
    .poll(async () => Number(await w.getByLabel('First x', { exact: true }).inputValue()))
    .toBeGreaterThan(0.35);
  await expect(w.getByLabel('First y', { exact: true })).not.toHaveValue('0.2');

  const mark = w.getByRole('slider', { name: 'Move Mark, row 1' });
  await mark.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByRole('textbox', { name: 'Mark, row 1' })).toHaveValue('0.55');
  await drag(page, mark.locator('.fx-knob'), -80, 0);
  await expect
    .poll(async () => Number(await w.getByRole('textbox', { name: 'Mark, row 1' }).inputValue()))
    .toBeLessThan(0.55);

  await w.getByRole('button', { name: 'Moss', exact: true }).click();
  await w.getByRole('button', { name: 'Row 1, column 2: empty' }).click();
  await expect(out(page, 'painted')).toHaveText('3');
  const a = (await w.getByRole('button', { name: 'Row 2, column 1: empty' }).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width * 2.5, a.y + a.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(out(page, 'painted')).toHaveText('6');
  await w.getByRole('button', { name: 'Row 2, column 3: Moss' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(out(page, 'painted')).toHaveText('7');
  await page.keyboard.press('Delete');
  await expect(out(page, 'painted')).toHaveText('6');
});

test.describe('by touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 700 } });

  /** Drags with one finger and returns how far the handle moved. */
  async function swipe(page: Page, from: Locator, dx: number, dy: number) {
    await from.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const middle = async () => {
      const b = (await from.boundingBox())!;
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const [x, y] = await middle();
    const scrolled = await page.evaluate(() => scrollY);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', k?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: k === undefined ? [] : [{ x: x + dx * k, y: y + dy * k }],
      });
    await touch('touchStart', 0);
    for (let i = 1; i <= 12; i++) await touch('touchMove', i / 12);
    await touch('touchEnd');
    await cdp.detach();
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
    return async () => {
      const [a, b] = await middle();
      return [a - x, b - y];
    };
  }

  test('drags handles without scrolling the page', async ({ page }) => {
    const w = widget(page);
    await page.goto('/formulas/curve');
    const first = w.getByRole('slider', { name: 'First control point' }).locator('.fx-knob');
    await expect(out(page, 'css')).toHaveText('cubic-bezier(0.25, 0.1, 0.25, 1)');
    const moved = await swipe(page, first, 40, -100);
    await expect.poll(async () => (await moved())[1]).toBeLessThan(-85);
    expect((await moved())[0]).toBeGreaterThan(30);

    const mark = w.getByRole('slider', { name: 'Move Mark, row 1' }).locator('.fx-knob');
    const slid = await swipe(page, mark, -60, 0);
    await expect.poll(async () => (await slid())[0]).toBeLessThan(-45);

    await page.goto('/formulas/room');
    await expect(out(page, 'free')).toHaveText('19.7 m²');
    await swipe(page, w.getByRole('slider', { name: 'Move Sofa' }), 0, 80);
    await expect
      .poll(async () => Number(await w.getByLabel('Top, row 1').inputValue()))
      .toBeGreaterThan(1);
  });
});

test('walks through steps @phone', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/plan');
  await expect(out(page, 'need')).toHaveText('3 kW');
  await expect(w.getByLabel('Floors', { exact: true })).toHaveCount(0);

  await w.getByLabel('Units').selectOption('us');
  await expect(w.getByLabel('Floor area', { exact: true })).toHaveValue('538.196');
  await w.getByLabel('Units').selectOption('metric');
  await expect(w.getByLabel('Floor area', { exact: true })).toHaveValue(/^50(\.0+\d)?$/);
  await w.getByLabel('Floor area', { exact: true }).fill('100');
  await w.getByLabel('Home', { exact: true }).selectOption('house');
  await expect(w.getByLabel('Floors', { exact: true })).toHaveValue('2');

  await w.getByRole('button', { name: 'Next: Heating' }).click();
  await expect(w.getByLabel('Heat needed', { exact: true })).toHaveValue('80');
  await expect(w.getByLabel('Efficiency, row 1')).toHaveCount(0);
  await w.getByLabel('Fuel').selectOption('pump');
  await expect(w.getByLabel('Heat needed', { exact: true })).toHaveValue('70');
  await expect(w.getByLabel('Efficiency, row 1')).toHaveValue('3');
  await expect(w.locator('.fx-sofar')).toContainText('7.7 kW');

  await w.getByRole('button', { name: 'Next: Budget' }).click();
  await expect(w.getByLabel('Grant', { exact: true })).toHaveValue('0');
  await w.getByLabel('Monthly pay', { exact: true }).fill('10');
  await w.getByRole('button', { name: 'Back' }).click();
  await w.getByRole('button', { name: 'Go to Budget' }).click();
  await w.getByLabel('Monthly pay', { exact: true }).fill('4000');
  await expect(w.locator('.fx-failed')).toHaveCount(0);

  await w.getByRole('button', { name: 'Show all steps' }).click();
  await expect(w.getByLabel('Floor area', { exact: true })).toHaveValue('100');
  await expect(w.getByLabel('Monthly pay', { exact: true })).toHaveValue('4000');
  await w.getByRole('button', { name: 'Show one step at a time' }).click();
  await expect(w.getByLabel('Floor area', { exact: true })).toHaveCount(0);
});

test('links carry dependent defaults', async ({ page }) => {
  await page.goto('/embed/plan?fuel=pump&kind=house&units=us');
  const w = page.frameLocator('iframe');
  await expect(w.getByLabel('Floor area', { exact: true })).toHaveValue('538.196');
  await expect(w.getByLabel('Floors', { exact: true })).toHaveValue('2');
  await w.getByRole('button', { name: 'Next: Heating' }).click();
  await expect(w.getByLabel('Energy price', { exact: true })).toHaveValue('0.3');
  await expect(w.getByLabel('Heat needed', { exact: true })).toHaveValue('70');

  // A value put back where the first example had it survives a reload.
  const site = widget(page);
  await page.goto('/formulas/plan?fuel=pump');
  await site.getByRole('button', { name: 'Next: Heating' }).click();
  await expect(site.getByLabel('Energy price', { exact: true })).toHaveValue('0.3');
  await site.getByLabel('Energy price', { exact: true }).fill('0.1');
  await expect(page).toHaveURL(/price=0\.1/);
  await page.reload();
  await site.getByRole('button', { name: 'Next: Heating' }).click();
  await expect(site.getByLabel('Energy price', { exact: true })).toHaveValue('0.1');
});

test('takes null as a JSON value', async ({ page }) => {
  const w = widget(page);
  await page.goto('/formulas/echo');
  await expect(out(page, 'kind')).toHaveText('object');
  await w.getByLabel('Document', { exact: true }).fill('null');
  await expect(out(page, 'kind')).toHaveText('nothing');
  await expect(block(page, 'copy')).toContainText('null');
  expect(
    (await download(page, block(page, 'copy').getByRole('button', { name: /Download/ }))).text,
  ).toBe('null\n');
  await expect(page).toHaveURL(/doc=null/);
  await page.reload();
  await expect(out(page, 'kind')).toHaveText('nothing');
  await expect(w.getByLabel('Document', { exact: true })).toHaveValue('null');
});

test('fills left-out cells, converts edited groups, and keeps headerless rows', async ({
  page,
}) => {
  const w = widget(page);
  const items = encodeURIComponent('[{"topic":"Sync","length":600}]');
  await page.goto(`/formulas/agenda?items=${items}`);
  await expect(w.getByLabel('Owner, row 1')).toHaveValue('ana');
  await expect(w.locator('[aria-invalid="true"]')).toHaveCount(0);

  await page.goto('/formulas/rota');
  const walk = w.getByLabel('Walk', { exact: true });
  await w.getByLabel('Units').selectOption('us');
  await expect(walk).toHaveValue('6.21');
  await w.getByLabel('Units').selectOption('metric');
  await expect(walk).toHaveValue('10');
  await w.getByLabel('Detour', { exact: true }).fill('8');
  await w.getByLabel('Units').selectOption('us');
  await expect(walk).toHaveValue('6.21371');
  await expect(page).toHaveURL(/walk=6\.21371/);
  await page.reload();
  await expect(walk).toHaveValue('6.21371');
  await w.getByLabel('Units').selectOption('metric');
  await expect(walk).toHaveValue(/^10(\.0+\d)?$/);

  await page.goto('/formulas/sheet');
  await paste(w.getByLabel('Region, row 1'), '10\t20\n5\t15');
  await expect(w.getByLabel('Column 1, row 1')).toHaveValue('10');
  await expect(out(page, 'result')).toHaveText('100');
});
