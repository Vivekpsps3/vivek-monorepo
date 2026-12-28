import path from 'node:path';
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../../../tests/e2e/fixtures';
import { chooseColorTheme } from '../../../tests/e2e/user-menu.mjs';
import { pageAddButton } from './dates.mjs';
import {
  ACCRUAL_COPY,
  CAP_COPY,
  HPD_COPY,
  NAME_COPY,
  RANGE_COPY,
  START_COPY,
} from '../frontend/src/pto-model.mjs';

const shotDir = process.env.SCREENSHOT_DIR || '';
const base = {
  start_balance_hours: '80',
  balance_as_of: '2026-01-01',
  accrual_hours: '8',
  accrual_cadence: 'monthly',
  cap_hours: null,
  year_start: '01-01',
};

async function putBucket(request, bucket = 'pto', extra = {}) {
  const response = await request.put('/travel/api/pto/policies/' + bucket, { data: { ...base, ...extra } });
  expect(response.ok(), await response.text()).toBeTruthy();
}

async function shot(page, name) {
  if (!shotDir) return;
  mkdirSync(shotDir, { recursive: true });
  const width = page.viewportSize().width;
  const theme = (await page.locator('html').getAttribute('data-theme')) || 'light';
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: path.join(shotDir, name + '-' + width + '-' + theme + '.png'), fullPage: true });
}

for (const width of [390, 1280]) {
  test.describe('pto forms at ' + width, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 800 } });
    test.beforeEach(async ({ request }) => {
      expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
    });

    test('empty, loading, and load error', async ({ page }) => {
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      await page.route('**/travel/api/pto', async route => {
        if (route.request().method() !== 'GET' || !route.request().url().endsWith('/travel/api/pto')) return route.continue();
        await gate;
        await route.continue();
      });
      await page.goto('/travel/pto');
      await expect(page.locator('.pto-skel[aria-busy="true"]')).toBeVisible();
      await expect(page.locator('.pto-tiles ui-skeleton')).toHaveCount(2);
      release();
      await expect(page.getByText('Set up PTO', { exact: true })).toBeVisible();
      await expect(page.getByText("See how much time off you’ll have after each trip.")).toBeVisible();
      const start = page.getByLabel('Starting balance');
      await expect(start).toBeVisible();
      await expect(start).toBeFocused();
      await expect(page.getByRole('heading', { name: 'Add time off', exact: true })).toHaveCount(0);
      const box = await start.boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(width === 390 ? 844 : 800);
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(8);
      await page.unroute('**/travel/api/pto');
      await page.route('**/travel/api/pto', route => route.request().method() === 'GET' && route.request().url().endsWith('/travel/api/pto')
        ? route.fulfill({ status: 500, json: { message: 'PTO unavailable' } })
        : route.continue());
      await page.reload();
      await expect(page.getByRole('heading', { name: "Couldn't load PTO", exact: true })).toBeVisible();
      await page.unroute('**/travel/api/pto');
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'PTO', exact: true })).toBeVisible();
      await expect(page.getByLabel('Starting balance')).toBeVisible();
    });

    test('hard limits, a server 422, a blank cap, and a soft warning', async ({ page }) => {
      await page.goto('/travel/pto');
      const start = page.getByLabel('Starting balance');
      await start.fill('9000');
      await start.blur();
      await expect(page.getByText(START_COPY)).toBeVisible();
      await expect(start).toHaveAttribute('aria-invalid', 'true');
      let puts = 0;
      await page.route('**/travel/api/pto/policies/**', route => {
        if (route.request().method() === 'PUT') puts += 1;
        return route.continue();
      });
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      expect(puts).toBe(0);
      await expect(start).toBeFocused();
      await start.fill('2001');
      await start.blur();
      await expect(page.getByText("That's 250.13 days. Double-check the hours.")).toBeVisible();
      await expect(start).not.toHaveAttribute('aria-invalid', 'true');
      const options = page.locator('.policy-options summary');
      await options.press('Enter');
      const cap = page.getByLabel('Cap (hours)', { exact: true });
      await cap.fill('0');
      await cap.blur();
      await expect(page.getByText(CAP_COPY)).toBeVisible();
      await page.getByLabel('You earn').fill('8');
      await options.click();
      await expect(cap).toBeHidden();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      expect(puts).toBe(0);
      await expect(cap).toBeFocused();
      await cap.fill('');
      await cap.blur();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText('PTO policy saved.', { exact: true })).toBeVisible();
      expect(puts).toBe(1);
      const saved = await (await page.request.get('/travel/api/pto')).json();
      expect(saved.buckets.pto.cap_hours).toBeNull();
      expect(saved.buckets.pto.start_balance_hours).toBe('2001');
      await page.route('**/travel/api/pto/policies/sick', route => route.request().method() === 'PUT'
        ? route.fulfill({ status: 422, json: { code: 'validation_error', message: 'Check the form and try again.', field_errors: { accrual_hours: ACCRUAL_COPY } } })
        : route.continue());
      await page.getByRole('button', { name: 'Set up Sick', exact: true }).click();
      await expect(page.getByLabel('Starting balance')).toBeFocused();
      await page.getByLabel('Starting balance').fill('16');
      await page.getByLabel('You earn').fill('4');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText(ACCRUAL_COPY)).toBeVisible();
      await expect(page.getByLabel('You earn')).toBeFocused();
      await expect(page.getByLabel('You earn')).toHaveValue('4');
      await expect(page.getByLabel('Starting balance')).toHaveValue('16');
    });

    test('save failure keeps the draft and retry resends it', async ({ page }) => {
      await putBucket(page.request);
      await page.goto('/travel/pto');
      await page.getByRole('button', { name: 'Edit PTO', exact: true }).click();
      await page.getByLabel('Starting balance').fill('40');
      const bodies = [];
      let attempts = 0;
      await page.route('**/travel/api/pto/policies/pto', async route => {
        if (route.request().method() !== 'PUT') return route.continue();
        bodies.push(route.request().postDataJSON());
        attempts += 1;
        if (attempts === 1) return route.fulfill({ status: 502, json: { message: 'down' } });
        return route.continue();
      });
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      const alert = page.getByRole('alert');
      await expect(alert).toContainText("Couldn't save your PTO policy.");
      await expect(alert.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
      await expect(page.getByLabel('Starting balance')).toHaveValue('40');
      await page.getByLabel('Starting balance').fill('99');
      await alert.getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(page.getByText('PTO policy saved.', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Edit PTO', exact: true })).toBeFocused();
      expect(bodies[0]).toEqual(bodies[1]);
      expect(bodies[0].start_balance_hours).toBe('40');
    });

    test('entries, chips, client errors, and add retry', async ({ page, request }) => {
      await putBucket(request);
      const trip = await request.post('/travel/api/trips', { data: {
        title: 'Kyoto', start_date: '2026-12-10', end_date: '2026-12-12',
        stays: [{ city: 'Kyoto', arrive_on: '2026-12-10', leave_on: '2026-12-12' }],
      } });
      expect(trip.ok(), await trip.text()).toBeTruthy();
      await page.goto('/travel/pto');
      const counts = page.getByRole('radiogroup', { name: 'Counts against' });
      await expect(counts.getByRole('radio', { name: 'PTO', exact: true })).toBeChecked();
      await counts.getByRole('radio', { name: 'Sick', exact: true }).check();
      await expect(page.getByText('Set up Sick to track this balance.', { exact: true })).toBeVisible();
      await pageAddButton(page).click();
      await expect(page.getByText(NAME_COPY)).toBeVisible();
      await page.getByLabel('Name', { exact: true }).fill('Clinic');
      await page.getByLabel('First day', { exact: true }).fill('2026-12-04');
      await page.getByLabel('Last day', { exact: true }).fill('2026-12-02');
      await page.getByLabel('Last day').blur();
      await expect(page.getByText(RANGE_COPY)).toBeVisible();
      await page.getByLabel('Last day', { exact: true }).fill('2026-12-05');
      let entryAttempts = 0;
      await page.route('**/travel/api/pto/entries', route => {
        if (route.request().method() !== 'POST') return route.continue();
        entryAttempts += 1;
        return entryAttempts === 1
          ? route.fulfill({ status: 502, json: { message: 'down' } })
          : route.continue();
      });
      await pageAddButton(page).click();
      const alert = page.getByRole('alert');
      await expect(alert).toContainText("Couldn't add this time off.");
      await alert.getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(page.locator('.chip').filter({ hasText: 'Sick' })).toBeVisible();
      await expect(page.locator('.chip').filter({ hasText: 'PTO · Trip' })).toBeVisible();
      const saved = await (await request.get('/travel/api/pto')).json();
      expect(saved.entries.find(entry => entry.label === 'Clinic').bucket).toBe('sick');
    });

    test('first-run card dismisses and reports a failed dismiss', async ({ page }) => {
      await putBucket(page.request);
      await page.goto('/travel/pto');
      const addHeading = page.getByRole('heading', { name: 'Add time off', exact: true });
      const sickHeading = page.getByRole('heading', { name: 'Track sick time too', exact: true });
      await expect(sickHeading).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sick: not set up · Set up', exact: true })).toHaveCount(0);
      expect((await sickHeading.boundingBox()).y).toBeGreaterThan((await addHeading.boundingBox()).y);
      await page.route('**/travel/api/settings/pto', route => route.request().method() === 'PUT'
        ? route.fulfill({ status: 502, json: { message: 'down' } })
        : route.continue());
      await page.getByRole('button', { name: 'Not now', exact: true }).click();
      await expect(page.getByRole('alert')).toContainText("Couldn't save that. Retry");
      await page.unroute('**/travel/api/settings/pto');
      await page.getByRole('alert').getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Track sick time too', exact: true })).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Track sick time too', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Sick: not set up · Set up', exact: true })).toBeVisible();
      expect((await page.getByRole('button', { name: 'Sick: not set up · Set up', exact: true }).boundingBox()).y)
        .toBeGreaterThan((await page.getByRole('heading', { name: 'Add time off', exact: true }).boundingBox()).y);
    });

    test('keyboard order, arrow keys, 44px targets, and the cadence wrap', async ({ page, request }) => {
      await putBucket(request);
      await page.goto('/travel/pto');
      await page.locator('.skip-link').focus();
      const seen = [];
      // Forecast markers are focusable. They sit after Add time off, so the
      // scan walks through the booking fields before Sick.
      for (let step = 0; step < 80; step += 1) {
        seen.push(await page.evaluate(() => {
          const el = document.activeElement;
          if (!el) return '';
          const aria = el.getAttribute('aria-label');
          const fromLabel = aria || (el.labels && el.labels[0] && el.labels[0].innerText) || (el.closest('label') && el.closest('label').innerText) || el.innerText || '';
          const kind = el.tagName === 'INPUT' ? el.type : el.tagName.toLowerCase();
          return kind + ':' + fromLabel.replace(/\s+/g, ' ').trim();
        }));
        await page.keyboard.press('Tab');
      }
      let from = 0;
      const at = token => {
        const index = seen.indexOf(token, from);
        if (index >= 0) from = index + 1;
        return index;
      };
      const order = [
        'a:Skip to content',
        'a:Open Hub',
        'a:PTO',
        'button:Edit PTO',
        'radio:PTO',
        'text:Name',
        'date:First day',
        'date:Last day',
        'button:Add',
        'button:Set up Sick',
        'button:Not now',
      ].map(at);
      expect(order, seen.join(' | ')).not.toContain(-1);
      for (let index = 1; index < order.length; index += 1) expect(order[index]).toBeGreaterThan(order[index - 1]);
      const counts = page.getByRole('radiogroup', { name: 'Counts against' });
      await counts.getByRole('radio', { name: 'PTO', exact: true }).focus();
      await page.keyboard.press('ArrowRight');
      await expect(counts.getByRole('radio', { name: 'Sick', exact: true })).toBeChecked();
      await page.getByRole('button', { name: 'Edit PTO', exact: true }).click();
      await expect(page.getByLabel('Starting balance')).toBeFocused();
      const cadence = page.getByRole('radiogroup', { name: 'How often' });
      const tops = [];
      for (let index = 0; index < 5; index += 1) {
        const box = await cadence.locator('.segment').nth(index).boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        tops.push(box.y);
      }
      for (const segment of await counts.locator('.segment').all()) {
        expect((await segment.boundingBox()).height).toBeGreaterThanOrEqual(44);
      }
      expect((await pageAddButton(page).boundingBox()).height).toBeGreaterThanOrEqual(44);
      if (width === 390) {
        expect(Math.abs(tops[0] - tops[2])).toBeLessThan(2);
        expect(tops[3]).toBeGreaterThan(tops[0] + 20);
        expect(Math.abs(tops[3] - tops[4])).toBeLessThan(2);
      } else {
        expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Edit PTO', exact: true })).toBeFocused();
    });

    test('hours in a workday save and change the days figure only', async ({ page, request }) => {
      await putBucket(request, 'pto', { start_balance_hours: '100', accrual_hours: '0' });
      await page.goto('/travel/pto');
      await expect(page.locator('.tile-balance').getByText('12.5 days · 100 h', { exact: true })).toHaveCount(1);
      await page.goto('/travel/settings');
      const hours = page.getByLabel('Hours in a workday');
      await expect(hours).toHaveValue('8');
      await hours.fill('7.125');
      await hours.blur();
      await expect(page.getByText(HPD_COPY)).toBeVisible();
      await hours.fill('25');
      await hours.blur();
      await expect(page.getByText(HPD_COPY)).toBeVisible();
      await page.getByRole('button', { name: 'Save hours', exact: true }).click();
      await expect(page.getByText(HPD_COPY)).toBeVisible();
      expect((await (await request.get('/travel/api/settings')).json()).pto.hours_per_day).toBe('8');
      await hours.fill('7,5');
      await hours.blur();
      await expect(hours).toHaveValue('7.5');
      await page.getByRole('button', { name: 'Save hours', exact: true }).click();
      await expect(page.getByText('Hours in a workday saved.', { exact: true })).toBeVisible();
      const link = page.getByRole('link', { name: 'PTO policy', exact: true });
      expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
      let seriesAfterReturn = 0;
      page.on('request', request => {
        if (request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/pto/series')) seriesAfterReturn += 1;
      });
      await link.click();
      await expect(page.locator('.tile-balance').getByText('13.33 days · 100 h', { exact: true })).toHaveCount(1);
      await expect(page.locator('travel-pto-chart')).toHaveCount(1);
      expect(seriesAfterReturn).toBe(1);
      expect((await (await request.get('/travel/api/pto')).json()).buckets.pto.start_balance_hours).toBe('100');
    });

    test('one combined chart at the required height', async ({ page, request }) => {
      await putBucket(request, 'pto', { start_balance_hours: '80', accrual_hours: '8' });
      await putBucket(request, 'sick', { start_balance_hours: '24', accrual_hours: '4' });
      const seriesHits = [];
      page.on('request', requestHit => {
        if (requestHit.method() === 'GET' && new URL(requestHit.url()).pathname.endsWith('/pto/series')) seriesHits.push(requestHit.url());
      });
      await page.goto('/travel/pto');
      await expect(page.locator('travel-pto-chart')).toHaveCount(1);
      await expect(page.locator('svg.pto-forecast')).toBeVisible();
      const box = await page.locator('svg.pto-forecast').boundingBox();
      expect(Math.round(box.height)).toBe(width === 390 ? 220 : 300);
      if (width === 1280) {
        const tiles = await page.locator('.pto-tiles').boundingBox();
        const add = await page.getByRole('heading', { name: 'Add time off', exact: true }).boundingBox();
        expect(Math.abs(tiles.width - 320)).toBeLessThan(2);
        expect(add.x).toBeGreaterThan(tiles.x + tiles.width - 1);
        expect(box.y).toBeGreaterThan(tiles.y + tiles.height - 1);
      }
      expect(seriesHits).toHaveLength(1);
      await expect(page.locator('table caption')).toHaveText('Balance by month');
      await expect(page.locator('svg.pto-forecast')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.locator('circle.pto-marker-pto').first()).toBeAttached();
      await expect(page.locator('rect.pto-marker-sick').first()).toBeAttached();
      await expect(page.locator('path.pto-future').first()).toBeAttached();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      for (const theme of ['light', 'dark']) {
        await chooseColorTheme(page, theme);
        await expect(page.locator('svg.pto-forecast')).toBeVisible();
        const themed = await page.locator('svg.pto-forecast').boundingBox();
        expect(Math.round(themed.height)).toBe(width === 390 ? 220 : 300);
        const axe = await new AxeBuilder({ page }).analyze();
        expect(axe.violations.filter(item => ['serious', 'critical'].includes(item.impact)), theme).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    });

    test('a failed chart request leaves the forms usable and retries once', async ({ page, request }) => {
      await putBucket(request);
      let series = 0;
      await page.route('**/travel/api/pto/series', route => {
        series += 1;
        if (series === 1) return route.fulfill({ status: 500, json: { message: 'down' } });
        return route.continue();
      });
      await page.goto('/travel/pto');
      await expect(page.getByText("Couldn't load the balance chart.", { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Edit PTO', exact: true })).toBeEnabled();
      await expect(page.getByLabel('Name', { exact: true })).toBeEnabled();
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(page.locator('travel-pto-chart')).toHaveCount(1);
      expect(series).toBe(2);
      await page.getByRole('button', { name: 'Edit PTO', exact: true }).click();
      await page.getByLabel('Starting balance').fill('48');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText('PTO policy saved.', { exact: true })).toBeVisible();
      await expect(page.locator('travel-pto-chart')).toHaveCount(1);
      expect(series).toBe(3);
    });

    test('preview stays tied to the dates and the selected bucket', async ({ page }) => {
      await putBucket(page.request, 'pto', { start_balance_hours: '80', accrual_hours: '0' });
      await page.goto('/travel/pto');
      await page.getByLabel('Name', { exact: true }).fill('Family visit');
      await page.getByLabel('First day', { exact: true }).fill('2026-12-01');
      await page.getByLabel('Last day', { exact: true }).fill('2026-12-02');
      const seen = [];
      page.on('request', request => {
        if (request.url().includes('/travel/api/pto/preview')) seen.push(new URL(request.url()).searchParams.get('bucket'));
      });
      await page.getByRole('button', { name: 'Preview balance', exact: true }).click();
      await expect(page.getByText(/Before:/)).toBeVisible();
      await page.getByLabel('Last day', { exact: true }).fill('2026-12-03');
      await expect(page.getByText(/Before:/)).toHaveCount(0);
      await page.getByRole('radio', { name: 'Sick', exact: true }).check();
      await page.getByRole('button', { name: 'Preview balance', exact: true }).click();
      await expect.poll(() => seen).toEqual(['pto', 'sick']);
    });

    test('edited hours round and an untouched value stays exact', async ({ page, request }) => {
      await putBucket(request, 'pto', { start_balance_hours: '12.3', accrual_hours: '8' });
      await page.goto('/travel/pto');
      await page.getByRole('button', { name: 'Edit PTO', exact: true }).click();
      const start = page.getByLabel('Starting balance');
      await expect(start).toHaveValue('12.3');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText('PTO policy saved.', { exact: true })).toBeVisible();
      let saved = await (await request.get('/travel/api/pto')).json();
      expect(saved.buckets.pto.start_balance_hours).toBe('12.3');
      expect(saved.buckets.pto.accrual_hours).toBe('8');
      await page.getByRole('button', { name: 'Edit PTO', exact: true }).click();
      const earn = page.getByLabel('You earn');
      await earn.fill('12,3');
      await earn.blur();
      await expect(earn).toHaveValue('12.25');
      await expect(page.getByText('Rounded to 12.25 h.', { exact: true })).toBeVisible();
      await expect(start).toHaveValue('12.3');
      await page.getByLabel('Name', { exact: true }).fill('Family visit');
      await page.getByLabel('First day', { exact: true }).fill('2026-12-01');
      await page.getByLabel('Last day', { exact: true }).fill('2026-12-02');
      await page.getByRole('button', { name: 'Preview balance', exact: true }).click();
      await expect(page.getByText(/Before:/)).toBeVisible();
      const put = page.waitForResponse((response) => (
        response.url().includes('/travel/api/pto/policies/pto') && response.request().method() === 'PUT' && response.ok()
      ));
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await put;
      await expect(page.getByText(/Before:/)).toHaveCount(0);
      saved = await (await request.get('/travel/api/pto')).json();
      expect(saved.buckets.pto.start_balance_hours).toBe('12.3');
      expect(saved.buckets.pto.accrual_hours).toBe('12.25');
    });
  });
}

test('remove sick keeps history and a dated correction previews it', async ({ page, request }) => {
  test.setTimeout(90_000);
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
  await putBucket(request, 'pto', { start_balance_hours: '100', accrual_hours: '0' });
  await putBucket(request, 'sick', { start_balance_hours: '80', accrual_hours: '0', balance_as_of: '2026-01-01' });
  for (const entry of [
    { label: 'Clinic', start_date: '2026-02-02', end_date: '2026-02-02', days: '1', bucket: 'sick' },
    { label: 'Flu', start_date: '2026-12-04', end_date: '2026-12-05', days: '2', bucket: 'sick' },
    { label: 'Family', start_date: '2026-12-01', end_date: '2026-12-01', days: '1', bucket: 'pto' },
  ]) {
    const saved = await request.post('/travel/api/pto/entries', { data: entry });
    expect(saved.ok(), await saved.text()).toBeTruthy();
  }
  const trip = await request.post('/travel/api/trips', {
    data: { title: 'Kyoto', start_date: '2026-12-10', end_date: '2026-12-12', counts_as_pto: true },
  });
  expect(trip.ok(), await trip.text()).toBeTruthy();
  const tripId = (await trip.json()).id;
  expect((await request.put('/travel/api/settings/pto', { data: { sick_prompt_dismissed: true } })).ok()).toBeTruthy();

  async function ledger() {
    const board = await (await request.get('/travel/api/pto')).json();
    const detail = await (await request.get('/travel/api/trips/' + tripId)).json();
    return {
      entries: board.entries.map(row => ({
        id: row.id, label: row.label, bucket: row.bucket, days: row.days,
        start_date: row.start_date, end_date: row.end_date, trip_id: row.trip_id,
      })),
      pto: board.buckets.pto.start_balance_hours,
      sick: board.buckets.sick,
      dismissed: board.pto_sick_prompt_dismissed,
      allocations: detail.pto_dates,
    };
  }

  const before = await ledger();
  expect(before.entries.filter(row => row.bucket === 'sick')).toHaveLength(2);
  expect(before.allocations.length).toBeGreaterThan(0);
  expect(before.dismissed).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel/pto');
  const remove = page.getByRole('button', { name: 'Remove Sick policy', exact: true });
  await expect(remove).toBeVisible();
  expect((await remove.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  let removals = 0;
  page.on('request', hit => {
    if (hit.method() === 'POST' && new URL(hit.url()).pathname.endsWith('/pto/policies/sick/removal')) removals += 1;
  });
  await remove.click();
  const dialog = page.getByRole('dialog', { name: 'Remove Sick policy' });
  await expect(dialog).toContainText('clears its saved setup');
  await expect(dialog).toContainText('shows the sick-time prompt again');
  await expect(dialog).toContainText('Past sick leave, future allocations, and every PTO row stay.');
  await dialog.getByRole('button', { name: 'Keep Sick policy', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(removals).toBe(0);
  expect(await ledger()).toEqual(before);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/travel/pto');
  await page.getByRole('button', { name: 'Remove Sick policy', exact: true }).click();
  const conflicted = await request.put('/travel/api/pto/policies/sick', {
    data: { ...base, start_balance_hours: '64', accrual_hours: '0' },
  });
  expect(conflicted.ok(), await conflicted.text()).toBeTruthy();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Sick policy', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    "Couldn't remove the Sick policy. Nothing was changed. Try again.",
  );
  let duringConflict = await ledger();
  expect(duringConflict.entries).toEqual(before.entries);
  expect(duringConflict.allocations).toEqual(before.allocations);
  expect(duringConflict.pto).toBe('100');
  expect(duringConflict.sick.start_balance_hours).toBe('64');
  expect(duringConflict.sick.configured).toBe(true);
  const refreshed = page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === 'GET' && url.pathname.endsWith('/travel/api/pto') && response.ok();
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Keep Sick policy', exact: true }).click();
  await refreshed;
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit Sick', exact: true }).click();
  await expect(page.getByLabel('Starting balance')).toHaveValue('64');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  let failures = 0;
  await page.route('**/travel/api/pto/policies/sick/removal', route => {
    failures += 1;
    if (failures === 1) return route.fulfill({ status: 502, json: { message: 'down' } });
    return route.continue();
  });
  const duringFailure = await ledger();
  await page.getByRole('button', { name: 'Remove Sick policy', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Sick policy', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    "Couldn't remove the Sick policy. Nothing was changed. Try again.",
  );
  expect(await ledger()).toEqual(duringFailure);
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Sick policy', exact: true }).click();
  await expect(page.getByText('Sick policy removed.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Track sick time too', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Clinic', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Flu', exact: true })).toBeVisible();
  const removed = await ledger();
  expect(removed.entries).toEqual(before.entries);
  expect(removed.allocations).toEqual(before.allocations);
  expect(removed.pto).toBe('100');
  expect(removed.sick).toBeNull();
  expect(removed.dismissed).toBe(false);

  await page.getByRole('button', { name: 'Set up Sick', exact: true }).click();
  await page.getByLabel('Starting balance').fill('80');
  await page.getByLabel('You earn').fill('0');
  await page.getByLabel('Balance as of').fill('2026-01-01');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Sick policy saved.', { exact: true })).toBeVisible();
  const restored = await ledger();
  expect(restored.entries).toEqual(before.entries);

  const impacts = [];
  await page.route('**/travel/api/pto/policies/sick/impact', async route => {
    const upstream = await route.fetch();
    const raw = await upstream.text();
    let body = null;
    try { body = JSON.parse(raw); } catch { body = null; }
    impacts.push({ post: route.request().postData() || '', status: upstream.status(), body });
    await route.fulfill({
      status: upstream.status(),
      contentType: upstream.headers()['content-type'] || 'application/json',
      body: raw,
    });
  });
  await page.getByRole('button', { name: 'Edit Sick', exact: true }).click();
  const start = page.getByLabel('Starting balance');
  await start.fill('40');
  await start.blur();
  await expect.poll(() => impacts.filter(row => row.status === 200).length).toBeGreaterThan(0);
  const firstBody = impacts.filter(row => row.status === 200).at(-1).body;
  expect(firstBody.entries_rewritten).toBe(false);
  await expect(page.getByText(/Balance today would be .* Past leave stays recorded\./)).toBeVisible();
  expect(await ledger()).toMatchObject({ entries: before.entries, allocations: before.allocations });
  const seen = impacts.length;
  await page.getByLabel('Balance as of').fill('2026-11-01');
  await page.getByLabel('Balance as of').blur();
  await expect.poll(() => impacts.slice(seen).some(row => (
    row.status === 200 && row.post.includes('2026-11-01')
  ))).toBe(true);
  const movedBody = impacts.slice(seen).filter(row => (
    row.status === 200 && row.post.includes('2026-11-01')
  )).at(-1).body;
  expect(movedBody.entries_rewritten).toBe(false);
  expect(movedBody.balance_today_hours).not.toBe(firstBody.balance_today_hours);
  const hours = String(movedBody.balance_today_hours).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await expect(page.getByText(new RegExp('Balance today would be .*' + hours + ' h'))).toBeVisible();
  const savedToast = page.getByText('Sick policy saved.', { exact: true });
  const alreadySaved = await savedToast.count();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => savedToast.count()).toBeGreaterThan(alreadySaved);
  const corrected = await ledger();
  expect(corrected.entries).toEqual(before.entries);
  expect(corrected.allocations).toEqual(before.allocations);
  expect(corrected.sick.start_balance_hours).toBe('40');
  expect(corrected.sick.balance_as_of).toBe('2026-11-01');
  await expect(page.getByRole('heading', { name: 'Clinic', exact: true })).toBeVisible();
});

test('scheduled accrual previews, cancels, and confirms without backfill', async ({ page, request }) => {
  test.setTimeout(90_000);
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
  await putBucket(request, 'pto', {
    start_balance_hours: '40',
    accrual_hours: '8',
    accrual_cadence: 'monthly',
    balance_as_of: '2026-01-01',
  });
  const entry = await request.post('/travel/api/pto/entries', {
    data: { label: 'Clinic', start_date: '2026-04-02', end_date: '2026-04-02', days: '1', bucket: 'pto' },
  });
  expect(entry.ok(), await entry.text()).toBeTruthy();
  const trip = await request.post('/travel/api/trips', {
    data: { title: 'Kyoto', start_date: '2026-12-10', end_date: '2026-12-12', counts_as_pto: true },
  });
  expect(trip.ok(), await trip.text()).toBeTruthy();
  const tripId = (await trip.json()).id;
  const board = async () => (await request.get('/travel/api/pto')).json();
  const allocations = async () => (await (await request.get('/travel/api/trips/' + tripId)).json()).pto_dates;
  const before = await board();
  const beforeAllocations = await allocations();
  expect(before.buckets.pto.accrual_mode).toBe('daily');
  expect(before.buckets.pto.accrual_anchor).toBeNull();
  expect(before.buckets.pto.accrual_version).toBe(0);
  expect(beforeAllocations.length).toBeGreaterThan(0);

  const impacts = [];
  const puts = [];
  await page.route('**/travel/api/pto/policies/pto/impact', async route => {
    const upstream = await route.fetch();
    const raw = await upstream.text();
    let body = null;
    try { body = JSON.parse(raw); } catch { body = null; }
    impacts.push({ status: upstream.status(), body, post: route.request().postData() || '' });
    await route.fulfill({
      status: upstream.status(),
      contentType: upstream.headers()['content-type'] || 'application/json',
      body: raw,
    });
  });
  page.on('request', hit => {
    const path = new URL(hit.url()).pathname;
    if (hit.method() === 'PUT' && path.endsWith('/travel/api/pto/policies/pto')) puts.push(hit.postData() || '');
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/travel/pto');
  await page.getByRole('button', { name: 'Edit PTO', exact: true }).click();
  const schedule = page.getByRole('radio', { name: 'On a schedule', exact: true });
  const scheduleBox = await page.locator('.segment', { has: schedule }).boundingBox();
  expect(scheduleBox.height).toBeGreaterThanOrEqual(44);
  await schedule.check();
  const anchor = page.getByLabel('First posting date');
  await anchor.fill('2026-01-31');
  await anchor.blur();
  await expect.poll(() => impacts.filter(row => row.status === 200 && row.post.includes('2026-01-31')).length).toBeGreaterThan(0);
  const preview = impacts.filter(row => row.status === 200 && row.post.includes('2026-01-31')).at(-1).body;
  expect(preview.entries_rewritten).toBe(false);
  expect(preview.balance_today_hours).not.toBe(before.buckets.pto.balance_today_hours);
  const hours = String(preview.balance_today_hours).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await expect(page.getByText(new RegExp('Balance today would be .*' + hours + ' h'))).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Change accrual schedule' });
  await expect(dialog).toContainText(preview.balance_today_hours);
  await expect(dialog).toContainText('The starting balance and recorded leave stay.');
  await dialog.getByRole('button', { name: 'Keep current accrual', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(puts).toEqual([]);
  const cancelled = await board();
  expect(cancelled.buckets.pto.accrual_mode).toBe('daily');
  expect(cancelled.buckets.pto.accrual_anchor).toBeNull();
  expect(cancelled.buckets.pto.accrual_version).toBe(0);
  expect(cancelled.buckets.pto.start_balance_hours).toBe('40');
  expect(cancelled.entries.map(row => row.label)).toEqual(before.entries.map(row => row.label));
  expect(await allocations()).toEqual(beforeAllocations);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save schedule', exact: true }).click();
  await expect(page.getByText('PTO policy saved.', { exact: true })).toBeVisible();
  expect(puts).toHaveLength(1);
  const sent = JSON.parse(puts[0]);
  expect(sent.accrual_mode).toBe('scheduled');
  expect(sent.accrual_anchor).toBe('2026-01-31');
  expect(sent.accrual_version).toBe(0);
  expect(sent.start_balance_hours).toBe('40');
  const saved = await board();
  expect(saved.buckets.pto.accrual_mode).toBe('scheduled');
  expect(saved.buckets.pto.accrual_anchor).toBe('2026-01-31');
  expect(saved.buckets.pto.accrual_version).toBe(1);
  expect(saved.buckets.pto.start_balance_hours).toBe('40');
  expect(saved.buckets.pto.balance_as_of).toBe('2026-01-01');
  expect(saved.buckets.pto.balance_today_hours).toBe(preview.balance_today_hours);
  expect(saved.entries.map(row => ({ label: row.label, days: row.days, start_date: row.start_date }))).toEqual(
    before.entries.map(row => ({ label: row.label, days: row.days, start_date: row.start_date })),
  );
  expect(await allocations()).toEqual(beforeAllocations);
});

test('painter scenes for the stacked review', async ({ page, request }) => {
  test.setTimeout(180_000);
  const widths = (process.env.SHOT_WIDTHS || '390,1280').split(',').map(Number);
  const themes = (process.env.SHOT_THEMES || 'light,dark').split(',');
  for (const width of widths) for (const theme of themes) {
    expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.goto('/travel/pto');
    await chooseColorTheme(page, theme);
    await expect(page.getByText('Set up PTO', { exact: true })).toBeVisible();
    await shot(page, 'pto-empty');
    await putBucket(request, 'pto', { start_balance_hours: '100', accrual_hours: '8' });
    await page.goto('/travel/pto');
    await expect(page.getByRole('heading', { name: 'Track sick time too', exact: true })).toBeVisible();
    await shot(page, 'pto-first-run');
    await putBucket(request, 'sick', { start_balance_hours: '24', accrual_hours: '4' });
    await page.goto('/travel/pto');
    await expect(page.getByText('Sick', { exact: true }).first()).toBeVisible();
    await shot(page, 'pto-both');
    await page.route('**/travel/api/pto/policies/sick', route => route.request().method() === 'PUT'
      ? route.fulfill({ status: 422, json: { code: 'validation_error', message: 'Check the form and try again.', field_errors: { accrual_hours: ACCRUAL_COPY } } })
      : route.continue());
    await page.getByRole('button', { name: 'Edit Sick', exact: true }).click();
    await page.getByLabel('Starting balance').fill('2001');
    await page.getByLabel('Starting balance').blur();
    await page.getByLabel('You earn').fill('4');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(ACCRUAL_COPY)).toBeVisible();
    await expect(page.getByText(/That's 250\.13 days/)).toBeVisible();
    await shot(page, 'pto-sick-422');
    await page.unroute('**/travel/api/pto/policies/sick');
    await page.goto('/travel/settings');
    await expect(page.getByLabel('Hours in a workday')).toHaveValue('8');
    await shot(page, 'settings-hours');
  }
});

test('PTO and Sick distinguish every two weeks from twice a month and show saved options', async ({ page, request }) => {
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
  await page.goto('/travel/pto');
  for (const [bucket, label] of [['PTO', 'Every two weeks'], ['Sick', 'Twice a month']]) {
    if (bucket === 'Sick') await page.getByRole('button', { name: 'Set up Sick', exact: true }).click();
    const form = page.locator('.policy-form');
    await form.getByRole('textbox', { name: 'Starting balance (hours)', exact: true }).fill('0');
    await form.getByLabel('Balance as of').fill('2026-01-01');
    await form.getByRole('textbox', { name: 'Hours you earn', exact: true }).fill('1');
    await form.getByRole('radio', { name: label, exact: true }).check();
    await expect(form.getByRole('radiogroup', { name: 'When are the hours credited?' })
      .getByRole('radio', { name: 'Each day' })).toBeChecked();
    await expect(form.getByLabel('Cap (hours)')).toBeHidden();
    await form.locator('summary').press('Enter');
    await form.getByLabel('Cap (hours)').fill('160');
    await form.getByLabel('Policy year starts').selectOption('04');
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(bucket + ' policy saved.', { exact: true })).toBeVisible();
  }
  const { buckets } = await (await request.get('/travel/api/pto')).json();
  expect(buckets.pto.accrual_cadence).toBe('biweekly');
  expect(buckets.sick.accrual_cadence).toBe('semimonthly');
  expect(buckets.pto.balance_today_hours).not.toBe(buckets.sick.balance_today_hours);
  await page.reload();
  await page.getByRole('button', { name: 'Edit Sick', exact: true }).click();
  await expect(page.locator('.policy-options summary')).toContainText('160 h cap · Starts Apr 1');
  await expect(page.getByLabel('Cap (hours)')).toBeHidden();
  await expect(page.getByRole('radio', { name: 'Twice a month' })).toBeChecked();
});
