import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from './fixtures';
import { syntheticVault } from '../../apps/finance/frontend/e2e/synthetic-vault';

const PATH = '/tmp/synthetic-note-vault';
const SECRET = 'must not be excerpted';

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

async function watchNotes(page: Page): Promise<{ release(): void; holding: Promise<void> }> {
  let probes = 0;
  let reads = 0;
  let released = false;
  let releaseHold = (): void => { released = true; };
  let markHolding: () => void = () => undefined;
  const holding = new Promise<void>(resolve => { markHolding = resolve; });
  await page.route('**/api/notes/vault/probe', async route => {
    const url = route.request().url();
    const body = route.request().postData() ?? '';
    expect(url).not.toContain(PATH);
    expect(body).not.toContain(SECRET);
    probes += 1;
    if (probes === 1) {
      await route.fulfill({ json: { state: 'unreadable' } });
      return;
    }
    await route.fulfill({ json: { state: 'connected' } });
  });
  await page.route('**/api/notes/vault/read', async route => {
    expect(route.request().url()).not.toContain(PATH);
    expect(route.request().postData() ?? '').not.toContain(SECRET);
    reads += 1;
    if (reads === 1) {
      await route.fulfill({
        json: {
          state: 'ready',
          excluded: true,
          truncated: false,
          notes: [
            { id: 'notes/trip.md', title: 'Trip', excerpt: 'Synthetic note', date: '2026-12-03' },
            { id: 'Excluded/secret.md', title: 'Secret', excerpt: SECRET },
            { id: 'notes/markup.md', title: '<script>alert(1)</script>', excerpt: '<img src=x onerror=alert(1)>' },
          ],
        },
      });
      return;
    }
    markHolding();
    if (!released) {
      await new Promise<void>(resolve => {
        releaseHold = () => { released = true; resolve(); };
        if (released) resolve();
      });
    }
    await route.fulfill({
      json: {
        state: 'ready',
        excluded: false,
        truncated: false,
        notes: [{ id: 'notes/late.md', title: 'Late', excerpt: SECRET }],
      },
    });
  });
  return { release: () => releaseHold(), holding };
}

async function openNotes(page: Page): Promise<void> {
  await page.evaluate(() => {
    history.pushState(null, '', '/settings/notes');
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  });
  await page.waitForURL(/\/settings\/notes$/);
}

for (const { width, height, theme, touch } of [
  { width: 390, height: 844, theme: 'light', touch: true },
  { width: 390, height: 844, theme: 'dark', touch: true },
  { width: 1280, height: 800, theme: 'light', touch: false },
  { width: 1280, height: 800, theme: 'dark', touch: false },
] as const) {
  test.describe(`notes ${width}x${height} ${theme}`, () => {
    test.use({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: 'reduce',
      colorScheme: theme === 'dark' ? 'dark' : 'light',
    });

    test('connects, shows status, disconnects, and keeps a locked vault empty', async ({ page }, info) => {
      test.setTimeout(120_000);
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      const vault = await syntheticVault(page);
      const notes = await watchNotes(page);
      await page.goto('/settings/notes');
      const unlock = page.getByRole('link', { name: 'Unlock Finance' });
      const status = page.locator('#note-status');
      await expect(status).toHaveText('Finance is locked.', { timeout: 20_000 });
      await expect(page.getByLabel('Vault directory')).toHaveCount(0);
      await expect(page.getByText(SECRET)).toHaveCount(0);
      await expect(unlock).toBeVisible();
      await atLeast44(unlock);
      await page.screenshot({ path: info.outputPath(`locked-${theme}.png`) });

      await vault.open('/hub');
      await openNotes(page);
      const heading = page.getByRole('heading', { level: 1, name: 'Notes' });
      const directory = page.getByLabel('Vault directory', { exact: true });
      const connect = page.getByRole('button', { name: 'Connect', exact: true });
      const disconnect = page.getByRole('button', { name: 'Disconnect', exact: true });
      await expect(heading).toBeVisible();
      await expect(status).toHaveText('Not connected.', { timeout: 20_000 });
      await atLeast44(connect);
      await atLeast44(disconnect);
      await atLeast44(directory);
      expect((await new AxeBuilder({ page }).include('app-notes-section').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      await page.screenshot({ path: info.outputPath(`ready-${theme}.png`) });

      await directory.fill(PATH);
      await activate(connect, touch);
      await expect(status).toBeFocused();
      await expect(status).toHaveText('The vault directory could not be read. This is not an empty vault.');
      await expect(directory).toHaveValue(PATH);
      const retry = page.getByRole('button', { name: 'Retry' });
      await expect(retry).toBeVisible();
      await atLeast44(retry);

      await activate(retry, touch);
      await expect(status).toHaveText('Connected. 1 note. A filename is not a confirmed date. Excluded folders stay out.');
      await expect(page.getByText('Trip', { exact: true })).toBeVisible();
      await expect(page.getByText('Synthetic note', { exact: true })).toBeVisible();
      await expect(page.getByText('File', { exact: true })).toBeVisible();
      await expect(page.getByText(SECRET)).toHaveCount(0);
      await expect(page.locator('app-notes-section script, app-notes-section iframe, app-notes-section img')).toHaveCount(0);
      expect(page.url()).not.toContain(PATH);
      expect(page.url()).not.toContain('2026-12-03');

      await directory.fill(PATH);
      const held = activate(connect, touch);
      await notes.holding;
      await expect(connect).toBeDisabled();
      await expect(disconnect).toBeEnabled();
      await activate(disconnect, touch);
      const dialog = page.getByRole('dialog', { name: 'Disconnect notes?' });
      await expect(dialog).toBeVisible();
      await activate(dialog.getByRole('button', { name: 'Disconnect', exact: true }), touch);
      notes.release();
      await held;
      await expect(status).toHaveText('Not connected.');
      await expect(directory).toBeFocused();
      await expect(page.getByText(SECRET)).toHaveCount(0);
      await expect(page.getByText('Synthetic note')).toHaveCount(0);
      const stored = await page.evaluate(secret => JSON.stringify([
        Object.entries(localStorage),
        Object.entries(sessionStorage),
      ]).includes(secret), PATH);
      expect(stored).toBeFalsy();
      const motion = await page.locator('app-notes-section').evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
    });
  });
}
