import { expect, test } from '../../../tests/e2e/fixtures';
import { resetMedia } from './media-test';

test('search More results and Previous move between result windows', async ({ page, request }) => {
  await resetMedia(request);
  const windows: Record<string, object> = {
    '0': pageOf('First window', '1', 0, true),
    '20': pageOf('Second window', '2', 20, false),
  };
  await page.route('**/media/api/search?**', route => {
    const offset = new URL(route.request().url()).searchParams.get('offset') || '0';
    return route.fulfill({ json: windows[offset] });
  });
  await page.goto('/media/search?q=window&offset=0');
  await expect(page.getByRole('heading', { name: 'First window' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous' })).toHaveCount(0);
  await page.getByRole('button', { name: 'More results' }).click();
  await expect(page.getByRole('heading', { name: 'Second window' })).toBeVisible();
  await expect(page).toHaveURL(/offset=20/);
  await expect(page.getByRole('heading', { name: 'First window' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByRole('heading', { name: 'First window' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'More results' })).toBeVisible();
  await expect(page).toHaveURL(/offset=0/);
});

function pageOf(title: string, sourceId: string, offset: number, hasMore: boolean) {
  return {
    results: [{ kind: 'movie', title, source: 'fixture', source_id: sourceId, creator: 'Fixture', artwork_url: null, already_saved: false }],
    sources: [],
    partial: false,
    total: 21,
    offset,
    has_more: hasMore,
  };
}

test('a pending typing timer cannot undo a page turn after Enter', async ({ page, request }) => {
  await resetMedia(request);
  const offsets: string[] = [];
  await page.route('**/media/api/search?**', route => {
    const offset = new URL(route.request().url()).searchParams.get('offset') || '0';
    offsets.push(offset);
    return route.fulfill({ json: offset === '0'
      ? pageOf('First window', '1', 0, true)
      : pageOf('Second window', '2', 20, false) });
  });
  await page.clock.install({ time: new Date('2026-10-15T12:00:00Z') });
  await page.goto('/media/search');
  const query = page.getByRole('searchbox');
  await expect(query).toBeVisible();
  await page.clock.pauseAt(new Date('2026-10-15T12:01:00Z'));
  await query.fill('window');
  await page.clock.runFor(50);
  const enter = async (control: typeof query) => {
    await Promise.all([
      page.waitForEvent('requestfinished', req => new URL(req.url()).pathname === '/media/api/search'),
      control.press('Enter'),
    ]);
    await page.clock.runFor(50);
  };
  await enter(query);
  await enter(page.getByRole('button', { name: 'More results' }));
  await expect(page.getByRole('heading', { name: 'Second window' })).toBeVisible();
  await page.clock.runFor(500);
  await expect(page).toHaveURL(/offset=20/);
  expect(offsets).toEqual(['0', '20']);
});

test('retry requests the same results page after a provider failure', async ({ page, request }) => {
  await resetMedia(request);
  const offsets: string[] = [];
  await page.route('**/media/api/search?**', route => {
    const params = new URL(route.request().url()).searchParams;
    offsets.push(params.get('offset') || '0');
    return params.get('retry') === 'true'
      ? route.fulfill({ json: pageOf('Second window', '2', 20, false) })
      : route.fulfill({ status: 502, json: { detail: 'Unavailable' } });
  });
  await page.goto('/media/search?q=window&offset=20');
  await page.getByRole('button', { name: 'Retry search' }).click();
  await expect(page.getByRole('heading', { name: 'Second window' })).toBeVisible();
  expect(offsets).toEqual(['20', '20']);
  await expect(page).toHaveURL(/offset=20/);
});
