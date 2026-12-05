import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '../../../tests/e2e/fixtures';

const ROOM = '/town/home/living?object=living-frame&date=2024-03-10';
const SECRET = 'vault-secret-marker';

function params(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

async function paint(page: Page, width: number, height: number, theme: 'light' | 'dark'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme === 'dark' ? 'dark' : 'light' });
  await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
}

test.describe('Legacy World day and week links', () => {
  test.use({ timezoneId: 'America/Los_Angeles', hasTouch: true });

  test.beforeEach(async ({ request }) => {
    expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
    await request.post('/e2e/town/clock', { data: { iso: '2026-10-29T19:00:00Z' } });
  });

  for (const [width, height, theme, touch] of [
    [390, 844, 'light', true],
    [390, 844, 'dark', true],
    [1280, 800, 'light', false],
    [1280, 800, 'dark', false],
  ] as const) {
    test(`redirects a leap day and returns at ${width} ${theme}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
      await paint(page, width, height, theme);
      await page.goto('/town?visit=2024-02-29&from=year&year=2024');
      await page.goto(`/town/world?day=2024-02-29&note=${SECRET}`);
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
        && url.searchParams.get('date') === '2024-02-29'
        && url.searchParams.get('from') === 'year'
        && url.searchParams.get('year') === '2024'
        && !url.searchParams.has('note')
        && !url.href.includes(SECRET)
        && !url.pathname.includes('/town/world'));
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const back = page.locator('[data-legacy-return]');
      await expect(back).toHaveText('Back to Town');
      const box = await back.boundingBox();
      expect(box && box.width >= 44 && box.height >= 44).toBeTruthy();
      await back.evaluate((element: HTMLElement) => element.focus({ focusVisible: true } as FocusOptions));
      const outline = await back.evaluate(element => getComputedStyle(element).outlineStyle);
      expect(outline).not.toBe('none');
      const scan = await new AxeBuilder({ page }).include('app-pixels-day').analyze();
      expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
      await page.reload();
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2024-02-29');
      await page.goBack();
      await expect(page).toHaveURL(url => url.pathname === '/town' && url.searchParams.get('visit') === '2024-02-29');
      await page.goForward();
      await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2024-02-29');
      if (touch) await back.tap();
      else {
        await back.focus();
        await page.keyboard.press('Enter');
      }
      await expect(page).toHaveURL(url => url.pathname === '/town'
        && url.searchParams.get('visit') === '2024-02-29'
        && url.searchParams.get('from') === 'year'
        && url.searchParams.get('year') === '2024');
      expect(page.url()).not.toContain(SECRET);
    });
  }

  test('selects Monday across Sunday, leap week, year, and DST boundaries', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 1280, 800, 'light');
    await page.goto('/town/world?week=2024-02-25');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && params(url.href).get('date') === '2024-02-19');
    await expect(page.locator('[data-legacy-return]')).toBeVisible();

    await page.goto('/town/world?week=2024-02-29');
    await expect(page).toHaveURL(url => params(url.href).get('date') === '2024-02-26');

    await page.goto('/town/world?week=2026-01-01');
    await expect(page).toHaveURL(url => params(url.href).get('date') === '2025-12-29' && params(url.href).get('year') === '2025');
    expect(params(page.url()).get('next')).toContain('visit=2025-12-29');
    expect(params(page.url()).get('next')).toContain('year=2025');

    await page.goto('/town/world?week=2026-03-09');
    await expect(page).toHaveURL(url => params(url.href).get('date') === '2026-03-09');
    expect(page.url()).not.toContain('2026-03-02');

    await page.goto('/town/world?week=2026-03-08');
    await expect(page).toHaveURL(url => params(url.href).get('date') === '2026-03-02');

    await page.goto('/town/world?day=2024-02-29&week=2026-01-01');
    await expect(page).toHaveURL(url => params(url.href).get('date') === '2024-02-29' && params(url.href).get('year') === '2024');
    expect(page.url()).not.toContain('2025-12-29');
  });

  test('names an invalid day and does not borrow the week', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 390, 844, 'dark');
    await page.goto(`/town/world?day=2023-02-29&week=2024-02-26&note=${SECRET}`);
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
      && url.searchParams.get('date') === '2023-02-29'
      && url.searchParams.get('from') === null
      && url.searchParams.get('next') === '/town');
    expect(page.url()).not.toContain('2024-02-26');
    expect(page.url()).not.toContain(SECRET);
    await expect(page.getByText('2023-02-29 is not a date.')).toBeVisible();
    const back = page.locator('[data-legacy-return]');
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(url => url.pathname === '/town' && url.searchParams.get('visit') !== '2023-02-29' && url.searchParams.get('visit') !== '2024-02-26');

    await page.goto('/town/world?day=&week=2024-02-26');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && !url.searchParams.has('date'));
    await expect(page.getByText('No day selected.')).toBeVisible();
    expect(page.url()).not.toContain('2024-02-26');

    await page.goto('/town/world?day=2024-02-29&day=2024-03-01&week=2024-02-26');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && !url.searchParams.has('date'));
    expect(page.url()).not.toContain('/town/world');
  });

  test('returns to the original room and day', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 1280, 800, 'light');
    await page.goto(`/town/world?day=2024-02-29&next=${encodeURIComponent(ROOM + '&note=' + SECRET)}`);
    const back = page.locator('[data-legacy-return]');
    await expect(back).toHaveText('Back to Living');
    const href = await back.getAttribute('href');
    expect(href).toContain('/town/home/living');
    expect(href).toContain('date=2024-03-10');
    expect(href).not.toContain('2024-02-29');
    expect(href).not.toContain(SECRET);
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(url => url.pathname === '/town/home/living' && url.searchParams.get('date') === '2024-03-10');
    await expect(page.locator('[data-memory-gallery]')).toHaveAttribute('data-gallery-day', '2024-03-10');
    expect(page.url()).not.toContain(SECRET);
  });

  test('sends a year or life visit to the Pixels day', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 1280, 800, 'light');
    await page.goto('/town/world?day=2024-02-29&from=year&year=2024&visit=2024-02-29');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
      && url.searchParams.get('date') === '2024-02-29'
      && url.searchParams.get('from') === 'year'
      && url.searchParams.get('year') === '2024');
    await expect(page.locator('app-world')).toHaveCount(0);
    await expect(page.locator('app-day-detail')).toContainText('Leap harbor');
    await page.goto('/town/world?day=2024-02-29&from=life&span=2024-02-29&visit=2024-02-29');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
      && url.searchParams.get('from') === 'life'
      && url.searchParams.get('span') === '2024-02-29'
      && url.searchParams.get('date') === '2024-02-29');
    await expect(page.getByRole('link', { name: /Back to week of/ })).toBeVisible();
    await page.goto('/town/world?visit=2026-10-12');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2026-10-12');
    await page.goto('/town/world');
    await expect(page).toHaveURL(url => url.pathname === '/town');
    await expect(page.locator('app-world')).toHaveCount(0);
  });

  test('a late day response does not change the page after return', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 1280, 800, 'light');
    let release = (): void => undefined;
    let held = false;
    await page.route('**/api/pixels/day?**', async route => {
      const response = await route.fetch();
      const body = await response.json();
      await new Promise<void>(resolve => { release = resolve; held = true; });
      body.facts = [{ kind: 'note', title: SECRET, date: '2024-02-29' }];
      await route.fulfill({ response, json: body }).catch(() => undefined);
    });
    await page.goto(`/town/world?day=2024-02-29&next=${encodeURIComponent('/town')}`);
    const back = page.locator('[data-legacy-return]');
    await expect(back).toBeVisible();
    await expect.poll(() => held).toBe(true);
    await back.click();
    await expect(page).toHaveURL(url => url.pathname === '/town');
    release();
    await page.waitForTimeout(300);
    expect(await page.locator('body').innerText()).not.toContain(SECRET);
    await page.unroute('**/api/pixels/day?**');
  });
});
