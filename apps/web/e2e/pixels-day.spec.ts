import AxeBuilder from '@axe-core/playwright';
import { SYNTHETIC_VAULT_PASSPHRASE, syntheticVault } from '../../../tests/e2e/synthetic-vault-harness';
import { expect, test, type APIRequestContext, type Locator, type Page } from '../../../tests/e2e/fixtures';

const LEAP = '/pixels/day?date=2024-02-29&from=year&year=2024';
const LIFE = '/pixels/life?span=2024-02-29';

function dayNext(url: URL): boolean {
  if (url.pathname !== '/finance/vault/unlock') return false;
  const next = url.searchParams.get('next') ?? '';
  const target = new URL(next, url.origin);
  return target.pathname === '/pixels/day'
    && target.searchParams.get('date') === '2024-02-29'
    && target.searchParams.get('from') === 'year'
    && target.searchParams.get('year') === '2024';
}

for (const [width, height, theme] of [[1280, 800, 'light'], [390, 844, 'dark']] as const) {
  test.describe(`named leap day at ${width} ${theme}`, () => {
    test.describe.configure({ timeout: 180_000 });
    test.use({
      viewport: { width, height },
      hasTouch: width === 390,
      timezoneId: 'America/Los_Angeles',
    });

    test.beforeEach(async ({ page, request }) => {
      expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
      await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme === 'dark' ? 'dark' : 'light' });
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
    });

    test('restores the year origin after unlock, back, and reload', async ({ page }) => {
      await page.goto('/pixels?year=2024');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const cell = page.locator('[data-date="2024-02-29"]');
      await cell.scrollIntoViewIfNeeded();
      if (width === 390) await cell.tap();
      else {
        await cell.focus();
        await page.keyboard.press('Enter');
      }
      const open = page.getByRole('link', { name: 'Open this day' });
      await expect(open).toBeVisible();
      expect((await open.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      if (width === 390) await open.tap();
      else {
        await open.focus();
        await page.keyboard.press('Enter');
      }
      await expect(page).toHaveURL(/\/pixels\/day\?/);
      const here = new URL(page.url());
      expect(here.searchParams.get('date')).toBe('2024-02-29');
      expect(here.searchParams.get('from')).toBe('year');
      expect(here.searchParams.get('year')).toBe('2024');
      const day = page.locator('app-day-detail');
      await expect(day).toContainText('Thu, Feb 29, 2024');
      await expect(day).toContainText('Read synthetic');
      await expect(day).toContainText('Leap harbor, day 2 of 3');
      await expect(day.getByRole('link', { name: 'Open Town check-in · Read synthetic' })).toHaveAttribute('href', /\/town\?visit=2024-02-29&from=year&year=2024#checkin-\d+$/);
      await expect(day.getByRole('link', { name: 'Open Trip span · Leap harbor' })).toHaveAttribute('href', /\/travel\/trips\/\d+\?day=2024-02-29$/);
      await expect(day.getByRole('heading', { name: /Read synthetic/ })).toHaveCount(1);
      await expect(day.getByRole('heading', { name: /Leap harbor/ })).toHaveCount(1);
      await expect(day.locator('[data-source="photos"]')).toHaveAttribute('data-source-state', 'absent');
      await expect(day.locator('[data-source="notes"]')).toHaveAttribute('data-source-state', 'absent');
      await expect(day.locator('[data-source="photos"] a, [data-source="notes"] a')).toHaveCount(0);
      const text = await day.innerText();
      expect(text).not.toContain('synthetic private note');
      expect(text).not.toContain('foreign private note');
      expect(text).not.toContain('Foreign concept');
      expect(text).not.toContain('Other habit');
      expect(text).not.toContain('Other trip');
      expect(text).not.toContain('1990-05-04');
      const vector = await day.locator('.day-detail').getAttribute('data-score-vector');
      expect(vector).toContain('"date":"2024-02-29"');
      expect(vector).not.toContain('Read synthetic');
      const motion = await day.locator('.day-detail').evaluate(node => getComputedStyle(node).transitionDuration);
      expect(motion).toBe('0s');
      const scan = await new AxeBuilder({ page }).include('.pixels').analyze();
      expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);

      const finance = day.locator('[data-source="finance"]');
      await expect(finance).toHaveAttribute('data-source-state', 'locked');
      await expect(finance).toContainText('Finance is locked. Unlock to include budget kept.');
      await expect(finance).not.toContainText('no data');
      await syntheticVault(page);
      await page.route(/\/api\/pixels/, route => route.continue());
      await page.route('**/travel/api/home', route => route.continue());
      const unlock = finance.getByRole('link', { name: /Finance is locked/ });
      expect((await unlock.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await unlock.click();
      await expect(page).toHaveURL(url => dayNext(url));
      await page.goBack();
      await page.reload();
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
        && url.searchParams.get('date') === '2024-02-29'
        && url.searchParams.get('from') === 'year'
        && url.searchParams.get('year') === '2024');
      await expect(day).toContainText('Thu, Feb 29, 2024');
      await expect(day).toContainText('Leap harbor, day 2 of 3');
      expect(await day.locator('.day-detail').getAttribute('data-origin')).toBe('year');
      expect(await day.locator('.day-detail').getAttribute('data-origin-year')).toBe('2024');
      await expect(day.locator('.day-detail')).toHaveAttribute('data-score-vector', vector ?? '');
      await unlock.click();
      await expect(page).toHaveURL(url => dayNext(url));
      // Fail the first record read after unlock. A later read uses the loaded cache and would look empty.
      await page.route('**/api/vault/records**', route => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
        }
        return route.fallback();
      });
      await page.getByRole('textbox', { name: 'Vault passphrase', exact: true }).fill(SYNTHETIC_VAULT_PASSPHRASE);
      await page.getByRole('button', { name: 'Unlock', exact: true }).click();
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2024-02-29');
      await expect(day.locator('[data-source="finance"]')).toHaveAttribute('data-source-state', 'unavailable');
      await expect(day.locator('[data-source="finance"]')).toContainText('Finance is unavailable.');
      await expect(day.locator('[data-source="finance"]')).not.toContainText('no data');

      const back = day.getByRole('link', { name: 'Back to 2024' });
      expect((await back.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      if (width === 390) await back.tap();
      else await back.click();
      await expect(page).toHaveURL(/\/pixels\?year=2024&day=2024-02-29/);
      await expect(page.locator('[data-source="finance"]')).toHaveAttribute('data-source-state', 'unavailable');
      await expect(page.locator('[data-source="finance"]')).toContainText('Finance is unavailable.');
      await expect(page.locator('[data-source="finance"]')).not.toContainText('no data');
      await expect(page.locator('app-day-detail')).toContainText('Read synthetic');
      await expect(page.locator('app-day-detail')).toContainText('Leap harbor, day 2 of 3');
    });

    test('returns to the originating life span', async ({ page }) => {
      await page.goto(LIFE);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const open = page.getByRole('link', { name: 'Open Thu, Feb 29, 2024' });
      await expect(open).toBeVisible();
      expect((await open.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      if (width === 390) await open.tap();
      else {
        await open.focus();
        await page.keyboard.press('Enter');
      }
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
        && url.searchParams.get('date') === '2024-02-29'
        && url.searchParams.get('from') === 'life'
        && url.searchParams.get('span') === '2024-02-29');
      const day = page.locator('app-day-detail');
      await expect(day).toContainText('Leap harbor, day 2 of 3');
      await expect(day).toContainText('Read synthetic');
      expect(await day.locator('.day-detail').getAttribute('data-origin')).toBe('life');
      expect(await day.locator('.day-detail').getAttribute('data-origin-span')).toBe('2024-02-29');
      await expect(page.getByText('synthetic private note')).toHaveCount(0);
      const back = day.getByRole('link', { name: /Back to week of/ });
      expect((await back.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      if (width === 390) await back.tap();
      else await back.click();
      await expect(page).toHaveURL(/\/pixels\/life\?span=2024-02-29/);
      await expect(open).toBeFocused();
      await page.goForward();
      await page.reload();
      await expect(page).toHaveURL(url => url.searchParams.get('date') === '2024-02-29'
        && url.searchParams.get('span') === '2024-02-29');
      await expect(page.locator('app-day-detail')).toContainText('Thu, Feb 29, 2024');
      await expect(page.locator('.day-detail')).toHaveAttribute('data-origin', 'life');
      await expect(page.locator('.day-detail')).toHaveAttribute('data-origin-span', '2024-02-29');
    });
  });
}

test.describe('direct day route', () => {
  test.use({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });

  test('direct leap day route is the same named record', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
  await page.goto(LEAP);
  await expect(page.locator('app-day-detail')).toContainText('Leap harbor, day 2 of 3');
  await expect(page.locator('[data-source="finance"]')).toHaveAttribute('data-source-state', 'locked');
  await expect(page.locator('[data-source="finance"]')).not.toContainText('no data');
  });
});

const AUGUST = '/pixels/day?date=2026-08-15&year=2026';

async function datedMedia(request: APIRequestContext): Promise<{ show: number; episode: number; book: number }> {
  expect((await request.post('/e2e/town/clock', { data: { iso: '2026-08-15T19:00:00Z' } })).ok()).toBeTruthy();
  const saveShow = await request.post('/media/api/library', {
    data: { kind: 'tv', title: 'Harbor Stories', status: 'in_progress' },
  });
  expect(saveShow.ok(), await saveShow.text()).toBeTruthy();
  const show = (await saveShow.json()).id as number;
  const added = await request.post(`/media/api/entries/${show}/episodes`, {
    data: { season_number: 1, episode_number: 2, title: 'The Crossing', air_date: '2026-08-10' },
  });
  expect(added.ok(), await added.text()).toBeTruthy();
  const detail = await request.get(`/media/api/entries/${show}`);
  expect(detail.ok()).toBeTruthy();
  const episode = (await detail.json()).show.episodes[0].id as number;
  expect((await request.post(`/media/api/entries/${show}/episodes/${episode}/watched`, {
    data: { watched: true, watched_on: '2026-08-15' },
  })).ok()).toBeTruthy();
  const saveBook = await request.post('/media/api/library', {
    data: { kind: 'book', title: 'Harbor Almanac', status: 'completed' },
  });
  expect(saveBook.ok(), await saveBook.text()).toBeTruthy();
  const book = (await saveBook.json()).id as number;
  expect((await request.post('/e2e/town/clock', { data: { iso: '2026-10-29T19:00:00Z' } })).ok()).toBeTruthy();
  return { show, episode, book };
}

async function activate(page: Page, link: Locator, touch: boolean): Promise<void> {
  if (touch) await link.tap();
  else {
    await link.focus();
    await page.keyboard.press('Enter');
  }
}

for (const [width, height, theme] of [[320, 844, 'light'], [390, 844, 'dark'], [390, 844, 'light'], [1280, 800, 'dark'], [1280, 800, 'light']] as const) {
  test.describe(`source trail at ${width} ${theme}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 768 });

    test('shows one fact per occurrence and opens the exact sources', async ({ page, request }, testInfo) => {
      expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
      const { show, episode, book } = await datedMedia(request);
      await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.goto(AUGUST);
      const detail = page.locator('app-day-detail');
      const habit = detail.getByRole('link', { name: 'Open Town check-in · Read synthetic' });
      await expect(habit).toBeInViewport({ ratio: 1 });
      expect((await habit.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      const spans = detail.locator('[data-trail="travel"]');
      await expect(spans.getByRole('heading', { name: /Portland/ })).toHaveCount(1);
      await expect(spans).toContainText('Span 2026-08-14 to 2026-08-17');
      await expect(spans).toContainText('No Town credit');
      await expect(detail.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(1);
      await expect(detail.getByRole('heading', { name: /Harbor Stories · S01E02/ })).toHaveCount(1);
      await expect(detail.getByRole('heading', { name: 'Harbor Almanac' })).toHaveCount(1);
      await expect(detail.locator('[data-trail="media"]')).toContainText('Watched 2026-08-15');
      await expect(detail.locator('[data-trail="media"]')).toContainText('Completed 2026-08-15 · Keepsake');
      const reading = await detail.innerText();
      expect(reading).not.toMatch(/episode_progress:|habit_checkin:|world_concept:|Not souvenirs/);
      expect(reading.match(/Portland/g)).toHaveLength(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await testInfo.attach(`day-${width}-${theme}`, { body: await page.screenshot(), contentType: 'image/png' });
      const scan = await new AxeBuilder({ page }).include('.pixels').analyze();
      expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
      if (!((width === 390 && theme === 'dark') || (width === 1280 && theme === 'light'))) return;

      const vector = await detail.locator('.day-detail').getAttribute('data-score-vector');
      const touch = width < 768;
      await activate(page, habit, touch);
      await expect(page.locator('app-date-visit [aria-current="true"]')).toBeFocused();
      await expect(page.locator('app-date-visit [aria-current="true"]')).toContainText('Read synthetic · 2026-08-15');
      await activate(page, page.getByRole('link', { name: 'Back to Pixels Day' }), touch);
      await expect(page).toHaveURL(/date=2026-08-15/);

      await activate(page, detail.getByRole('link', { name: /Open Watched episode/ }), touch);
      await expect(page).toHaveURL(new RegExp(`/media/item/${show}#episode-${episode}$`));
      const episodeRow = page.locator(`#episode-${episode}`);
      await expect(episodeRow.getByRole('button', { name: 'Unwatch' })).toBeFocused();
      await expect(episodeRow).toContainText('The Crossing');
      await activate(page, page.getByRole('link', { name: /Pixels Day/ }), touch);

      await activate(page, detail.getByRole('link', { name: 'Open completion · Harbor Almanac' }), touch);
      await expect(page).toHaveURL(new RegExp(`/media/item/${book}$`));
      await expect(page.getByRole('heading', { name: 'Harbor Almanac' })).toBeVisible();
      await activate(page, page.getByRole('link', { name: /Pixels Day/ }), touch);

      await activate(page, detail.getByRole('link', { name: 'Open Trip span · Portland' }), touch);
      await expect(page).toHaveURL(/\/travel\/trips\/\d+\?day=2026-08-15$/);
      await expect(page.getByRole('heading', { name: 'Portland', exact: true })).toBeAttached();
      await activate(page, page.getByRole('link', { name: /Pixels Day/ }), touch);

      await activate(page, detail.getByRole('link', { name: 'Open concept · Synthetic concept' }), touch);
      await expect(page).toHaveURL(/\/town\/library\/study\/\d+$/);
      await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toBeVisible();
      await page.getByRole('button', { name: 'Archive', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
      await activate(page, page.getByRole('link', { name: 'Back to Pixels Day' }), touch);
      await expect(detail.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
      await expect(detail.locator('.day-detail')).toHaveAttribute('data-score-vector', vector ?? '');
      await expect(detail.getByRole('link', { name: 'Back to 2026' })).toHaveAttribute('href', '/pixels?year=2026&day=2026-08-15');
    });
  });
}

test('keeps independent uncertainty, truncation and empty states on the same score path', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(AUGUST);
  const day = page.locator('app-day-detail');
  await expect(day.getByRole('heading', { name: /Read synthetic/ })).toBeVisible();
  const vector = await day.locator('.day-detail').getAttribute('data-score-vector');
  let held = false;
  let release = (): void => undefined;
  await page.route('**/api/pixels/day?**', async route => {
    const response = await route.fetch();
    const facts = await response.json();
    await new Promise<void>(resolve => { release = resolve; held = true; });
    facts.coverage.town = { status: 'ok', included: 1, total: 2, truncated: true };
    facts.coverage.travel = { status: 'unavailable', included: 0, total: 1, truncated: false };
    facts.facts = facts.facts.filter((fact: { kind: string }) => fact.kind !== 'trip_span');
    await route.fulfill({ response, json: facts }).catch(() => undefined);
  });
  await page.route('**/api/town/keepsakes?**', route => route.fulfill({ status: 503, json: {} }));
  try {
    await page.reload();
    const sources = day.getByText('Sources and score', { exact: true });
    await sources.click();
    await expect(day.locator('[data-source="town"]')).toHaveAttribute('data-source-state', 'loading');
    await expect(day.locator('[data-source="finance"]')).toHaveAttribute('data-source-state', 'locked');
    await expect(day.getByText('Keepsakes are unavailable.', { exact: true })).toBeVisible();
    await expect(day.getByRole('button', { name: 'Retry keepsakes' })).toBeVisible();
    await expect(day.getByText('No saved records for this day.')).toHaveCount(0);
    await expect.poll(() => held).toBe(true);
    release();
    await expect(day.getByText('Town: 1 of 2, truncated.', { exact: true })).toBeVisible();
    await expect(day.locator('[data-source="travel"]')).toHaveAttribute('data-source-state', 'unavailable');
    await expect(day.locator('[data-source="media"]')).toHaveAttribute('data-source-state', 'empty');
    await expect(day.locator('[data-source="media"]')).toHaveText('No watched episodes on this day.');
    await expect(day.locator('[data-source="photos"]')).toHaveAttribute('data-source-state', 'absent');
    await expect(day.locator('[data-source="notes"]')).toHaveAttribute('data-source-state', 'absent');
    await expect(day.locator('.day-detail')).toHaveAttribute('data-score-vector', vector ?? '');
    await expect(day.getByRole('heading', { name: /Portland/ })).toHaveCount(0);
  } finally {
    release();
    await page.unroute('**/api/pixels/day?**');
    await page.unroute('**/api/town/keepsakes?**');
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.getByRole('button', { name: 'Retry keepsakes' }).click();
  await expect(day.getByText('Keepsakes are unavailable.', { exact: true })).toHaveCount(0);

  await page.goto('/pixels/day?date=2026-08-01&from=life&year=2026&span=2026-07-31');
  await expect(day.getByText('No saved records for this day.')).toBeVisible();
  await expect(day.getByRole('link', { name: /Back to week of/ })).toHaveAttribute('href', /span=2026-07-31/);
});

test('shows a credited trip once on the credit day while its span remains distinct', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  const response = await request.post('/travel/api/trips', {
    data: { title: 'Lantern ferry', start_date: '2026-12-30', end_date: '2026-12-31', status: 'booked', counts_as_pto: false },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { id } = await response.json();
  expect((await request.post('/e2e/town/clock', { data: { iso: '2027-01-01T19:00:00Z' } })).ok()).toBeTruthy();
  await page.clock.setFixedTime(new Date('2027-01-01T19:00:00Z'));
  await page.goto('/pixels/day?date=2027-01-01&year=2027');
  const day = page.locator('app-day-detail');
  await expect(day.getByRole('heading', { name: 'Lantern ferry' })).toHaveCount(1);
  await expect(day.locator('[data-trail="travel"]')).toContainText('Span 2026-12-30 to 2026-12-31 · Town credit 2027-01-01 · Souvenir');
  await expect(day.locator('[data-trail="travel"] [data-fact-date]')).toHaveAttribute('data-fact-date', '2027-01-01');
  await expect(day.getByRole('link', { name: 'Open trip souvenir · Lantern ferry' })).toHaveAttribute('href', `/travel/trips/${id}?day=2026-12-31`);
  const vector = JSON.parse(await day.locator('.day-detail').getAttribute('data-score-vector') ?? '{}');
  expect(vector.trip).toBe(0);
});

test('invalid day waits for a keyboard correction and preserves the Life coordinates', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  const reads: string[] = [];
  page.on('request', req => {
    const url = new URL(req.url());
    if (/^\/api\/(pixels|photos|notes|town\/keepsakes)/.test(url.pathname)) reads.push(url.pathname);
  });
  const bad = '/pixels/day?from=life&year=2024&span=2024-02-25&date=2023-02-29';
  await page.goto(bad);
  const field = page.getByLabel('Find a date');
  await expect(field).toHaveAccessibleDescription('2023-02-29 is not a date.');
  await expect(field).toHaveValue('');
  await page.getByRole('button', { name: 'Show day' }).press('Enter');
  await expect(field).toBeFocused();
  expect(reads).toEqual([]);
  await field.fill('2024-02-29');
  await field.press('Enter');
  await expect(page.locator('app-day-detail')).toContainText('Read synthetic');
  await expect(page).toHaveURL(/date=2024-02-29&from=life&year=2024&span=2024-02-25/);
  expect(reads.filter(path => path === '/api/pixels/day')).toHaveLength(1);
  await page.goBack();
  await expect(page).toHaveURL(bad);
  await expect(field).toHaveValue('');
});
