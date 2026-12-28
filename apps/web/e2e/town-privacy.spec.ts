import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type TestInfo } from '../../../tests/e2e/fixtures';

const FOREIGN_HABIT = "Other's habit";

async function townXp(page: Page): Promise<number> {
  const response = await page.request.get('/api/town?tz=America%2FLos_Angeles');
  expect(response.ok()).toBeTruthy();
  const body = await response.json() as { town: { xp: number } };
  return body.town.xp;
}

async function atLeast44(control: Locator): Promise<void> {
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
}

async function activate(control: Locator, touch: boolean): Promise<void> {
  await atLeast44(control);
  if (touch) await control.tap();
  else {
    await control.focus();
    await control.page().keyboard.press('Enter');
  }
}

test.describe('QA-03 exterior privacy', () => {
  test.beforeEach(async ({ page, request }) => {
    expect((await request.post('/e2e/reset?seed=town')).ok()).toBeTruthy();
    await page.clock.setFixedTime(new Date('2026-10-29T19:00:00Z'));
  });

  for (const width of [390, 1280] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test.describe(`${width} ${theme}`, () => {
        test.use({
          timezoneId: 'America/Los_Angeles',
          viewport: { width, height: width === 390 ? 844 : 800 },
          hasTouch: width === 390,
        });

        test('keeps the isometric list, health entrances, and XP', async ({ page }, info: TestInfo) => {
          test.setTimeout(120_000);
          const touch = width === 390;
          const writes: string[] = [];
          page.on('request', request => {
            const url = new URL(request.url());
            if (request.method() !== 'GET' && url.pathname.startsWith('/api/town')) {
              writes.push(`${request.method()} ${url.pathname}`);
            }
          });
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.addInitScript(choice => localStorage.setItem('suite-theme', choice), theme);
          await page.goto('/town');
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          const town = page.locator('app-town');
          await expect(town.locator('app-town-lot')).toHaveCount(0);
          const exterior = page.getByRole('group', { name: 'Town exterior' });
          await expect(exterior).toBeVisible();
          await expect(exterior).toHaveAttribute('data-motion', 'reduce');
          await expect(town.locator('svg.coast')).toBeVisible();
          const list = page.getByRole('list', { name: 'Town buildings' });
          await expect(list.getByRole('listitem')).toHaveCount(16);
          expect(await list.evaluate(node => getComputedStyle(node).display)).toBe('grid');
          expect(await list.evaluate(node => getComputedStyle(node).gridTemplateColumns)).not.toBe('none');
          const tracks = (await town.locator('.town-layout').evaluate(node => getComputedStyle(node).gridTemplateColumns))
            .split(' ').filter(Boolean);
          expect(tracks.length).toBe(width === 1280 ? 2 : 1);
          const xp = await townXp(page);
          const clinic = list.getByRole('link', { name: /^Clinic/ });
          const gym = list.getByRole('link', { name: /^Gym/ });
          await expect(clinic).toHaveAttribute('href', '/town/clinic');
          await expect(gym).toHaveAttribute('href', '/town/gym');
          for (const entrance of [clinic, gym]) await atLeast44(entrance);

          const empty = list.getByRole('button', { name: /Empty lot/ }).first();
          await activate(empty, touch);
          const inspector = page.locator('app-town-exterior [data-inspector]');
          await expect(inspector).toHaveAttribute('data-inspector', 'empty');
          await expect(inspector).toContainText('This lot is ready for a habit.');
          const build = inspector.getByRole('button', { name: 'Build here' });
          await activate(build, touch);
          const dialog = page.getByRole('dialog', { name: 'New habit' });
          await expect(dialog).toBeVisible();
          await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(dialog).toHaveCount(0);
          if (!touch) await expect(build).toBeFocused();

          if (!touch) {
            const controls = list.locator('a, button');
            await controls.first().focus();
            const count = await controls.count();
            expect(count).toBe(16);
            for (let index = 0; index < count; index += 1) {
              await expect(controls.nth(index)).toBeFocused();
              await page.keyboard.press('Tab');
            }
          }

          expect(await page.content()).not.toContain(FOREIGN_HABIT);
          const scan = await new AxeBuilder({ page }).include('app-town').analyze();
          expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
          await info.attach(`qa03-lots2-${width}-${theme}`, {
            body: await page.screenshot(),
            contentType: 'image/png',
          });

          const treasury = list.getByRole('link', { name: /Treasury/ });
          await expect(treasury).toContainText('Finance vault locked');
          await expect(town.locator('app-town-lot')).toHaveCount(0);
          await expect(clinic).toHaveAttribute('href', '/town/clinic');
          await expect(gym).toHaveAttribute('href', '/town/gym');
          expect(await page.content()).not.toContain(FOREIGN_HABIT);
          expect(await townXp(page)).toBe(xp);
          expect(writes).toEqual([]);

          await activate(clinic, touch);
          await expect(page).toHaveURL(/\/town\/clinic$/);
          const room = page.locator('app-health-room');
          await expect(room).toBeVisible();
          await expect(room).not.toContainText(FOREIGN_HABIT);
          expect(writes).toEqual([]);
        });
      });
    }
  }
});
