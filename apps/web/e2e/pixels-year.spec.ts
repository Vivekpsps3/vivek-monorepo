import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '../../../tests/e2e/fixtures';

// Town Playwright project (apps/web/e2e/playwright.config.ts). Seed `pixels`.
test.describe('Pixels year', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test.beforeEach(async ({ page, request }) => {
    expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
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

  async function box(page: Page, date: string) {
    const found = await page.locator(`[data-date="${date}"]`).boundingBox();
    expect(found).not.toBeNull();
    return found!;
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

  function center(rect: { x: number; y: number; width: number; height: number }, axis: 'x' | 'y'): number {
    return axis === 'x' ? rect.x + rect.width / 2 : rect.y + rect.height / 2;
  }

  async function axisText(page: Page, kind: 'month' | 'day', index: number): Promise<string> {
    const selector = kind === 'month'
      ? `.year-axis--month[data-month="${index}"]`
      : `.year-axis--day[data-day="${index}"]`;
    const content = await page.locator(selector).evaluate(element => getComputedStyle(element, '::before').content);
    return content.replace(/^['"]|['"]$/g, '');
  }

  /** Month names and day numbers are read off the same metadata as the dated squares. */
  async function expectDateAxis(page: Page, date: string, width: number): Promise<void> {
    const month = Number(date.slice(5, 7));
    const day = Number(date.slice(8, 10));
    const cell = page.locator(`[data-date="${date}"]`);
    await expectDateParts(page, cell, month, day, width);
  }

  async function expectDateParts(
    page: Page,
    cell: ReturnType<Page['locator']>,
    month: number,
    day: number,
    width: number,
  ): Promise<void> {
    expect(await axisText(page, 'month', month)).toBe(months[month - 1]);
    expect(await axisText(page, 'day', day)).toBe(String(day));
    const cellBox = await cell.boundingBox();
    const monthBox = await page.locator(`.year-axis--month[data-month="${month}"]`).boundingBox();
    const dayBox = await page.locator(`.year-axis--day[data-day="${day}"]`).boundingBox();
    expect(cellBox).not.toBeNull();
    expect(monthBox).not.toBeNull();
    expect(dayBox).not.toBeNull();
    expect(monthBox!.width).toBeGreaterThan(0);
    expect(dayBox!.height).toBeGreaterThan(0);
    const shared = width === 1280 ? 'y' : 'x';
    const crossed = width === 1280 ? 'x' : 'y';
    expect(Math.abs(center(monthBox!, shared) - center(cellBox!, shared)), `month ${month}`).toBeLessThanOrEqual(5);
    expect(Math.abs(center(dayBox!, crossed) - center(cellBox!, crossed)), `day ${day}`).toBeLessThanOrEqual(5);
    if (width === 1280) {
      expect(monthBox!.x + monthBox!.width).toBeLessThanOrEqual(cellBox!.x + 2);
      expect(dayBox!.y + dayBox!.height).toBeLessThanOrEqual(cellBox!.y + 2);
    } else {
      expect(monthBox!.y + monthBox!.height).toBeLessThanOrEqual(cellBox!.y + 2);
      expect(dayBox!.x + dayBox!.width).toBeLessThanOrEqual(cellBox!.x + 2);
    }
  }

  test('clamp notice replaces an unusable year', async ({ page }) => {
    const nonSelf = watchNonSelf(page);
    await page.goto('/pixels?year=nope');
    await expect(page.locator('.pixels-notice')).toContainText('Showing 2026. nope is not a year.');
    await expect(page).toHaveURL(/\/pixels\?year=2026(?:&day=\d{4}-\d{2}-\d{2})?$/);
    await expect(page.getByRole('grid', { name: '2026' })).toBeVisible();
    expect(nonSelf).toEqual([]);
  });

  test('leap day exists in 2024 and not in 2100', async ({ page }) => {
    await page.goto('/pixels?year=2024');
    await expect(page.locator('[data-date="2024-02-29"]')).toHaveCount(1);
    await page.goto('/pixels?year=2100');
    await expect(page.locator('[data-date="2100-02-29"]')).toHaveCount(0);
    await expect(page.locator('[data-month="2"][data-day="29"]')).toHaveClass(/none/);
  });

  for (const width of [390, 1280]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`year grid at ${width} ${theme}`, async ({ page }) => {
        const nonSelf = watchNonSelf(page);
        await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
        await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
        await page.goto('/pixels?year=2026');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        const grid = page.getByRole('grid', { name: '2026' });
        await expect(grid).toBeVisible();
        await expect(grid).toHaveAttribute('aria-rowcount', width === 390 ? '31' : '12');
        await expect(grid).toHaveAttribute('aria-colcount', width === 390 ? '12' : '31');
        await expect(grid.getByRole('row')).toHaveCount(width === 390 ? 31 : 12);
        const index = grid.locator('[data-date="2026-08-15"]');
        await expect(index).toHaveAttribute('aria-colindex', width === 390 ? '8' : '15');
        await expect(index.locator('..')).toHaveAttribute('aria-rowindex', width === 390 ? '15' : '8');
        await expect(grid).toHaveAccessibleDescription(width === 390
          ? 'Months across, days down. Use arrow keys to move, then Enter or Space to select.'
          : 'Days across, months down. Use arrow keys to move, then Enter or Space to select.');
        await expect(page.getByRole('button', { name: 'Previous year' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Next year' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Finance locked · Unlock' })).toHaveAttribute('href', /\/finance\/vault\/unlock\?next=%2Fpixels%3Fyear%3D2026(?:%26day%3D\d{4}-\d{2}-\d{2})?$/);
        await expect(page.getByText('Active days')).toBeVisible();
        await expect(page.getByText('Longest run')).toBeVisible();
        await expect(page.getByText('Trip days')).toBeVisible();
        await expect(page.locator('[data-stat="budget-kept"]')).toBeVisible();
        await expect(page.getByText('Budget kept', { exact: true })).toBeVisible();
        await expect(page.locator('[data-stat="budget-kept"]')).not.toContainText(/\d/);
        await expect(page.getByText('Trip day', { exact: true })).toBeVisible();
        await expect(page.locator('[data-date="2026-08-15"]')).toHaveClass(/trip/);
        await expect(page.locator('[data-date="2026-04-31"]')).toHaveCount(0);
        await expect(grid.locator('[role="gridcell"][tabindex="0"]')).toHaveCount(1);

        await expect(page.getByRole('grid')).toHaveCount(1);
        await expect(page.locator('[role="grid"] .year-axis')).toHaveCount(0);
        await expect(page.locator('.year-axis--month')).toHaveCount(12);
        await expect(page.locator('.year-axis--day')).toHaveCount(31);
        for (const date of ['2026-01-01', '2026-02-01', '2026-08-15', '2026-12-31']) {
          if (width === 1280) {
            await page.locator(`[data-date="${date}"]`).evaluate(node => {
              node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            });
          }
          await expectDateAxis(page, date, width);
        }

        const legend = page.getByRole('list', { name: 'Legend' });
        await expect(legend).toBeVisible();
        await expect(legend.getByText('Trip day', { exact: true })).toBeVisible();
        if (width === 390) {
          expect(await page.evaluate(() => window.scrollY)).toBe(0);
          await expect(page.locator('.month-days')).toBeVisible();
          const monthDay = page.locator('.month-days [data-month-date]').first();
          const monthBox = await monthDay.boundingBox();
          expect(monthBox).not.toBeNull();
          expect(monthBox!.width).toBeGreaterThanOrEqual(44);
          expect(monthBox!.height).toBeGreaterThanOrEqual(44);
          await legend.scrollIntoViewIfNeeded();
          await expect(legend).toBeVisible();
          await page.evaluate(() => window.scrollTo(0, 0));
        }

        const jan1 = await box(page, '2026-01-01');
        const jan2 = await box(page, '2026-01-02');
        const feb1 = await box(page, '2026-02-01');
        if (width === 1280) {
          expect(jan2.x).toBeGreaterThan(jan1.x);
          expect(feb1.y).toBeGreaterThan(jan1.y);
          await page.locator('[data-date="2026-10-29"]').focus();
          await page.keyboard.press('ArrowRight');
          await expect(page.locator('[data-date="2026-10-30"]')).toBeFocused();
          await page.keyboard.press('End');
          await expect(page.locator('[data-date="2026-10-31"]')).toBeFocused();
          await page.keyboard.press('Home');
          await expect(page.locator('[data-date="2026-10-01"]')).toBeFocused();
        } else {
          expect(feb1.x).toBeGreaterThan(jan1.x);
          expect(jan2.y).toBeGreaterThan(jan1.y);
          await page.locator('[data-date="2026-10-29"]').focus();
          await page.keyboard.press('ArrowRight');
          await expect(page.locator('[data-date="2026-11-29"]')).toBeFocused();
          await page.keyboard.press('ArrowDown');
          await expect(page.locator('[data-date="2026-11-30"]')).toBeFocused();
        }

        await page.locator('[data-date="2026-08-15"]').click();
        await expect(page.getByRole('heading', { name: 'Sat, Aug 15, 2026' })).toBeVisible();
        await expect(page.locator('[data-date="2026-08-15"]')).toHaveAttribute('aria-selected', 'true');
        await page.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByRole('heading', { name: 'Sat, Aug 15, 2026' })).toHaveCount(0);

        if (width === 390) {
          await expect(index).toBeFocused();
          await expect(index).toBeInViewport();
          const scroller = page.locator('.year-scroll');
          await scroller.evaluate(node => {
            node.scrollTop = node.scrollHeight;
          });
          const scrollBox = await scroller.boundingBox();
          const august = await page.locator('.year-axis--month[data-month="8"]').boundingBox();
          const augustDay = await box(page, '2026-08-31');
          const dayLabel = await page.locator('.year-axis--day[data-day="31"]').boundingBox();
          expect(scrollBox).not.toBeNull();
          expect(august).not.toBeNull();
          expect(dayLabel).not.toBeNull();
          expect(august!.y + august!.height).toBeLessThanOrEqual(scrollBox!.y + 2);
          expect(dayLabel!.y).toBeGreaterThanOrEqual(scrollBox!.y - 1);
          expect(dayLabel!.y + dayLabel!.height).toBeLessThanOrEqual(scrollBox!.y + scrollBox!.height + 1);
          expect(Math.abs(center(august!, 'x') - center(augustDay, 'x'))).toBeLessThanOrEqual(5);
          expect(Math.abs(center(dayLabel!, 'y') - center(augustDay, 'y'))).toBeLessThanOrEqual(5);
          expect(await axisText(page, 'month', 8)).toBe('Aug');
        }

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
        const scan = await new AxeBuilder({ page }).analyze();
        expect(scan.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
        expect(nonSelf).toEqual([]);
      });
    }
  }

  for (const width of [390, 1280]) {
    test(`year axes agree with leap and non-leap dates at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
      await page.goto('/pixels?year=2024');
      await expect(page.locator('[data-date="2024-02-29"]')).toHaveCount(1);
      await expectDateAxis(page, '2024-02-01', width);
      await expectDateAxis(page, '2024-02-29', width);
      const leapStart = await box(page, '2024-02-01');
      const leapDay = await box(page, '2024-02-29');
      if (width === 1280) expect(Math.abs(leapDay.y - leapStart.y)).toBeLessThanOrEqual(2);
      else expect(Math.abs(leapDay.x - leapStart.x)).toBeLessThanOrEqual(2);

      await page.goto('/pixels?year=2100');
      await expect(page.locator('[data-date="2100-02-29"]')).toHaveCount(0);
      await expectDateAxis(page, '2100-02-01', width);
      await expectDateAxis(page, '2100-02-28', width);
      const missing = page.locator('[data-month="2"][data-day="29"]');
      await expect(missing).toHaveClass(/none/);
      await expectDateParts(page, missing, 2, 29, width);
    });
  }

  for (const width of [390, 1280]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`year table at ${width} ${theme}`, async ({ page }) => {
        const nonSelf = watchNonSelf(page);
        await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
        await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
        await page.addInitScript(() => localStorage.removeItem('pixels.view'));
        await page.goto('/pixels?year=2026');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.getByRole('button', { name: 'View as table' }).click();
        const table = page.getByRole('table', { name: 'Year in a table' });
        await expect(table).toBeVisible();
        await expect(page.getByRole('grid')).toHaveCount(0);
        await expect(page.getByRole('list', { name: 'Legend' })).toBeVisible();
        const portland = table.getByRole('row', { name: /Aug 15, 2026/ });
        await expect(portland).toContainText('Portland, day 2 of 4');
        await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Pixels');
        const today = table.getByRole('button', { name: /Oct 29, 2026 Today/ });
        await expect(table.locator('tbody button[tabindex="0"]')).toHaveCount(1);
        await expect(table.locator('tbody tr[tabindex]')).toHaveCount(0);
        await today.focus();
        await page.keyboard.press('Tab');
        expect(await table.evaluate(node => node.contains(document.activeElement))).toBe(false);
        await today.focus();
        await page.keyboard.press('PageUp');
        await expect(table.getByRole('button', { name: /Sep 29, 2026/ })).toBeFocused();
        await page.keyboard.press('End');
        await expect(table.getByRole('button', { name: /Dec 31, 2026 Future/ })).toBeFocused();
        await page.keyboard.press('Home');
        await expect(table.getByRole('button', { name: /Jan 1, 2026/ })).toBeFocused();
        for (let month = 1; month < 8; month += 1) await page.keyboard.press('PageDown');
        await expect(table.getByRole('button', { name: /Aug 1, 2026/ })).toBeFocused();
        for (let day = 1; day < 15; day += 1) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowUp');
        await expect(table.getByRole('button', { name: /Aug 14, 2026/ })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        const pickPortland = portland.getByRole('button');
        await expect(pickPortland).toBeFocused();
        await expect(pickPortland).toHaveAttribute('tabindex', '0');
        await page.keyboard.press(width === 390 ? 'Enter' : 'Space');
        await expect(page).toHaveURL(/day=2026-08-15/);
        await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toBeVisible();
        await expect(pickPortland).toHaveAttribute('aria-current', 'true');
        if (width === 1280) {
          const open = page.getByRole('link', { name: 'Open this day' });
          const detail = page.locator('.day-detail');
          const vector = await detail.getAttribute('data-score-vector');
          await expect(open).toBeFocused();
          await page.keyboard.press('Enter');
          await expect(page).toHaveURL(/\/pixels\/day\?date=2026-08-15&from=year&year=2026$/);
          await expect(detail).toHaveAttribute('data-score-vector', vector!);
          await page.getByRole('link', { name: 'Back to 2026' }).press('Enter');
          await expect(open).toBeFocused();
          await expect(pickPortland).toHaveAttribute('aria-current', 'true');
          await expect(detail).toHaveAttribute('data-score-vector', vector!);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
        const scan = await new AxeBuilder({ page }).analyze();
        expect(scan.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
        expect(nonSelf).toEqual([]);
      });
    }
  }
});


for (const [width, theme] of [[320, 'light'], [320, 'dark'], [390, 'light'], [390, 'dark']] as const) {
  test.describe(`exact Year date by touch at ${width} ${theme}`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: true, timezoneId: 'America/Los_Angeles' });
    test('picks adjacent days by month and keeps the year selection', async ({ page, request }, testInfo) => {
      expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.goto('/pixels?year=2024');
      const chooser = page.getByRole('combobox', { name: 'Month view' });
      await expect(chooser).toBeVisible();
      const rows = await page.locator('.year-grid [data-month="1"]').evaluateAll(cells =>
        cells.filter(cell => cell.getBoundingClientRect().bottom <= window.innerHeight).length);
      expect(rows).toBeGreaterThanOrEqual(8);
      await testInfo.attach('Visible day rows', { body: String(rows), contentType: 'text/plain' });
      if (width === 320) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      for (const date of ['2024-02-28', '2024-02-29', '2024-12-31']) {
        await chooser.selectOption(String(Number(date.slice(5, 7))));
        const button = page.locator(`[data-month-date="${date}"]`);
        const box = await button.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await button.tap();
        await expect(page).toHaveURL(url => url.searchParams.get('day') === date);
        await expect(page.locator('[role="gridcell"][aria-selected="true"]')).toHaveAttribute('data-date', date);
        await expect(page.getByLabel('Find a date')).toHaveValue(date);
        await page.getByRole('button', { name: 'Close', exact: true }).tap();
        await expect(page.locator(`[data-date="${date}"]`)).toBeFocused();
        await expect(page.locator(`[data-date="${date}"]`)).toBeInViewport();
      }
    });

    test('keeps an exact date, table preference, score and focus through Day', async ({ page, request }, testInfo) => {
      expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
      await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.goto('/pixels?year=2026');
      if (width === 320) {
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        await expect(page.locator('.year-scroll')).toBeVisible();
        expect((await page.locator('.year-scroll').boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.getByRole('button', { name: 'View as table' }).tap();
      await page.getByRole('radio', { name: 'By app' }).tap();

      const input = page.getByLabel('Find a date');
      const show = page.getByRole('button', { name: 'Show day' });
      for (const control of [input, show]) {
        const rect = await control.boundingBox();
        expect(rect?.height).toBeGreaterThanOrEqual(44);
        expect(rect?.width).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await testInfo.attach('Year date finder', { body: await page.screenshot(), contentType: 'image/png' });

      await input.fill('');
      await show.tap();
      await expect(page).toHaveURL(/\/pixels\?year=2026(?:&day=\d{4}-\d{2}-\d{2})?$/);
      await expect(input).toBeFocused();

      for (const date of ['2024-02-29', '2026-10-29', '2026-08-15']) {
        const year = date.slice(0, 4);
        await input.fill(date);
        await show.tap();
        await expect(page).toHaveURL(url => url.pathname === '/pixels'
          && url.searchParams.get('year') === year && url.searchParams.get('day') === date);
        const detail = page.locator('.day-detail');
        const open = page.getByRole('link', { name: 'Open this day' });
        await expect(detail).toHaveAttribute('data-score-vector', new RegExp(date));
        const vector = await detail.getAttribute('data-score-vector');
        const selected = page.locator(`button[data-table-date="${date}"]`);
        await expect(selected).toHaveAttribute('aria-current', 'true');
        await open.tap();
        await expect(page).toHaveURL(url => url.pathname === '/pixels/day'
          && url.searchParams.get('date') === date && url.searchParams.get('from') === 'year'
          && url.searchParams.get('year') === year);
        await expect(detail).toHaveAttribute('data-score-vector', vector!);
        if (date === '2024-02-29') await page.reload();
        await page.getByRole('link', { name: `Back to ${year}` }).tap();
        await expect(page).toHaveURL(url => url.pathname === '/pixels'
          && url.searchParams.get('year') === year && url.searchParams.get('day') === date);
        await expect(open).toBeFocused();
        await expect(input).toHaveValue(date);
        await expect(selected).toHaveAttribute('aria-current', 'true');
        await expect(page.getByRole('radio', { name: 'By app' })).toHaveAttribute('aria-checked', 'true');
        await expect(detail).toHaveAttribute('data-score-vector', vector!);
        await page.getByRole('button', { name: 'Close', exact: true }).tap();
        await expect(detail).toHaveCount(0);
      }
    });
  });
}
