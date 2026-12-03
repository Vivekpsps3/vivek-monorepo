import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from './fixtures';
import { syntheticVault } from '../../apps/finance/frontend/e2e/synthetic-vault';

const KEY = 'synthetic-photo-key-photo03';
const ORIGIN = 'https://photos.synthetic.test';
const DATE = '2024-03-10';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function dayBody(assets: { id: string; clock: string }[], cursor: string | null) {
  return {
    state: 'ready',
    date: DATE,
    origin: ORIGIN,
    version: '3.3.5',
    assets: assets.map(asset => ({
      id: asset.id,
      file_created_at: '2024-03-10T08:30:00.000Z',
      local_offset_hours: -8,
      capture_clock: asset.clock,
    })),
    next_cursor: cursor,
    total: 3,
    empty: false,
    missing_capture_date: 1,
    excluded: { locked: 1, trash: 1, hidden: 0, archive: 0, partner: 0 },
  };
}

async function activate(target: Locator, touch: boolean): Promise<void> {
  if (touch) await target.tap();
  else {
    await target.focus();
    await target.press('Enter');
  }
}

async function atLeast44(target: Locator): Promise<void> {
  const box = await target.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
}

async function openPhotos(page: Page): Promise<void> {
  await page.evaluate(() => {
    history.pushState(null, '', '/settings/photos');
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  });
  await page.waitForURL(/\/settings\/photos$/);
}

for (const { width, height, theme, touch } of [
  { width: 390, height: 844, theme: 'light', touch: true },
  { width: 390, height: 844, theme: 'dark', touch: true },
  { width: 1280, height: 800, theme: 'light', touch: false },
  { width: 1280, height: 800, theme: 'dark', touch: false },
] as const) {
  test.describe(`${width}x${height} ${theme}`, () => {
    test.use({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: 'reduce',
      colorScheme: theme === 'dark' ? 'dark' : 'light',
      timezoneId: 'Asia/Kolkata',
    });

    test('reads one day without calling Immich', async ({ page }, info) => {
      test.setTimeout(120_000);
      const thumbs: string[] = [];
      let dayCalls = 0;
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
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
          const body = JSON.parse(route.request().postData() ?? '{}') as { cursor?: string };
          const pageBody = body.cursor
            ? dayBody([{ id: 'asset-c', clock: '02:30' }], null)
            : dayBody([{ id: 'asset-a', clock: '00:30' }, { id: 'asset-b', clock: '01:30' }], 'page-2');
          await route.fulfill({ json: pageBody });
          return;
        }
        const body = JSON.parse(route.request().postData() ?? '{}') as { asset_id?: string };
        thumbs.push(body.asset_id ?? '');
        if (body.asset_id === 'asset-b') {
          await route.fulfill({
            status: 502,
            contentType: 'application/json',
            body: JSON.stringify({ state: 'thumb_failed', detail: 'Thumbnail failed.' }),
          });
          return;
        }
        await route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      });
      const vault = await syntheticVault(page);
      await page.goto('/settings/photos');
      await vault.open('/hub');
      await openPhotos(page);
      const dayStatus = page.locator('#photo-day-status');
      await expect(dayStatus).toHaveText('Photos are not connected.', { timeout: 20_000 });
      await expect(page.getByText('No photos on this day.')).toHaveCount(0);
      const day = page.getByLabel('Photo day');
      const show = page.getByRole('button', { name: 'Show this day' });
      await day.fill(DATE);
      await activate(show, touch);
      await expect(dayStatus).toHaveText('Photos are not connected.');
      await expect(day).toHaveValue(DATE);
      expect(dayCalls).toBe(0);
      await expect(page.getByText('No photos on this day.')).toHaveCount(0);

      await page.getByLabel('Photo server', { exact: true }).fill(ORIGIN);
      await page.getByLabel('API key', { exact: true }).fill(KEY);
      await activate(page.getByRole('button', { name: 'Test connection' }), touch);
      await expect(page.locator('#photo-status')).toHaveText(`Connected to ${ORIGIN}. Immich 3.3.5.`);
      await expect(dayStatus).toHaveText('Choose a day to read its photos.');
      await expect(day).toHaveValue(DATE);
      await activate(show, touch);
      await expect(dayStatus).toHaveText(`Photos on ${DATE}.`);
      await expect(dayStatus).toBeFocused();
      await expect(page.getByText('Locked assets stay excluded.')).toBeVisible();
      await expect(page.getByText('Trash assets stay excluded.')).toBeVisible();
      await expect(page.getByText('1 asset has no capture time zone and is not on a day.')).toBeVisible();
      await expect(page.getByText('No photos on this day.')).toHaveCount(0);
      await expect(page.getByText('00:30')).toBeVisible();
      await expect(page.getByText('14:00')).toHaveCount(0);
      await page.locator('[data-asset-id="asset-a"]').scrollIntoViewIfNeeded();
      await page.locator('[data-asset-id="asset-b"]').scrollIntoViewIfNeeded();
      await expect(page.getByText('Thumbnail failed.')).toBeVisible();
      await expect(page.getByRole('img', { name: 'Photo at 00:30' })).toBeVisible();
      expect(thumbs).not.toContain('asset-c');
      const more = page.getByRole('button', { name: 'Show more photos' });
      await atLeast44(show);
      await atLeast44(more);
      await atLeast44(day);
      await activate(more, touch);
      const third = page.locator('[data-asset-id="asset-c"]');
      await expect(third).toBeVisible();
      if (!touch) await expect(third).toBeFocused();
      await third.scrollIntoViewIfNeeded();
      await expect.poll(() => thumbs.includes('asset-c')).toBeTruthy();
      const ids = await page.locator('[data-asset-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-asset-id')));
      expect(ids).toEqual(['asset-a', 'asset-b', 'asset-c']);
      expect(new Set(ids).size).toBe(ids.length);
      expect((await new AxeBuilder({ page }).include('app-photos-section').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      const motion = await page.locator('app-photo-day').evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
      await page.screenshot({ path: info.outputPath(`day-${theme}.png`) });
      expect(page.url()).not.toContain(KEY);
      expect(page.url()).not.toContain('2283');
      await expect(page.getByText(KEY)).toHaveCount(0);
    });
  });
}
