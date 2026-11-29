import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '../../../tests/e2e/fixtures';

// Life poster. Seeds and the town domain come from the shared web Playwright harness.
// Birthday values here are synthetic.
test.describe('Pixels Life', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test.beforeEach(async ({ page, request }) => {
    expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await page.addInitScript(() => localStorage.removeItem('pixels.view'));
  });

  function watchNonSelf(page: Page): string[] {
    const nonSelf: string[] = [];
    page.on('request', req => {
      if (req.url().startsWith('data:')) return;
      const url = new URL(req.url());
      const here = page.url();
      const origin = here && here !== 'about:blank' ? new URL(here).origin : url.origin;
      if (url.origin !== origin) nonSelf.push(req.url());
    });
    return nonSelf;
  }

  async function openLife(page: Page, width: number, theme: 'light' | 'dark'): Promise<void> {
    await page.setViewportSize({ width, height: width < 400 ? 844 : 800 });
    await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
    await page.goto('/pixels/life');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('app-pixels-life svg')).toBeVisible();
  }

  for (const width of [320, 390, 1280]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`poster, scroll, and axe at ${width} ${theme}`, async ({ page }, testInfo) => {
        const nonSelf = watchNonSelf(page);
        await openLife(page, width, theme);
        await expect(page.locator('app-pixels-life')).not.toContainText('1990-05-04');
        await expect(page.locator('app-pixels-life')).not.toContainText('1980-01-01');
        await expect(page.locator('app-pixels-life')).not.toContainText('Other trip');
        await expect(page.getByRole('link', { name: 'Life', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(page.getByRole('combobox', { name: 'Decade' })).toHaveValue('30');
        await expect(page.locator('app-pixels-life svg text').first()).toHaveText('2020');
        await expect(page.locator('.life-header')).toContainText('This week');
        await expect(page.locator('.life-summary')).toHaveText('0 activities · level 0 of 4');
        for (const locator of ['#life-week-heading', '.life-toolbar', '.life-steppers', '.life-poster-svg', '.life-now']) {
          await expectInViewport(page.locator(locator), page);
        }
        await testInfo.attach('Life on arrival', { body: await page.screenshot(), contentType: 'image/png' });
        expect(await page.locator('app-life-poster path, app-life-poster rect').count()).toBeLessThanOrEqual(10);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBeTruthy();
        const scan = await new AxeBuilder({ page }).include('.pixels').analyze();
        expect(scan.violations.filter(violation => violation.impact === 'serious' || violation.impact === 'critical')).toEqual([]);
        expect(nonSelf).toEqual([]);
      });
    }
  }

  for (const width of [390, 1280]) {
    test(`keyboard moves the selected week at ${width}`, async ({ page }) => {
      await openLife(page, width, 'light');
      const group = page.getByRole('group', { name: /Life in weeks/ });
      const live = page.locator('app-pixels-life [aria-live="polite"]');
      await expect(live).toContainText(/Week of/);
      const before = (await live.innerText()).trim();
      await group.press('ArrowRight');
      await group.press('ArrowRight');
      await expect(live).not.toHaveText(before);
      await group.press('t');
      await expect(live).toContainText('This week.');
      if (width === 390) {
        await page.getByRole('button', { name: 'Next year' }).click();
        await expect(live).not.toContainText('This week.');
        await group.press('PageUp');
        await expect(page.getByRole('combobox', { name: 'Decade' })).toHaveValue('20');
        await page.getByRole('button', { name: 'This week' }).click();
        await expect(live).toContainText('This week.');
      }
      await page.getByRole('button', { name: 'View as table' }).click();
      await expect(page.getByRole('table')).toBeVisible();
      await expect(page.locator('app-pixels-life')).not.toContainText('1990-05-04');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBeTruthy();
    });
  }

  test.describe('touch time navigation', () => {
    test.use({ hasTouch: true });

    test('the decade, table, poster and exact Day return agree', async ({ page }, testInfo) => {
      await openLife(page, 390, 'dark');
      const life = page.locator('app-pixels-life');
      const span = life.locator('[data-life-span]');
      const decade = page.getByRole('combobox', { name: 'Decade' });
      const summary = life.locator('.life-summary');

      await decade.selectOption('0');
      await expect(span).toHaveAttribute('data-life-span', '1990-05-04/1990-05-10');
      await expect(life.locator('.life-now')).toHaveCount(0);
      await life.getByRole('button', { name: 'This week' }).tap();
      await expect(span).toHaveAttribute('data-life-span', '2026-10-26/2026-11-01');
      await expect(decade).toHaveValue('30');

      await page.goto('/pixels/life?span=2024-02-29');
      await expect(span).toHaveAttribute('data-life-span', '2024-02-29/2024-03-06');
      const cursor = life.locator('.life-selection');
      const target = (await cursor.boundingBox())!;
      const activeSummary = await summary.innerText();
      expect(activeSummary).toMatch(/^\d+ activities · level [1-4] of 4$/);

      await life.getByRole('button', { name: 'This week' }).tap();
      await expect(span).toHaveAttribute('data-life-span', '2026-10-26/2026-11-01');
      await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
      await expect(span).toHaveAttribute('data-life-span', '2024-02-29/2024-03-06');
      await expect(summary).toHaveText(activeSummary);

      await life.getByRole('button', { name: 'View as table' }).tap();
      const row = life.getByRole('row', { name: /May 2023 – May 2024/ });
      await expect(row.getByRole('button')).toHaveAttribute('aria-current', 'true');
      await expect(summary).toHaveText(activeSummary);
      const sameYear = row.getByRole('button');
      await sameYear.tap();
      await expect(span).toHaveAttribute('data-life-span', '2024-02-29/2024-03-06');
      await expect(summary).toHaveText(activeSummary);
      await life.getByRole('button', { name: 'View as poster' }).tap();

      const dayLink = life.getByRole('link', { name: 'Open Mon, Mar 4, 2024' });
      expect((await dayLink.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await dayLink.tap();
      await expect(page).toHaveURL(/\/pixels\/day\?date=2024-03-04.*span=2024-02-29/);
      await page.getByRole('link', { name: /Back to week of/ }).tap();
      await expect(span).toHaveAttribute('data-life-span', '2024-02-29/2024-03-06');
      await expect(dayLink).toBeFocused();
      await expect(span).toHaveAttribute('data-preview-date', '2024-03-04');
      await expect(page).toHaveURL(/focus=2024-03-04/);
      await page.reload();
      await expect(span).toHaveAttribute('data-preview-date', '2024-03-04');
      await expect(summary).toHaveText(activeSummary);
      await expect(life).not.toContainText(/Age \d|1990-05-04/);
      await testInfo.attach('The leap week after return', { body: await page.screenshot(), contentType: 'image/png' });
    });
  });

  test('year boundary, singular label and table fit at 320px with 200% text', async ({ page }, testInfo) => {
    await openLife(page, 320, 'light');
    const life = page.locator('app-pixels-life');
    const span = life.locator('[data-life-span]');
    await page.goto('/pixels/life?focus=2026-01-10');
    await expect(life.locator('.life-summary')).toHaveText(/1 activity · level [1-4] of 4/);
    await page.goto('/pixels/life?focus=2024-05-03');
    await expect(span).toHaveAttribute('data-life-span', '2024-04-25/2024-05-03');
    await expect(span.locator('.life-days a')).toHaveCount(9);
    await life.getByRole('button', { name: 'Next week' }).press('Enter');
    await expect(span).toHaveAttribute('data-life-span', '2024-05-04/2024-05-10');
    await life.getByRole('button', { name: 'Previous week' }).press('Enter');
    await expect(span).toHaveAttribute('data-life-span', '2024-04-25/2024-05-03');

    await page.locator('html').evaluate(element => { element.style.fontSize = '32px'; });
    await life.getByRole('button', { name: 'View as table' }).press('Enter');
    await expect(life.getByRole('table')).toBeVisible();
    await expect(life.getByRole('row', { name: /May 2023 – May 2024/ }).getByRole('button')).toHaveAttribute('aria-current', 'true');
    const scan = await new AxeBuilder({ page }).include('.pixels').analyze();
    expect(scan.violations.filter(violation => violation.impact === 'serious' || violation.impact === 'critical')).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await testInfo.attach('Life table with 200% text', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test('no birthday offers profile settings', async ({ page, request }) => {
    expect((await request.post('/e2e/reset?seed=pixels-empty')).ok()).toBeTruthy();
    await page.goto('/pixels/life');
    await expect(page.getByRole('link', { name: 'Add your birthday' })).toHaveAttribute('href', '/settings/profile');
    await expect(page.getByText('Your birthday stays private.')).toBeVisible();
    await expect(page.locator('app-life-poster')).toHaveCount(0);
  });
});

async function expectInViewport(locator: Locator, page: Page): Promise<void> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
}
