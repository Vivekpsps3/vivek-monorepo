import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from './fixtures';
import { syntheticVault } from '../../apps/finance/frontend/e2e/synthetic-vault';

const KEY = 'synthetic-photo-key-photo02';
const ORIGIN = 'https://photos.synthetic.test';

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

async function watchProbe(page: Page): Promise<{ release(): void }> {
  let step = 0;
  let released = false;
  let releaseHold = (): void => { released = true; };
  await page.route('**/api/photos/immich/probe', async route => {
    const url = route.request().url();
    const body = route.request().postData() ?? '';
    expect(url).not.toContain(KEY);
    expect(url).not.toContain('2283');
    expect(body).not.toContain('2283');
    step += 1;
    if (step === 1) {
      await route.fulfill({ status: 422, json: { detail: KEY } });
      return;
    }
    if (step === 2) {
      await route.fulfill({
        json: { state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'abc' },
      });
      return;
    }
    if (!released) {
      await new Promise<void>(resolve => {
        releaseHold = () => { released = true; resolve(); };
        if (released) resolve();
      });
    }
    await route.fulfill({
      json: {
        state: 'connected',
        origin: ORIGIN,
        version: '3.3.5',
        immich_user_id: 'abc',
        photos: [{ id: 'secret-photo' }],
      },
    });
  });
  return { release: () => releaseHold() };
}

/** Stay inside the unlocked document. A full reload drops the in-memory vault key. */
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
    test.use({ viewport: { width, height }, hasTouch: touch });

    test('connects, retries, and disconnects without calling Immich', async ({ page }, info) => {
      test.setTimeout(120_000);
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      const vault = await syntheticVault(page);
      const probe = await watchProbe(page);
      await page.goto('/settings/photos');
      const unlock = page.getByRole('link', { name: 'Unlock Finance' });
      const photoStatus = page.locator('#photo-status');
      await expect(photoStatus).toHaveText('Finance is locked.', { timeout: 20_000 });
      await expect(page.getByLabel('API key', { exact: true })).toHaveCount(0);
      await expect(unlock).toBeVisible();
      await atLeast44(unlock);
      await page.screenshot({ path: info.outputPath(`locked-${theme}.png`) });

      await vault.open('/hub');
      await openPhotos(page);
      const heading = page.getByRole('heading', { level: 1, name: 'Photos' });
      const origin = page.getByLabel('Photo server', { exact: true });
      const key = page.getByLabel('API key', { exact: true });
      const testConnection = page.getByRole('button', { name: 'Test connection' });
      const disconnect = page.getByRole('button', { name: 'Disconnect', exact: true });
      await expect(heading).toBeVisible();
      await expect(photoStatus).toHaveText('Not connected.', { timeout: 20_000 });
      await expect(testConnection).toBeEnabled();
      await expect(disconnect).toBeEnabled();
      await atLeast44(testConnection);
      await atLeast44(disconnect);
      await atLeast44(origin);
      await atLeast44(key);
      expect((await new AxeBuilder({ page }).include('app-photos-section').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      await page.screenshot({ path: info.outputPath(`ready-${theme}.png`) });

      await origin.fill(ORIGIN);
      await key.fill(KEY);
      await activate(testConnection, touch);
      const status = page.locator('#photo-status');
      await expect(status).toBeFocused();
      await expect(status).toHaveText('Could not test the photo server. The saved draft is still here.');
      await expect(origin).toHaveValue(ORIGIN);
      await expect(key).toHaveValue(KEY);
      await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
      await atLeast44(page.getByRole('button', { name: 'Retry' }));

      await activate(page.getByRole('button', { name: 'Retry' }), touch);
      await expect(status).toHaveText(`Connected to ${ORIGIN}. Immich 3.3.5.`);
      await expect(key).toHaveValue('');
      await expect(page.getByText('secret-photo')).toHaveCount(0);

      await activate(disconnect, touch);
      const dialog = page.getByRole('dialog', { name: 'Disconnect photos?' });
      await expect(dialog).toBeVisible();
      await activate(dialog.getByRole('button', { name: 'Disconnect', exact: true }), touch);
      await expect(status).toHaveText('Not connected.');
      await expect(origin).toBeFocused();
      await expect(key).toHaveValue('');

      await origin.fill(ORIGIN);
      await key.fill(KEY);
      await activate(testConnection, touch);
      await expect(testConnection).toBeDisabled();
      await expect(disconnect).toBeEnabled();
      await activate(disconnect, touch);
      await activate(page.getByRole('dialog', { name: 'Disconnect photos?' }).getByRole('button', { name: 'Disconnect', exact: true }), touch);
      probe.release();
      await expect(status).toHaveText('Not connected.');
      await expect(page.getByText('secret-photo')).toHaveCount(0);
      await expect(page.getByText(KEY)).toHaveCount(0);
      expect(page.url()).not.toContain(KEY);
      expect(page.url()).not.toContain('2283');
      const stored = await page.evaluate(secret => JSON.stringify([
        Object.entries(localStorage),
        Object.entries(sessionStorage),
      ]).includes(secret), KEY);
      expect(stored).toBeFalsy();
      const motion = await page.locator('app-photos-section').evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
    });
  });
}
