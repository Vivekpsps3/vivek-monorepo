import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '../../../tests/e2e/fixtures';
import { syntheticVault } from '../../../tests/e2e/synthetic-vault-harness';

const PATH = '/tmp/synthetic-note-vault';
const DATE = '2024-03-10';
const DAY = `/pixels/day?date=${DATE}&from=year&year=2024`;
const EXCERPT = 'See the page';
const DAILY = 'Daily page';
const OPEN = 'obsidian://open?vault=synthetic-note-vault&file=notes%2Ftrip.md';

function dayNotes(day: string) {
  if (day === '1999-01-01') {
    return { state: 'missing-note', notes: [], created: false, truncated: false };
  }
  return {
    state: 'ready',
    created: false,
    truncated: false,
    notes: [
      {
        id: 'Daily Notes/2024-03-10.md',
        identity: '9:2',
        title: 'Tenth',
        excerpt: DAILY,
        dates: [{ day: DATE, source: 'daily-filename' }],
      },
      {
        id: 'notes/trip.md',
        identity: '4:8',
        title: 'Trip',
        excerpt: EXCERPT,
        dates: [{ day: DATE, source: 'frontmatter' }],
      },
    ],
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

async function quietScore(day: Locator): Promise<string> {
  await expect(day.getByRole('heading', { name: /Mar 10, 2024/ })).toBeVisible();
  const sources = day.locator('details.day-sources');
  if ((await sources.getAttribute('open')) === null) await sources.locator('summary').click();
  await expect(sources.locator('.meta')).toContainText('0 activities');
  const quiet = await day.locator('.day-detail').getAttribute('data-score-vector');
  expect(quiet).toContain('"date":"2024-03-10"');
  expect(quiet).toContain('"score":0');
  expect(quiet).not.toContain(EXCERPT);
  expect(quiet).not.toContain('Trip');
  return quiet ?? '';
}

for (const { width, height, theme, touch } of [
  { width: 390, height: 844, theme: 'light', touch: true },
  { width: 390, height: 844, theme: 'dark', touch: true },
  { width: 1280, height: 800, theme: 'light', touch: false },
  { width: 1280, height: 800, theme: 'dark', touch: false },
] as const) {
  test.describe(`pixels notes ${width}x${height} ${theme}`, () => {
    test.describe.configure({ timeout: 180_000 });
    test.use({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: 'reduce',
      colorScheme: theme === 'dark' ? 'dark' : 'light',
      timezoneId: 'Asia/Kolkata',
    });

    test('lists a day, keeps the excerpt after Obsidian, and clears it on lock', async ({ page, request }, info) => {
      let dayCalls = 0;
      let failNext = false;
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      expect((await request.post('/e2e/reset?seed=pixels')).ok()).toBeTruthy();
      await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
      const vault = await syntheticVault(page);
      for (const pattern of ['**/api/pixels**', '**/api/town/keepsakes**']) {
        await page.route(pattern, async route => {
          await route.fulfill({ response: await route.fetch() });
        });
      }
      await page.route('**/api/notes/vault/**', async route => {
        const url = route.request().url();
        const body = route.request().postData() ?? '';
        expect(url).not.toContain(PATH);
        expect(url).not.toContain(EXCERPT);
        expect(body).not.toContain('created');
        expect(body).not.toContain('mtime');
        expect(body).not.toContain(EXCERPT);
        if (url.includes('/probe')) {
          await route.fulfill({ json: { state: 'connected' } });
          return;
        }
        if (url.includes('/read')) {
          await route.fulfill({
            json: {
              state: 'ready',
              excluded: true,
              truncated: false,
              notes: [{
                id: 'notes/trip.md',
                identity: '4:8',
                title: 'Trip',
                excerpt: EXCERPT,
                dates: [{ day: DATE, source: 'frontmatter' }],
              }],
            },
          });
          return;
        }
        dayCalls += 1;
        const parsed = JSON.parse(body) as { day?: string; path?: string; daily?: string };
        expect(parsed.path).toBe(PATH);
        expect(parsed.daily).toBe('Daily Notes');
        if (failNext) {
          failNext = false;
          await route.fulfill({ json: { state: 'unreadable', notes: [], created: false, truncated: false } });
          return;
        }
        await route.fulfill({ json: dayNotes(parsed.day ?? '') });
      });
      await page.goto('/settings/notes');
      await vault.open('/hub');
      await visit(page, DAY);
      const day = page.locator('app-day-detail');
      const notes = day.locator('app-day-notes');
      const surface = notes.locator('[data-source="notes"]');
      await expect(notes.locator('[role="status"]')).toHaveText('Notes are not connected.');
      await expect(notes.getByText('Nothing was created.')).toHaveCount(0);
      await expect(notes.getByText(EXCERPT)).toHaveCount(0);
      await expect(surface).toHaveAttribute('data-source-state', 'absent');
      expect(dayCalls).toBe(0);
      const quiet = await quietScore(day);

      await visit(page, '/settings/notes');
      await page.getByLabel('Vault directory', { exact: true }).fill(PATH);
      await page.getByLabel('Daily folder', { exact: true }).fill('Daily Notes');
      await activate(page.getByRole('button', { name: 'Connect', exact: true }), touch);
      await expect(page.locator('#note-status')).toHaveText(/Connected\. 1 note\./);
      failNext = true;
      await visit(page, DAY);
      await expect(notes.locator('[role="status"]')).toHaveText('The vault directory could not be read. This is not an empty vault.');
      await expect(notes.getByText('Nothing was created.')).toHaveCount(0);
      await expect(notes.getByText(EXCERPT)).toHaveCount(0);
      const retry = notes.getByRole('button', { name: 'Read this day again' });
      expect((await retry.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await activate(retry, touch);
      await expect(notes.locator('[role="status"]')).toHaveText(`Notes for ${DATE}.`);
      await expect(notes.getByText('Daily Notes/2024-03-10.md')).toBeVisible();
      await expect(notes.getByText('notes/trip.md')).toBeVisible();
      await expect(notes.getByText('Daily note', { exact: true })).toBeVisible();
      await expect(notes.getByText('Date property', { exact: true })).toBeVisible();
      await expect(notes.getByText(DAILY)).toHaveCount(0);
      await expect(notes.getByText(EXCERPT)).toHaveCount(0);
      expect(await quietScore(day)).toBe(quiet);

      const trip = notes.getByRole('button', { name: 'Trip', exact: true });
      expect((await trip.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await activate(trip, touch);
      await expect(notes.locator('[data-note-excerpt]')).toHaveText(EXCERPT);
      await expect(notes.getByText(DAILY)).toHaveCount(0);
      await expect(surface).toHaveAttribute('data-selected-file', 'notes/trip.md');
      await expect(surface).toHaveAttribute('data-selected-source', 'frontmatter');
      await expect(notes).not.toContainText('Open concept');
      await expect(notes).not.toContainText('Understood');
      const learning = day.locator('[aria-labelledby="day-learning-heading"]');
      if (await learning.count()) {
        await expect(learning).not.toContainText(EXCERPT);
        await expect(learning).not.toContainText('notes/trip.md');
      }
      const open = notes.getByRole('link', { name: 'Open Trip in Obsidian' });
      await open.scrollIntoViewIfNeeded();
      expect((await open.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(await open.getAttribute('href')).toBe(OPEN);
      expect(await open.getAttribute('target')).toBe('_blank');
      const popupPromise = page.waitForEvent('popup', { timeout: 5_000 }).catch(() => null);
      await activate(open, touch);
      const popup = await popupPromise;
      if (popup) await popup.close();
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === DATE && url.searchParams.get('from') === 'year' && url.searchParams.get('year') === '2024');
      await expect(notes.locator('[data-note-excerpt]')).toHaveText(EXCERPT);
      await expect(surface).toHaveAttribute('data-selected-source', 'frontmatter');
      await expect(surface).toHaveAttribute('data-selected-file', 'notes/trip.md');
      expect(page.url()).not.toContain(PATH);
      expect(page.url()).not.toContain(EXCERPT);
      expect(await quietScore(day)).toBe(quiet);
      const motion = await notes.evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
      expect((await new AxeBuilder({ page }).include('app-day-notes').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();

      await visit(page, `/pixels/day?date=1999-01-01&from=year&year=1999`);
      await expect(notes.locator('[role="status"]')).toHaveText('No note uses 1999-01-01. Nothing was created.');
      await expect(notes.getByText(EXCERPT)).toHaveCount(0);
      await expect(notes.getByRole('link')).toHaveCount(0);
      await expect(page.getByText('1999-01-01.md')).toHaveCount(0);

      await visit(page, '/settings/finance');
      await activate(page.getByRole('button', { name: 'Lock Finance', exact: true }), touch);
      await expect(page.getByRole('button', { name: 'Lock Finance', exact: true })).toHaveCount(0);
      await visit(page, DAY);
      await expect(notes.locator('[role="status"]')).toHaveText('Notes are not connected.');
      await expect(notes.getByText(EXCERPT)).toHaveCount(0);
      await expect(notes.getByText('notes/trip.md')).toHaveCount(0);
      await expect(notes.getByRole('link')).toHaveCount(0);
      await expect(surface).toHaveAttribute('data-source-state', 'absent');
      await expect(page).toHaveURL(url => url.searchParams.get('date') === DATE && url.searchParams.get('from') === 'year');
      await page.screenshot({ path: info.outputPath(`pixels-notes-${theme}.png`) });
    });
  });
}
