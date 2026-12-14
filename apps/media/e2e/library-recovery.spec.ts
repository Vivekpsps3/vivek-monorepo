import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../../../tests/e2e/fixtures';
import { addItem, expectSectionHeading, resetMedia } from './media-test';

test.beforeEach(async ({ request }) => resetMedia(request));

test('a failed library load returns focus to the heading when retry succeeds', async ({ page }) => {
  let failed = false;
  await page.route('**/media/api/library**', route => {
    if (!failed && route.request().method() === 'GET') {
      failed = true;
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Library offline' }) });
    }
    return route.continue();
  });
  await page.goto('/media/library');
  const retry = page.getByRole('button', { name: 'Retry library' });
  await expect(retry).toBeVisible();
  await retry.click();
  const heading = await expectSectionHeading(page, 'Library');
  await expect(heading).toBeFocused();
  await expect(page.getByRole('button', { name: 'Retry library' })).toHaveCount(0);
});

test('returning from an item restores the library scroll position', async ({ page, request }) => {
  for (let index = 0; index < 18; index += 1) {
    await addItem(request, { title: 'Scroll story ' + String(index).padStart(2, '0') });
  }
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/media/library?sort=title');
  await expectSectionHeading(page, 'Library');
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(800);
  const scrolled = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => {
    const link = [...document.querySelectorAll('h2 a')].find(anchor => anchor.textContent?.trim() === 'Zebra');
    if (!(link instanceof HTMLAnchorElement)) throw new Error('Zebra link missing');
    link.click();
  });
  await expect(page).toHaveURL(/\/media\/item\//);
  await expect(page.getByRole('heading', { level: 1, name: 'Zebra', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/media\/library/);
  await expectSectionHeading(page, 'Library');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled - 80);
});

for (const [width, height, theme] of [[390, 844, 'dark'], [1280, 800, 'light']] as const) {
  test.describe(`source return at ${width}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width === 390, reducedMotion: 'reduce' });

    test('restores filtered artist page, selection, focus and scroll', async ({ page, request }, info) => {
      test.setTimeout(60_000);
      for (let index = 0; index < 44; index += 1) {
        await addItem(request, { kind: 'artist', status: 'following', title: `Harbor Artist ${String(index).padStart(2, '0')}` });
      }
      const artist = await addItem(request, { kind: 'artist', status: 'following', title: 'Harbor Artist Return' });
      expect((await request.post(`/media/api/entries/${artist.id}/albums`, { data: { title: 'Harbor Return Album' } })).ok()).toBeTruthy();
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.goto('/media/library?kind=artist&status=following&sort=title');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.getByRole('button', { name: 'Next items' }).click();
      await expect(page).toHaveURL(/offset=24/);
      const artistSection = page.locator('.media-grid section').filter({ has: page.getByRole('link', { name: 'Harbor Artist Return', exact: true }) });
      await artistSection.getByRole('button', { name: /Show saved albums/ }).click();
      const link = page.getByRole('link', { name: 'Harbor Return Album', exact: true });
      await link.scrollIntoViewIfNeeded();
      const start = await page.evaluate(() => ({ path: location.pathname + location.search, top: scrollY, length: history.length }));
      expect(start.top).toBeGreaterThan(150);
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      if (width === 390) await link.tap();
      else await link.press('Enter');
      await expect(page.locator('main h1')).toHaveText('Harbor Return Album');
      expect(new URL(page.url()).search).toBe('');
      const back = page.getByRole('link', { name: '← Library' });
      expect((await back.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      if (width === 390) await back.tap();
      else await page.goBack();
      await expect(page).toHaveURL(url => url.pathname + url.search === start.path);
      await expect(artistSection.getByRole('button', { name: /Hide saved albums/ })).toHaveAttribute('aria-expanded', 'true');
      await expect(link).toBeFocused();
      await expect.poll(async () => Math.abs(await page.evaluate(() => scrollY) - start.top)).toBeLessThan(10);
      expect(await page.evaluate(() => history.length)).toBe(start.length + 1);
      const scan = await new AxeBuilder({ page }).include('main').analyze();
      expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
      const screenshot = info.outputPath('restored-artist.png');
      await page.screenshot({ path: screenshot });
      await info.attach('restored-artist', { path: screenshot, contentType: 'image/png' });
      await page.goForward();
      await expect(page.locator('main h1')).toHaveText('Harbor Return Album');
    });
  });
}

for (const games of [false, true]) {
  test.describe(games ? 'Games' : 'All items', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('one recovery action, accurate page bounds and one correction after deletion', async ({ page, request }) => {
      const start = await request.get('/media/api/library');
      expect(start.ok()).toBeTruthy();
      for (const item of (await start.json()).items) {
        expect((await request.delete('/media/api/entries/' + item.id)).ok()).toBeTruthy();
      }
      const reads: string[] = [];
      page.on('request', req => {
        const url = new URL(req.url());
        if (req.method() === 'GET' && url.pathname === '/media/api/library') {
          reads.push(url.searchParams.get('offset')!);
        }
      });
      const url = '/media/library?sort=title' + (games ? '&kind=game' : '');
      const count = page.locator('.library-count');
      const pager = page.getByRole('navigation', { name: 'Library pages' });
      const empty = page.locator('ui-empty-state');
      const search = page.getByRole('searchbox', { name: 'Search your library' });
      await page.goto(url);
      await expect(empty).toContainText(games ? 'No games saved yet' : 'Nothing saved yet');
      await expect(empty.getByRole('link', { name: 'Search Media' })).toHaveAttribute(
        'href', games ? '/media/search?kind=game' : '/media/search',
      );
      await expect(empty.getByRole('button')).toHaveCount(0);
      await expect(count).toHaveCount(0);
      await expect(pager).toHaveCount(0);

      const addGame = (index: number) => addItem(request, {
        kind: 'game', title: 'Puzzle ' + String(index).padStart(2, '0'), status: 'want',
      });
      await addGame(1);
      await page.reload();
      await expect(count).toHaveText('1 saved item');
      await expect(pager).toHaveCount(0);
      await search.fill('absent');
      await expect(empty).toContainText('Nothing in this collection matches');
      await expect(empty.getByRole('link')).toHaveCount(0);
      await expect(pager).toHaveCount(0);
      const clear = empty.getByRole('button', { name: 'Clear filters' });
      if (games) await clear.tap();
      else await clear.press('Enter');
      await expect(count).toHaveText('1 saved item');
      await expect(page.locator('#library-heading')).toBeFocused();
      await expect(search).toHaveValue('');
      await page.goBack();
      await expect(clear).toBeVisible();
      await expect(search).toHaveValue('absent');
      await page.goForward();
      await expect(count).toHaveText('1 saved item');
      expect(reads).toEqual(['0', '0', '0', '0', '0', '0']);

      for (let i = 2; i <= 24; i++) await addGame(i);
      await page.reload();
      await expect(count).toHaveText('24 saved items');
      await expect(pager).toHaveCount(0);
      const last = await addGame(25);
      await page.reload();
      const firstPage = page.url();
      await expect(pager.getByRole('status')).toHaveText('1–24 of 25');
      const prev = pager.getByRole('button', { name: 'Previous items' });
      const next = pager.getByRole('button', { name: 'Next items' });
      await expect(prev).toBeDisabled();
      expect((await prev.boundingBox())?.y).toEqual((await next.boundingBox())?.y);
      await next.press('Enter');
      await expect(page).toHaveURL(/offset=24/);
      await expect(pager.getByRole('status')).toHaveText('25–25 of 25');
      await expect(page.locator('#library-heading')).toBeFocused();
      await expect(next).toBeDisabled();
      await expect(prev).toBeEnabled();
      await expect(page.locator('media-card')).toHaveCount(1);

      expect((await request.delete('/media/api/entries/' + last.id)).ok()).toBeTruthy();
      await page.reload();
      await expect(count).toHaveText('24 saved items');
      await expect(page).toHaveURL(firstPage);
      await expect(page.getByText('That page is no longer available. Showing the first page.')).toBeVisible();
      await expect(page.locator('media-card')).toHaveCount(24);
      await expect(empty).toHaveCount(0);
      await expect(pager).toHaveCount(0);
      expect(reads.slice(6)).toEqual(['0', '0', '24', '24', '0']);
    });
  });
}

test('a broken offset and unsupported state are removed together before reading', async ({ page }) => {
  const reads: string[] = [];
  page.on('request', req => {
    const url = new URL(req.url());
    if (url.pathname === '/media/api/library') reads.push(url.searchParams.get('offset')!);
  });
  await page.goto('/media/library?kind=game&status=following&offset=100001&sort=title');
  await expect(page.getByText('No games saved yet')).toBeVisible();
  await expect(page).toHaveURL(/\/media\/library\?kind=game&sort=title$/);
  expect(reads).toEqual(['0']);
});

test('the last supported offset offers narrowing instead of sending Next back to page one', async ({ page, request }) => {
  const item = await addItem(request, { kind: 'book', title: 'Last page' });
  await page.route('**/media/api/library?**', route => route.fulfill({
    json: {
      items: Array.from({ length: 24 }, (_, i) => ({ ...item, id: 99985 + i })),
      offset: 99984, limit: 24, has_more: true, total: 100009,
    },
  }));
  await page.goto('/media/library?offset=99984');
  const pager = page.getByRole('navigation', { name: 'Library pages' });
  await expect(pager.getByRole('status')).toHaveText('99985–100008 of 100009');
  await expect(pager.getByRole('button', { name: 'Previous items' })).toBeEnabled();
  await expect(pager.getByRole('button', { name: 'Next items' })).toBeDisabled();
  await expect(page.getByText('Narrow your search or filters to see more items.')).toBeVisible();
});
