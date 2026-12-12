import { expect, test } from '../../../tests/e2e/fixtures';
import { chooseColorTheme } from '../../../tests/e2e/user-menu.mjs';
import { chooseTripStart, formatDay, ptoOption, tripHeader } from './dates.mjs';

const START = '2026-12-14';
const MIDDLE = '2026-12-15';
const END = '2026-12-16';
const SAME = [[START, '1'], [MIDDLE, '0.5'], [END, '0']];

test.beforeEach(async ({ request }) => {
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
});

function dayAmounts(body) {
  return body.pto_dates.map((row) => [row.on_date, String(row.amount)]);
}

async function chooseSame(page) {
  await ptoOption(page, START, 'None').click();
  await ptoOption(page, START, 'Full').click();
  await expect(ptoOption(page, START, 'Full')).toBeChecked();
  await ptoOption(page, MIDDLE, 'Half').click();
  await expect(ptoOption(page, MIDDLE, 'Half')).toBeChecked();
  const full = ptoOption(page, END, 'Full');
  await full.focus();
  await expect(full).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(ptoOption(page, END, 'Half')).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(ptoOption(page, END, 'None')).toBeChecked();
  await expect(page.getByText('1.5 PTO days selected.')).toBeVisible();
  await expect(page.locator('.pto-day-date', { hasText: formatDay(START) })).toBeVisible();
}

test('an excluded automatic trip restores its weekdays only after an explicit save', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  await page.goto('/travel');
  const card = page.locator('.trip-card').filter({ hasText: 'Portland' });
  await expect(card).toContainText('PTO off');
  await card.press('Enter');
  const section = page.locator('.pto-allocation');
  const heading = section.getByRole('heading');
  const header = tripHeader(page, 'Portland');
  await expect(header).toContainText('PTO off');
  await expect(heading).toHaveText('PTO off');
  await expect(section).toContainText('Saved selections');
  await expect(section.getByRole('link', { name: 'Set your PTO balance' })).toBeVisible();
  const path = '/travel/api/trips/' + new URL(page.url()).pathname.split('/').pop();
  const readTrip = async () => (await request.get(path)).json();
  const before = await readTrip();
  expect(before.pto).toMatchObject({ counts: false, days: '0', auto: true, configured: false });
  expect(before.pto_dates).toEqual([]);

  await section.getByRole('checkbox').press('Space');
  await expect(section).toContainText('Unsaved selections');
  await expect(section).toContainText('2 PTO days selected.');
  await expect(header).toContainText('PTO off');
  await expect(heading).toHaveText('PTO off');
  expect((await readTrip()).pto).toEqual(before.pto);
  await section.getByRole('button', { name: 'Save PTO dates' }).click();
  await expect(heading).toHaveText('PTO · 2 days');
  await page.reload();
  await expect(header).toContainText('PTO · 2 days');
  const saved = await readTrip();
  expect(saved.pto.days).toBe('2');
  expect(saved.pto_dates.map(row => row.amount)).toEqual(['1', '0', '0', '1']);
  await page.goto('/travel');
  await expect(card).toContainText('PTO · 2 days');
});

test('date edits while PTO is off retain half days without a forecast charge', async ({ page, request }) => {
  const policy = await request.put('/travel/api/pto/policy', { data: {
    accrual_amount: '0', accrual_unit: 'day', accrual_cadence: 'yearly',
    hours_per_day: '8', balance_days: '1', balance_as_of: '2026-01-01',
  } });
  expect(policy.ok(), await policy.text()).toBeTruthy();
  const created = await request.post('/travel/api/trips', { data: {
    title: 'Porto', start_date: START, end_date: MIDDLE, counts_as_pto: false,
    pto_dates: [{ on_date: START, amount: '0.5' }, { on_date: MIDDLE, amount: '0.5' }],
  } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const trip = await created.json();
  const path = '/travel/api/trips/' + trip.id;
  const section = page.locator('.pto-allocation');
  await page.goto('/travel/trips/' + trip.id);
  await page.getByRole('button', { name: 'Edit trip' }).click();
  await page.getByLabel('Return date').fill(END);
  await page.getByRole('button', { name: 'Save trip', exact: true }).click();
  await expect(ptoOption(page, END, 'Full')).toBeChecked();
  await expect(section.getByRole('heading')).toHaveText('PTO off');
  await expect(section).not.toContainText('Forecast balance after trip');
  const updated = await (await request.get(path)).json();
  expect(updated.pto).toEqual(trip.pto);
  expect(dayAmounts(updated)).toEqual([[START, '0.5'], [MIDDLE, '0.5'], [END, '1']]);

  await section.getByRole('checkbox').check();
  await ptoOption(page, END, 'None').click();
  await expect(section).toContainText('1 PTO day selected.');
  // A successful write already returns the saved trip, even if reads go down.
  let reads = 0;
  await page.route('**' + path, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    reads++;
    return route.fulfill({ status: 503 });
  });
  await section.getByRole('button', { name: 'Save PTO dates' }).click();
  await expect(section.getByRole('heading')).toHaveText('PTO · 1 day');
  const saved = await (await request.get(path)).json();
  expect(saved.pto.days).toBe('1');
  expect(saved.pto.leftover_after).toBe('0');
  await expect(section).toContainText('Forecast balance after trip: ' + saved.pto.leftover_after + ' days.');
  expect(reads).toBe(0);
  await page.unroute('**' + path);
  await page.reload();
  await expect(tripHeader(page, 'Porto')).toContainText('PTO · 1 day');
});

test('PICK1 a new trip chooses Full, Half, and None and sends that allocation', async ({ page }) => {
  await page.goto('/travel/trips/new');
  await chooseTripStart(page, 'manual');
  await page.getByLabel('Departure date').fill(START);
  await page.getByLabel('Return date').fill(END);
  await page.getByLabel('Destination city').fill('Lisbon');
  await page.getByText('Time off', { exact: true }).click();
  await expect(page.getByText('3 PTO days selected.')).toBeVisible();
  let posted;
  await page.route('**/travel/api/trips', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posted = route.request().postDataJSON();
    await route.continue();
  });
  await chooseSame(page);
  await page.getByRole('button', { name: 'Save trip', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lisbon', exact: true })).toBeVisible();
  expect(dayAmounts(posted)).toEqual(SAME);
  expect(posted.counts_as_pto).toBe(true);
});

test('PICK1 an existing trip sends the same Full, Half, and None allocation', async ({ page, request }) => {
  const created = await request.post('/travel/api/trips', {
    data: {
      title: 'Lisbon',
      start_date: START,
      end_date: END,
      stays: [{ city: 'Lisbon', arrive_on: START, leave_on: END }],
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const trip = await created.json();
  await page.goto('/travel/trips/' + trip.id);
  await page.getByText('PTO · 3 days', { exact: true }).click();
  await expect(page.getByText('3 PTO days selected.')).toBeVisible();
  let patched;
  await page.route('**/travel/api/trips/' + trip.id, async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    patched = route.request().postDataJSON();
    await route.continue();
  });
  await chooseSame(page);
  await page.getByRole('button', { name: 'Save PTO dates' }).click();
  await expect(page.locator('main [role=status]')).toContainText('Saved');
  expect(dayAmounts(patched)).toEqual(SAME);
  expect(patched.counts_as_pto).toBe(true);
});

test('PICK2 a 390px fractional allocation stays exact through failure and retry', async ({ page, request }) => {
  const created = await request.post('/travel/api/trips', {
    data: {
      title: 'Fraction',
      start_date: START,
      end_date: END,
      stays: [{ city: 'Porto', arrive_on: START, leave_on: END }],
      pto_dates: [
        { on_date: START, amount: '0.25' },
        { on_date: MIDDLE, amount: '1' },
        { on_date: END, amount: '0.1' },
      ],
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const trip = await created.json();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel/trips/' + trip.id);
  for (const theme of ['light', 'dark']) {
    await chooseColorTheme(page, theme);
    await page.getByText(/^PTO ·/).click();
    await expect(ptoOption(page, START, '0.25')).toBeChecked();
    await expect(ptoOption(page, START, 'Half')).not.toBeChecked();
    await expect(ptoOption(page, END, '0.1')).toBeChecked();
    await expectFits(page);
  }
  await ptoOption(page, MIDDLE, 'Half').click();
  await expect(page.getByText('0.85 PTO days selected.')).toBeVisible();
  const bodies = [];
  await page.route('**/travel/api/trips/' + trip.id, async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    bodies.push(route.request().postDataJSON());
    if (bodies.length === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Save unavailable' }),
      });
      return;
    }
    await route.continue();
  });
  await page.getByRole('button', { name: 'Save PTO dates' }).click();
  await expect(page.locator('main [role=alert]')).toContainText('Save unavailable');
  await expect(tripHeader(page, 'Fraction')).toContainText('PTO · 1.35 days');
  await expect(page.locator('.pto-allocation h2')).toHaveText('PTO · 1.35 days');
  await expect(page.getByText('0.85 PTO days selected.')).toBeVisible();
  expect((await (await request.get('/travel/api/trips/' + trip.id)).json()).pto).toEqual(trip.pto);
  await expect(ptoOption(page, START, '0.25')).toBeChecked();
  await expect(ptoOption(page, MIDDLE, 'Half')).toBeChecked();
  await expect(ptoOption(page, END, '0.1')).toBeChecked();
  await expectFits(page);
  await ptoOption(page, END, 'None').click();
  await page.getByRole('button', { name: 'Save PTO dates' }).click();
  await expect(page.locator('main [role=status]')).toContainText('Saved');
  expect(dayAmounts(bodies[0])).toEqual([[START, '0.25'], [MIDDLE, '0.5'], [END, '0.1']]);
  expect(dayAmounts(bodies[1])).toEqual([[START, '0.25'], [MIDDLE, '0.5'], [END, '0']]);
  const saved = await (await request.get('/travel/api/trips/' + trip.id)).json();
  expect(saved.pto_dates.map((row) => [row.on_date, row.amount])).toEqual([
    [START, '0.25'],
    [MIDDLE, '0.5'],
    [END, '0'],
  ]);
});

async function expectFits(page) {
  const fit = await page.locator('.pto-dates').evaluate((el) => ({
    control: el.scrollWidth - el.clientWidth,
    choices: [...el.querySelectorAll('.pto-choices')].map((node) => node.scrollWidth - node.clientWidth),
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(fit.control).toBeLessThanOrEqual(1);
  expect(Math.max(...fit.choices, 0)).toBeLessThanOrEqual(1);
  expect(fit.page).toBeLessThanOrEqual(1);
  const width = page.viewportSize().width;
  for (const day of [START, MIDDLE, END]) {
    await expectReadable(page.locator('.pto-day-date', { hasText: formatDay(day) }), width);
    const labels = page.getByRole('radiogroup', { name: formatDay(day), exact: true }).locator('.pto-choice span');
    const count = await labels.count();
    for (let index = 0; index < count; index += 1) await expectReadable(labels.nth(index), width);
  }
}

async function expectReadable(locator, width) {
  await expect(locator).toBeVisible();
  expect((await locator.innerText()).trim().length).toBeGreaterThan(0);
  const box = await locator.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.height).toBeGreaterThanOrEqual(14);
  const paint = await locator.evaluate((el) => {
    const style = getComputedStyle(el);
    let node = el;
    let background = 'rgb(0, 0, 0)';
    while (node) {
      const color = getComputedStyle(node).backgroundColor;
      const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(color);
      if (match && Number(match[4] ?? 1) > 0.5) {
        background = color;
        break;
      }
      node = node.parentElement;
    }
    return { color: style.color, background, size: parseFloat(style.fontSize) };
  });
  expect(paint.size).toBeGreaterThanOrEqual(13);
  const ink = rgb(paint.color);
  const paper = rgb(paint.background);
  const delta = Math.abs(ink[0] - paper[0]) + Math.abs(ink[1] - paper[1]) + Math.abs(ink[2] - paper[2]);
  expect(delta).toBeGreaterThan(80);
}

function rgb(value) {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  if (!match) throw new Error('No rgb colour in ' + value);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
