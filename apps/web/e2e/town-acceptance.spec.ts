import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type TestInfo } from '../../../tests/e2e/fixtures';

const FOREIGN_HABIT = "Other's habit";
const PENDING = 'Now 3× a week · changes to 4× a week from Mon 2 Nov';

function parseSrgb(color: string): { rgb: number[]; alpha: number } | null {
  const rgb = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (rgb) return { rgb: [1, 2, 3].map(index => Number(rgb[index]) / 255), alpha: Number(rgb[4] ?? '1') };
  const srgb = color.match(/color\(\s*srgb\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+))?\s*\)/i);
  if (srgb) return { rgb: [1, 2, 3].map(index => Number(srgb[index])), alpha: Number(srgb[4] ?? '1') };
  return null;
}

function contrastRatio(foreground: string, background: string): number {
  const channel = (color: string) => {
    const parsed = parseSrgb(color);
    if (!parsed) throw new Error(color);
    return parsed.rgb;
  };
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb: number[]) => 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
  const [lighter, darker] = [luminance(channel(foreground)), luminance(channel(background))].sort((left, right) => right - left);
  return (lighter + 0.05) / (darker + 0.05);
}

async function paint(page: Page, width: number, height: number, theme: 'light' | 'dark'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
}

async function expectContrast(control: Locator): Promise<void> {
  const colors = await control.evaluate(element => {
    const color = getComputedStyle(element).color;
    let node: HTMLElement | null = element;
    let background = 'rgba(0, 0, 0, 0)';
    while (node) {
      const value = getComputedStyle(node).backgroundColor;
      const rgb = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      const srgb = value.match(/color\(\s*srgb\s+[0-9.]+\s+[0-9.]+\s+[0-9.]+(?:\s*\/\s*([0-9.]+))?\s*\)/i);
      const alpha = rgb ? Number(rgb[4] ?? '1') : srgb ? Number(srgb[1] ?? '1') : 0;
      if ((rgb || srgb) && alpha > 0.9) {
        background = value;
        break;
      }
      node = node.parentElement;
    }
    return { color, background };
  });
  expect(contrastRatio(colors.color, colors.background), `${colors.color} on ${colors.background}`).toBeGreaterThanOrEqual(3);
}

/** History marks paint with currentColor. A filled mark's own background is the shape, so compare that paint with the surface behind the mark. */
async function expectMarkContrast(mark: Locator): Promise<void> {
  const colors = await mark.evaluate(element => {
    const style = getComputedStyle(element);
    const opaque = (value: string) => {
      const rgb = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      const srgb = value.match(/color\(\s*srgb\s+[0-9.]+\s+[0-9.]+\s+[0-9.]+(?:\s*\/\s*([0-9.]+))?\s*\)/i);
      const alpha = rgb ? Number(rgb[4] ?? '1') : srgb ? Number(srgb[1] ?? '1') : 0;
      return !!(rgb || srgb) && alpha > 0.9;
    };
    const shape = opaque(style.backgroundColor) ? style.backgroundColor : style.color;
    let node = element.parentElement;
    let surface = 'rgba(0, 0, 0, 0)';
    while (node) {
      const value = getComputedStyle(node).backgroundColor;
      if (opaque(value)) {
        surface = value;
        break;
      }
      node = node.parentElement;
    }
    return { shape, surface };
  });
  expect(contrastRatio(colors.shape, colors.surface), `${colors.shape} on ${colors.surface}`).toBeGreaterThanOrEqual(3);
}

async function expectNoSideScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
}

async function expectTownAxe(page: Page): Promise<void> {
  const scan = await new AxeBuilder({ page }).include('app-town').analyze();
  expect(scan.violations.filter(item => item.impact === 'moderate' || item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
}

test.describe('Integrated Town acceptance', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('F0 founds one habit, undoes it, and does not invent leap-day history', async ({ page }, info) => {
    test.setTimeout(90_000);
    expect((await page.request.post('/e2e/reset?seed=town-empty')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 1280, 800, 'light');
    await page.goto('/town');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('heading', { level: 1, name: 'Terraria-on-Sea' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Found Terraria-on-Sea' })).toBeVisible();
    const today = page.locator('app-town-today');
    await expect(today).toContainText(/Media (·|unavailable)/);
    await expect(today).toContainText(/Travel (·|unavailable)/);
    await expect(today).toContainText('Finance vault locked');
    await expect(today.getByRole('button', { name: /Check in .+/ })).toHaveCount(0);
    expect(await page.content()).not.toContain(FOREIGN_HABIT);

    const hrefs = await page.getByRole('list', { name: 'Town buildings' }).getByRole('link').evaluateAll(nodes => nodes.map(node => node.getAttribute('href') ?? ''));
    expect(hrefs.length).toBeGreaterThan(5);
    for (const href of hrefs) {
      expect(href.startsWith('/'), href).toBeTruthy();
      expect(href).not.toContain('/town/world');
    }

    await page.getByText('Habit ideas', { exact: true }).focus();
    await page.keyboard.press('Enter');
    const chip = page.getByRole('button', { name: 'Read 20 pages' });
    await chip.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#habit-name')).toHaveValue('Read 20 pages');
    // An unfounded town is level 1, so lots 1 and 2 are both empty. The chosen-lot sentence is the one-empty-lot path.
    const lot = page.locator('#habit-lot');
    await expect(lot.locator('option')).toHaveText(['Lot 1 · left end', 'Lot 2 · left']);
    await expect(page.locator('#habit-lot-chosen')).toHaveCount(0);
    const radio = page.locator('app-habit-dialog input[type="radio"]').first();
    expect((await radio.boundingBox())?.width).toBeLessThan(40);
    expect((await page.locator('app-habit-dialog label.card').first().boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: 'Save' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeHidden();

    const check = today.getByRole('button', { name: /Read 20 pages/ });
    await expect(check).toHaveAccessibleName('Check in Read 20 pages');
    const box = await check.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await expectContrast(check);
    await check.focus();
    await page.keyboard.press('Enter');
    await expect(check).toHaveAccessibleName('Undo Read 20 pages');
    await expectContrast(check);
    await page.keyboard.press('Enter');
    await expect(check).toHaveAccessibleName('Check in Read 20 pages');
    await expect(today.locator('[aria-live="polite"]')).toContainText('Read 20 pages undone.');

    const library = page.getByRole('list', { name: 'Town buildings' }).getByRole('link', { name: /^Library/ });
    await library.focus();
    await page.keyboard.press('Enter');
    const room = page.locator('app-town-library-room');
    await expect(room.getByRole('heading', { name: 'Reading Hall', level: 1 })).toBeVisible();
    await expect(room.getByRole('link', { name: 'Open Media Now' })).toBeVisible();
    await expect(room.getByRole('link', { name: 'Open study' })).toBeVisible();
    await page.goBack();
    await expect(library).toBeFocused();

    await page.goto('/town?visit=2024-02-29&from=year&year=2024');
    await expect(page.locator('[data-visit-sentence]')).toContainText('Nothing recorded on 2024-02-29. That does not describe the day.');
    await expect(page.locator('[data-layout-note]')).toContainText('not reconstructed');
    await expect(page.locator('[data-activity="shown"]')).not.toContainText(FOREIGN_HABIT);
    expect(await page.content()).not.toContain(FOREIGN_HABIT);

    await page.evaluate(() => localStorage.removeItem('town.seen.v1.1'));
    await page.goto('/town');
    await expect(page.getByRole('heading', { level: 1, name: 'Terraria-on-Sea' })).toBeVisible();
    await expect(today.getByRole('button', { name: /Read 20 pages/ })).toHaveAccessibleName('Check in Read 20 pages');
    const progress = page.locator('app-town progress');
    await expect(progress).toBeVisible();
    expect((await progress.boundingBox())?.height).toBeGreaterThanOrEqual(8);
    expect(await page.locator('app-town').evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.effect?.getTiming().iterations === Infinity).length)).toBe(0);
    await expectNoSideScroll(page);
    await expectTownAxe(page);
    await info.attach('qa02-f0-1280-light', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test('F1 names daily, weekly, rest, Media, and Travel without mixing their dates', async ({ page }, info) => {
    expect((await page.request.post('/e2e/reset?seed=town')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    for (const [width, height, theme] of [[1280, 800, 'light'], [390, 844, 'dark']] as const) {
      await paint(page, width, height, theme);
      await page.goto('/town');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      if (width === 390) await page.getByRole('button', { name: /^Today/ }).click();
      const today = page.locator('app-town-today');
      await expect(today.getByText('Read 20 pages', { exact: true })).toBeVisible();
      await expect(today.getByText(/\d-day streak/)).toBeVisible();
      await expect(today.getByText('Walk 30 minutes', { exact: true })).toBeVisible();
      await expect(today.getByText('2/3 this week')).toBeVisible();
      await expect(today.getByText(/rest day/i)).toBeVisible();
      await expect(today).toContainText(/Media · \+\d+\/\d+ XP today|Media unavailable/);
      await expect(today).toContainText(/Travel · \+\d+\/\d+ XP today|Travel unavailable/);
      await expect(today).not.toContainText('Auto ·');
      const walkRow = today.locator('.habits .row').nth(1);
      expect(await walkRow.evaluate(element => getComputedStyle(element).borderTopWidth)).toBe('1px');
      expect(await page.content()).not.toContain(FOREIGN_HABIT);
      await expectNoSideScroll(page);
    }
    await info.attach('qa02-f1-390-night', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test('TQA3 history, lots, and dialogs hold contrast, focus, and 320px text', async ({ page }, info) => {
    test.setTimeout(120_000);
    expect((await page.request.post('/e2e/reset?seed=town')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 1280, 800, 'light');
    await page.goto('/town');
    const name = page.getByRole('list', { name: 'Town buildings' }).getByRole('button', { name: /Read 20 pages/ }).locator('.name');
    const clamp = await name.evaluate(element => ({
      whiteSpace: getComputedStyle(element).whiteSpace,
      clamp: getComputedStyle(element).getPropertyValue('-webkit-line-clamp'),
    }));
    expect(clamp).toEqual({ whiteSpace: 'normal', clamp: '2' });
    const desktopToast = await page.locator('.toast-host').evaluate(element => {
      const box = element.getBoundingClientRect();
      return { top: box.top, fromBottom: window.innerHeight - box.bottom };
    });
    expect(desktopToast.top).toBeGreaterThanOrEqual(56);
    expect(desktopToast.fromBottom).toBeGreaterThan(24);

    const history = page.getByRole('button', { name: 'History' });
    await history.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Read 20 pages' })).toBeVisible();
    const caption = dialog.locator('caption').first();
    await expect(caption).toHaveText('Last 8 weeks');
    expect(['start', 'left']).toContain(await caption.evaluate(element => getComputedStyle(element).textAlign));
    for (const kind of ['done', 'rest', 'miss', 'pending', 'empty']) {
      await expectMarkContrast(dialog.locator(`.legend .mark[data-kind="${kind}"]`));
    }
    await page.keyboard.press('Escape');
    await expect(history).toBeFocused();

    await page.getByRole('button', { name: '+ New habit' }).click();
    await expect(page.locator('#habit-lot')).toHaveCount(0);
    await expect(page.locator('#habit-lot-chosen')).toHaveText('Lot 3 · middle left');
    const count = page.locator('#habit-count');
    expect(await count.evaluate(element => parseFloat(getComputedStyle(element).marginTop))).toBeGreaterThanOrEqual(4);
    await expect(count).toHaveCSS('text-align', 'right');
    await page.keyboard.press('Escape');

    await page.getByRole('list', { name: 'Town buildings' }).getByRole('button', { name: /Walk 30 minutes/ }).click();
    await page.locator('app-town-exterior').getByRole('button', { name: 'Edit habit' }).click();
    await page.locator('#habit-cadence').selectOption('4');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByRole('list', { name: 'Town buildings' }).getByRole('button', { name: /Walk 30 minutes/ }).click();
    await page.locator('app-town-exterior').getByRole('button', { name: 'Edit habit' }).click();
    await expect(page.getByText(PENDING)).toBeVisible();
    const archive = page.getByRole('button', { name: 'Archive habit' });
    await expect(archive).toHaveClass(/ui-btn--danger-ghost/);
    await page.keyboard.press('Escape');
    await expect(page.locator('app-town-exterior').getByRole('button', { name: 'Edit habit' })).toBeFocused();

    await paint(page, 320, 844, 'light');
    await page.goto('/town');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.getByRole('button', { name: /^Today/ }).click();
    const narrowHistory = page.getByRole('button', { name: 'History' });
    const narrowBox = await narrowHistory.boundingBox();
    expect(narrowBox?.width).toBeGreaterThanOrEqual(44);
    expect(narrowBox?.height).toBeGreaterThanOrEqual(44);
    await narrowHistory.click();
    await expect(page.getByRole('dialog').locator('caption').first()).toHaveText('Last 8 weeks');
    await expectNoSideScroll(page);
    await expectTownAxe(page);
    await info.attach('qa02-tqa3-320-200', { body: await page.screenshot(), contentType: 'image/png' });
  });
});

test.describe('Integrated Town acceptance by touch', () => {
  test.use({ timezoneId: 'America/Los_Angeles', hasTouch: true });

  test('F0 and a failed history stay usable at 390 night', async ({ page }, info) => {
    test.setTimeout(90_000);
    expect((await page.request.post('/e2e/reset?seed=town-empty')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
    await paint(page, 390, 844, 'dark');
    await page.goto('/town');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('app-town')).toBeVisible();
    await expect.poll(async () => page.locator('.toast-host').evaluate(element => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(52);
    await expect.poll(async () => page.locator('.toast-host').evaluate(element => window.innerHeight - element.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(72);
    await page.getByRole('button', { name: /^Today/ }).tap();
    await page.getByRole('button', { name: 'Choose a first habit' }).tap();
    await page.locator('#habit-name').fill('Read 20 pages');
    const card = page.locator('app-habit-dialog label.card').first();
    expect((await card.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect((await card.locator('input').boundingBox())?.width).toBeLessThan(40);
    await page.getByRole('button', { name: 'Save' }).tap();
    const check = page.locator('app-town-today').getByRole('button', { name: /Read 20 pages/ });
    await expect(check).toHaveAccessibleName('Check in Read 20 pages');
    await check.tap();
    await expect(check).toHaveAttribute('aria-pressed', 'true');
    await expectContrast(check);
    await check.tap();
    await expect(check).toHaveAccessibleName('Check in Read 20 pages');
    expect(await page.content()).not.toContain(FOREIGN_HABIT);
    await expectNoSideScroll(page);
    await info.attach('qa02-f0-390-night', { body: await page.screenshot(), contentType: 'image/png' });

    expect((await page.request.post('/e2e/reset?seed=town')).ok()).toBeTruthy();
    await page.route(/\/api\/town\/habits\/\d+\/checkins/, route => {
      if (route.request().method() !== 'GET') return route.continue();
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ detail: 'unavailable' }) });
    });
    await page.goto('/town');
    await page.getByRole('button', { name: /^Today/ }).tap();
    await page.getByRole('button', { name: 'History' }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText("Couldn't load history.")).toHaveCount(2);
    const yesterday = dialog.getByRole('button', { name: 'Mark yesterday' });
    await expect(yesterday).not.toHaveCount(0);
    for (const mark of await yesterday.all()) await expect(mark).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('.toast.error')).toHaveCount(0);
    const library = page.getByRole('list', { name: 'Town buildings' }).getByRole('link', { name: /^Library/ });
    await expect(library).toHaveAttribute('href', /\/town\/library/);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'History' })).toHaveCount(0);
    await library.tap();
    await expect(page.getByRole('heading', { name: 'Reading Hall', level: 1 })).toBeVisible();
    await expectNoSideScroll(page);
  });
});
