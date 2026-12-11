import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '../../../tests/e2e/fixtures';
import { syntheticVault } from '../../../tests/e2e/synthetic-vault-harness';

const KEY = 'synthetic-photo-key-photo04';
const ORIGIN = 'https://photos.synthetic.test';
const DATE = '2024-03-10';
const DAY = `/pixels/day?date=${DATE}&from=year&year=2024`;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGMQT27EihiGlgQAarA+wcl2HNAAAAAASUVORK5CYII=',
  'base64',
);

function dayBody() {
  const assets = Array.from({ length: 12 }, (_, index) => ({
    id: `asset-${index}`,
    file_created_at: '2024-03-10T08:30:00.000Z',
    local_offset_hours: -8,
    capture_clock: `${String(index).padStart(2, '0')}:30`,
  }));
  return {
    state: 'ready',
    date: DATE,
    origin: ORIGIN,
    version: '3.3.5',
    assets,
    next_cursor: null,
    total: assets.length,
    empty: false,
    missing_capture_date: 1,
    excluded: { locked: 1, trash: 0, hidden: 0, archive: 0, partner: 1 },
  };
}

async function visit(page: Page, path: string): Promise<void> {
  await page.evaluate(next => {
    history.pushState(null, '', next);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  }, path);
  await page.waitForURL(url => `${url.pathname}${url.search}` === path);
}

async function activate(target: Locator, touch: boolean): Promise<void> {
  if (touch) await target.tap();
  else {
    await target.focus();
    await target.press('Enter');
  }
}

async function openPhotos(page: Page): Promise<void> {
  await visit(page, '/settings/photos');
}

async function quietScore(day: Locator): Promise<string> {
  await expect(day.getByRole('heading', { name: /Mar 10, 2024/ })).toBeVisible();
  const sources = day.locator('details.day-sources');
  if ((await sources.getAttribute('open')) === null) await sources.locator('summary').click();
  await expect(sources.locator('.meta')).toContainText('0 activities');
  const quiet = await day.locator('.day-detail').getAttribute('data-score-vector');
  expect(quiet).toContain('"date":"2024-03-10"');
  expect(quiet).toContain('"town":0');
  expect(quiet).toContain('"media":0');
  expect(quiet).toContain('"trip":0');
  expect(quiet).toContain('"score":0');
  expect(quiet).toContain('"level":0');
  expect(quiet).not.toContain('photo');
  expect(quiet).not.toContain('asset');
  return quiet ?? '';
}

for (const { width, height, theme, touch } of [
  { width: 390, height: 844, theme: 'light', touch: true },
  { width: 390, height: 844, theme: 'dark', touch: true },
  { width: 1280, height: 800, theme: 'light', touch: false },
  { width: 1280, height: 800, theme: 'dark', touch: false },
] as const) {
  test.describe(`pixels photos ${width}x${height} ${theme}`, () => {
    test.describe.configure({ timeout: 180_000 });
    test.use({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: 'reduce',
      colorScheme: theme === 'dark' ? 'dark' : 'light',
      timezoneId: 'Asia/Kolkata',
    });

    test('shows memories on a quiet day and keeps the day after opening Immich', async ({ page, request }, info) => {
      let dayCalls = 0;
      let failNext = false;
      const monthsRead: string[] = [];
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.context().route('https://photos.synthetic.test/**', route => {
        const url = route.request().url();
        expect(url).not.toContain(KEY);
        expect(url).not.toContain('api_key');
        expect(url).not.toContain('2283');
        expect(url).not.toContain('original');
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<!doctype html><title>Immich</title><p>Synthetic asset</p>',
        });
      });
      expect((await request.post('/e2e/reset?seed=pixels')).ok()).toBeTruthy();
      await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
      const vault = await syntheticVault(page);
      // The synthetic vault owns /api/** . Pixels and keepsakes stay on the e2e server.
      // Immich stays on this fixture and is not forwarded.
      for (const pattern of ['**/api/pixels**', '**/api/town/keepsakes**']) {
        await page.route(pattern, async route => {
          await route.fulfill({ response: await route.fetch() });
        });
      }
      await page.route('**/api/photos/immich/**', async route => {
        const url = route.request().url();
        expect(url).not.toContain(KEY);
        expect(url).not.toContain('2283');
        expect(url).not.toContain('original');
        if (url.includes('/probe')) {
          await route.fulfill({
            json: { state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'abc' },
          });
          return;
        }
        if (url.includes('/day')) {
          dayCalls += 1;
          if (failNext) {
            failNext = false;
            await route.fulfill({ json: { state: 'unreachable', version: '3.3.5' } });
            return;
          }
          await route.fulfill({ json: dayBody() });
          return;
        }
        if (url.endsWith('/months')) {
          await route.fulfill({
            json: { state: 'ready', version: '3.4.2', immich_user_id: 'abc', months: ['2024-03', '2024-01', '2023-07'] },
          });
          return;
        }
        if (url.endsWith('/month')) {
          const { date: month, cursor } = route.request().postDataJSON() as { date: string; cursor?: string };
          monthsRead.push(month);
          const latest = month === '2024-03';
          const assets = dayBody().assets.slice(cursor ? 8 : 0, latest ? (cursor ? 12 : 8) : 2)
            .map(asset => ({ ...asset, id: `${month}-${asset.id}`, capture_date: latest ? DATE : `${month}-01` }));
          await route.fulfill({
            json: {
              ...dayBody(), assets, date: month, total: latest ? 12 : assets.length,
              next_cursor: latest && !cursor ? 'next' : null, immich_user_id: 'abc',
            },
          });
          return;
        }
        await route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      });
      await page.goto('/settings/photos');
      await vault.open('/hub');
      await openPhotos(page);
      await visit(page, DAY);
      const day = page.locator('app-day-detail');
      const photos = day.locator('app-day-photos');
      const strip = photos.locator('[data-source="photos"]');
      await expect(photos.locator('[role="status"]')).toHaveText('Photos are not connected.');
      await expect(photos.getByText('No photos on this day.')).toHaveCount(0);
      await expect(strip).toHaveAttribute('data-source-state', 'absent');
      expect(dayCalls).toBe(0);
      const quiet = await quietScore(day);

      await openPhotos(page);
      await page.getByLabel('Photo server', { exact: true }).fill(ORIGIN);
      await page.getByLabel('API key', { exact: true }).fill(KEY);
      await activate(page.getByRole('button', { name: 'Test connection' }), touch);
      await expect(page.locator('#photo-status')).toHaveText(`Connected to ${ORIGIN}. Immich 3.3.5.`);
      await visit(page, '/pixels?year=2024');
      const byApp = page.getByRole('radio', { name: 'By app' });
      await expect(byApp).toBeVisible();
      await activate(byApp, touch);
      await expect(byApp).toBeChecked();
      failNext = true;
      await visit(page, DAY);
      await expect(photos.locator('[role="status"]')).toHaveText('The photo server did not respond. This is not an empty day.');
      await expect(photos.getByText('No photos on this day.')).toHaveCount(0);
      await expect(strip).toHaveAttribute('data-source-state', 'unavailable');
      const retry = photos.getByRole('button', { name: 'Read this day again' });
      expect((await retry.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await activate(retry, touch);
      await expect(photos.locator('[role="status"]')).toHaveText(`Photos on ${DATE}.`);
      const firstThumbnail = photos.locator('img').first();
      await expect(firstThumbnail).toHaveAttribute('src', /^data:image\/png;base64,/);
      await expect.poll(() => firstThumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await expect(photos.getByText('Locked assets stay excluded.')).toBeVisible();
      await expect(photos.getByText('Partner assets stay excluded.')).toBeVisible();
      await expect(photos.getByText('1 asset has no capture time zone and is not on a day.')).toBeVisible();
      await expect(photos.getByText('No photos on this day.')).toHaveCount(0);
      await expect(photos.getByText('14:00')).toHaveCount(0);
      expect(await quietScore(day)).toBe(quiet);
      await expect(strip).toHaveAttribute('data-color-filter', 'app');
      await expect(strip).toHaveAttribute('data-photo-filter', 'timeline');
      const open = photos.getByRole('link', { name: 'Open photo at 11:30 in Immich' });
      await open.scrollIntoViewIfNeeded();
      const grid = photos.locator('.day-grid');
      const stripScroll = await grid.evaluate(node => node.scrollTop);
      const pageScroll = await page.evaluate(() => window.scrollY);
      expect(stripScroll).toBeGreaterThan(0);
      expect((await open.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      const href = await open.getAttribute('href');
      expect(href).toBe(`${ORIGIN}/photos/asset-11`);
      expect(href).not.toContain(KEY);
      const popupPromise = page.waitForEvent('popup');
      await activate(open, touch);
      const popup = await popupPromise;
      await expect(popup).toHaveURL(`${ORIGIN}/photos/asset-11`);
      expect(popup.url()).not.toContain(KEY);
      await expect(popup.getByText('Synthetic asset')).toBeVisible();
      await popup.close();
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === DATE && url.searchParams.get('from') === 'year' && url.searchParams.get('year') === '2024');
      expect(await grid.evaluate(node => node.scrollTop)).toBe(stripScroll);
      expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
      await expect(strip).toHaveAttribute('data-color-filter', 'app');
      expect(await page.evaluate(() => localStorage.getItem('pixels.colorBy'))).toBe('app');
      await expect(photos.locator('[role="status"]')).toHaveText(`Photos on ${DATE}.`);
      expect(await quietScore(day)).toBe(quiet);
      const motion = await photos.evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
      expect((await new AxeBuilder({ page }).include('app-day-photos').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      expect(page.url()).not.toContain(KEY);
      expect(page.url()).not.toContain('2283');
      await expect(page.getByText(KEY)).toHaveCount(0);
      await page.screenshot({ path: info.outputPath(`pixels-photos-${theme}.png`) });

      await page.getByRole('navigation', { name: 'Pixels views' }).getByRole('link', { name: 'Photos' }).click();
      await expect(page).toHaveURL(/\/pixels\/photos$/);
      const gallery = page.locator('app-photos-page');
      const more = gallery.getByRole('button', { name: 'Show more photos' });
      await expect(gallery.getByRole('radio', { name: 'All', exact: true })).toBeChecked();
      await expect(gallery.getByRole('status')).toContainText('8 photos loaded');
      expect(monthsRead).toEqual(['2024-03']);
      await activate(more, touch);
      await expect(gallery.getByRole('status')).toContainText('12 photos loaded');
      await activate(more, touch);
      await expect(gallery.getByRole('status')).toContainText('14 photos loaded');
      await activate(more, touch);
      await expect(gallery.getByRole('status')).toHaveText('16 photos');
      await expect(gallery.getByText('Jul 1, 2023').first()).toBeVisible();
      expect(monthsRead).toEqual(['2024-03', '2024-03', '2024-01', '2023-07']);

      await activate(gallery.getByRole('radio', { name: 'Year', exact: true }), touch);
      await expect(page).toHaveURL(/\/pixels\/photos\?year=2024$/);
      const yearPicker = gallery.getByRole('combobox', { name: 'Year', exact: true });
      await expect(yearPicker).toHaveValue('2024');
      await expect(gallery.getByRole('status')).toHaveText('8 photos loaded');
      await activate(more, touch);
      await expect(gallery.getByRole('status')).toHaveText('12 photos loaded');
      await activate(more, touch);
      await expect(gallery.getByRole('status')).toHaveText('14 photos');
      await expect(gallery.getByText('Jul 1, 2023')).toHaveCount(0);
      await expect(more).toHaveCount(0);
      expect(monthsRead.slice(4)).toEqual(['2024-03', '2024-03', '2024-01']);
      await yearPicker.selectOption('2023');
      await expect(page).toHaveURL(/\/pixels\/photos\?year=2023$/);
      await expect(gallery.getByRole('status')).toHaveText('2 photos');
      await expect(gallery.getByText('Jul 1, 2023').first()).toBeVisible();
      await activate(gallery.getByRole('button', { name: 'Newer' }), touch);
      await expect(yearPicker).toHaveValue('2024');
      await expect(gallery.getByRole('status')).toHaveText('8 photos loaded');

      await activate(gallery.getByRole('radio', { name: 'Month', exact: true }), touch);
      const monthPicker = gallery.getByRole('combobox', { name: 'Month', exact: true });
      await expect(monthPicker).toHaveValue('2024-03');
      await expect(gallery.getByRole('status')).toHaveText('8 of 12 photos');
      await monthPicker.selectOption('2023-07');
      await expect(page).toHaveURL(/\/pixels\/photos\?month=2023-07$/);
      await expect(gallery.getByText('Jul 1').first()).toBeVisible();
      await page.reload();
      await expect(monthPicker).toHaveValue('2023-07');
      await expect(gallery.getByText('Jul 1').first()).toBeVisible();
      const galleryThumbnail = gallery.locator('img').first();
      await expect.poll(() => galleryThumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      expect(monthsRead.slice(7)).toEqual(['2023-07', '2024-03', '2024-03', '2023-07', '2023-07']);
      expect((await new AxeBuilder({ page }).include('app-photos-page').analyze()).violations).toEqual([]);
      await page.screenshot({ path: info.outputPath(`photo-gallery-${theme}.png`) });
    });
  });
}
