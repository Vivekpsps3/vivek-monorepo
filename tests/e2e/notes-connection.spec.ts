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
            {
              id: 'notes/trip.md',
              identity: '4:8',
              title: 'Trip',
              excerpt: 'See the page',
              dates: [
                { day: '2024-03-10', source: 'daily-filename' },
                { day: '2024-03-11', source: 'frontmatter' },
              ],
            },
            { id: 'Excluded/secret.md', identity: '1:1', title: 'Secret', excerpt: SECRET, dates: [] },
            { id: 'notes/markup.md', identity: '1:2', title: '<script>alert(1)</script>', excerpt: '<img src=x onerror=alert(1)>', dates: [] },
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
  await page.route('**/api/notes/vault/day', async route => {
    const body = route.request().postData() ?? '';
    expect(route.request().url()).not.toContain(PATH);
    expect(body).not.toContain(SECRET);
    const parsed = JSON.parse(body) as { day?: string; created?: boolean };
    expect(parsed.created).toBeUndefined();
    if (parsed.day === '1999-01-01') {
      await route.fulfill({ json: { state: 'missing-note', notes: [], created: false, truncated: false } });
      return;
    }
    await route.fulfill({
      json: {
        state: 'ready',
        created: false,
        truncated: false,
        notes: [{
          id: 'notes/beta.md',
          identity: '4:8',
          title: 'Trip',
          excerpt: 'See the page',
          dates: [
            { day: '2024-03-10', source: 'daily-filename' },
            { day: '2024-03-11', source: 'frontmatter' },
          ],
        }],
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

      const daily = page.getByLabel('Daily folder', { exact: true });
      const date = page.locator('app-notes-section').getByLabel('Date', { exact: true });
      const openDate = page.getByRole('button', { name: 'Open date', exact: true });
      await atLeast44(daily);
      await atLeast44(date);
      await atLeast44(openDate);
      await directory.fill(PATH);
      await daily.fill('Daily Notes');
      await activate(connect, touch);
      await expect(status).toBeFocused();
      await expect(status).toHaveText('The vault directory could not be read. This is not an empty vault.');
      await expect(directory).toHaveValue(PATH);
      await expect(daily).toHaveValue('Daily Notes');
      const retry = page.getByRole('button', { name: 'Retry' });
      await expect(retry).toBeVisible();
      await atLeast44(retry);

      await activate(retry, touch);
      await expect(status).toHaveText('Connected. 1 note. Daily notes are YYYY-MM-DD.md files in the confirmed folder. A filename outside that folder is not a date. Excluded folders stay out.');
      await expect(page.getByText('Trip', { exact: true })).toBeVisible();
      await expect(page.getByText('See the page', { exact: true })).toBeVisible();
      const dates = page.locator('app-notes-section .note-dates');
      await expect(page.getByText('Daily note', { exact: true })).toBeVisible();
      await expect(page.getByText('Date property', { exact: true })).toBeVisible();
      await expect(dates).toContainText('2024-03-10');
      await expect(dates).toContainText('2024-03-11');
      await expect(page.getByText('File', { exact: true })).toBeVisible();
      await expect(page.getByText(SECRET)).toHaveCount(0);
      await expect(page.locator('app-notes-section script, app-notes-section iframe, app-notes-section img')).toHaveCount(0);
      expect((await new AxeBuilder({ page }).include('app-notes-section').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      expect(page.url()).not.toContain(PATH);
      expect(page.url()).not.toContain('2024-03-10');
      await page.screenshot({ path: info.outputPath(`dated-${theme}.png`) });

      await date.fill('1999-01-01');
      await activate(openDate, touch);
      await expect(status).toBeFocused();
      await expect(status).toHaveText('No note uses 1999-01-01. Nothing was created.');
      await expect(date).toHaveValue('1999-01-01');
      await expect(page.getByText('Trip', { exact: true })).toBeVisible();
      await expect(page.getByText('1999-01-01.md')).toHaveCount(0);
      await page.screenshot({ path: info.outputPath(`missing-${theme}.png`) });

      await date.fill('2024-03-10');
      await activate(openDate, touch);
      await expect(status).toHaveText('Notes for 2024-03-10.');
      await expect(page.locator('[data-note-identity="4:8"]')).toBeVisible();
      await expect(page.locator('[data-note-id="notes/beta.md"]')).toBeVisible();
      await expect(page.locator('app-notes-section .note-dates')).toContainText('2024-03-11');
      await expect(page.getByText(SECRET)).toHaveCount(0);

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
      await expect(page.getByText('See the page')).toHaveCount(0);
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
