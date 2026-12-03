import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '../../../tests/e2e/fixtures';
import { addItem, expectCleanMediaPage, expectSectionHeading, savedItem, watchMediaConsole } from './media-test';

test.use({ reducedMotion: 'reduce' });

async function seedTown(page: Page, request: Parameters<typeof addItem>[0]) {
  expect((await request.post('/e2e/reset?seed=town')).ok()).toBeTruthy();
  return addItem(request, { kind: 'game', title: 'Paper Cartridge', status: 'want' });
}

function mediaWrites(page: Page) {
  const writes: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'GET') return;
    const path = new URL(req.url()).pathname;
    if (path.startsWith('/media')) writes.push(`${req.method()} ${path}`);
  });
  return writes;
}

function townOpens(page: Page) {
  const games: string[] = [];
  page.on('request', (req) => {
    if (req.method() !== 'POST') return;
    const path = new URL(req.url()).pathname;
    if (path !== '/api/town/minigames/runs') return;
    const body = req.postDataJSON() as { game_id?: string } | null;
    if (body?.game_id) games.push(body.game_id);
  });
  return games;
}

async function activate(control: Locator, pointer: 'keyboard' | 'touch') {
  await control.scrollIntoViewIfNeeded();
  if (pointer === 'touch') {
    await control.tap();
    return;
  }
  await control.focus();
  await control.press('Enter');
}

async function expectTarget(control: Locator, height: number) {
  const bounds = await control.boundingBox();
  expect(bounds).toBeTruthy();
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeLessThan(height);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height + 1);
  expect(Math.min(bounds!.width, bounds!.height)).toBeGreaterThanOrEqual(44);
}

async function openArcade(page: Page, pointer: 'keyboard' | 'touch') {
  await page.goto('/town');
  await expect(page.getByRole('heading', { level: 1, name: 'Terraria-on-Sea' })).toBeVisible();
  const arcade = page.getByRole('list', { name: 'Town buildings' }).getByRole('link', { name: /^Arcade/ });
  await activate(arcade, pointer);
  await expect(page).toHaveURL(/\/media\/library\?/);
  await expect(page).toHaveURL(/kind=game/);
  await expect(page).toHaveURL(/entry=play/);
  await expectSectionHeading(page, 'Arcade');
}

for (const [width, height, theme, pointer] of [
  [390, 844, 'light', 'keyboard'],
  [390, 844, 'dark', 'touch'],
  [1280, 800, 'light', 'touch'],
  [1280, 800, 'dark', 'keyboard'],
] as const) {
  test.describe(`arcade entry at ${width} ${theme} ${pointer}`, () => {
    test.use({ viewport: { width, height }, hasTouch: pointer === 'touch' });

    test('opens play from Town and saved games from Media', async ({ page, request }, info) => {
      test.setTimeout(90_000);
      const violations: string[] = [];
      watchMediaConsole(page, violations);
      const writes = mediaWrites(page);
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const saved = await seedTown(page, request);
      await openArcade(page, pointer);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('media-arcade-tables')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Play tables', exact: true })).toHaveCount(0);
      const memory = page.getByRole('link', { name: 'Memory Shelves', exact: true });
      const rhythm = page.getByRole('link', { name: 'Harbor Rhythm', exact: true });
      const tracked = page.getByRole('link', { name: 'Tracked games', exact: true });
      const backTown = page.getByRole('link', { name: 'Back to Town', exact: true });
      await expectTarget(memory, height);
      await expectTarget(rhythm, height);
      await expectTarget(tracked, height);
      await expectTarget(backTown, height);
      await expect.poll(() => page.locator('media-arcade-launch').evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);

      await activate(tracked, pointer);
      await expect(page).toHaveURL(/\/media\/library\?kind=game$/);
      await expectSectionHeading(page, 'Games');
      await expect(page.locator('media-arcade-tables, media-arcade-launch')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Play tables', exact: true })).toHaveCount(0);
      const cartridge = page.getByRole('link', { name: 'Paper Cartridge', exact: true });
      await expect(cartridge).toBeVisible();
      await expectTarget(cartridge, height);
      await expect(page.locator('article[data-game]')).toHaveAttribute('data-opened', 'false');
      expect((await savedItem(request, saved.id)).status).toBe('want');
      expect((await savedItem(request, saved.id)).progress_value ?? null).toBeNull();
      expect(writes).toEqual([]);
      const scan = await new AxeBuilder({ page }).include('main').analyze();
      expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
      await expectCleanMediaPage(page, violations);
      const shot = info.outputPath(`arcade-entry-${width}-${theme}-${pointer}.png`);
      await page.screenshot({ path: shot, fullPage: true });
      await info.attach(`arcade-entry-${width}-${theme}-${pointer}`, { path: shot, contentType: 'image/png' });
      await page.goBack();
      await expect(page).toHaveURL(/entry=play/);
      await expect(memory).toBeVisible();
      await activate(backTown, pointer);
      await expect(page).toHaveURL(/\/town\/?$/);
    });
  });
}

test('enlarged text keeps both games inside a narrow arcade', async ({ page, request }) => {
  await seedTown(page, request);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/media/library?kind=game&entry=play');
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
  await expect(page.getByRole('link', { name: 'Memory Shelves', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Harbor Rhythm', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  await page.goto('/media/library?kind=game');
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
  await expect(page.getByRole('link', { name: 'Paper Cartridge', exact: true })).toBeVisible();
  await expect(page.locator('media-arcade-tables')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});

for (const [width, height, theme, pointer] of [
  [390, 844, 'light', 'keyboard'],
  [1280, 800, 'dark', 'touch'],
] as const) {
  test.describe(`shared play at ${width} ${theme} ${pointer}`, () => {
    test.use({ viewport: { width, height }, hasTouch: pointer === 'touch' });

    test('pauses, resumes, and exits both games without a Media row', async ({ page, request }) => {
      test.setTimeout(90_000);
      const writes = mediaWrites(page);
      const opens = townOpens(page);
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const saved = await seedTown(page, request);
      await openArcade(page, pointer);

      await activate(page.getByRole('link', { name: 'Memory Shelves', exact: true }), pointer);
      await expect(page).toHaveURL(/\/town\/memory\?from=arcade$/);
      const memory = page.locator('app-memory-shelves');
      const memoryHelp = memory.locator('details summary');
      await expect(memory.getByText('grants 5 Stamps')).toBeHidden();
      await activate(memoryHelp, pointer);
      await expect(memory.getByText('grants 5 Stamps')).toBeVisible();
      await activate(memoryHelp, pointer);
      await activate(memory.getByRole('button', { name: 'Play Memory Shelves', exact: true }), pointer);
      await expect(memory.getByRole('status')).toHaveText('0 moves.');
      await activate(memory.getByRole('button', { name: 'Pause', exact: true }), pointer);
      await expect(memory.getByRole('status')).toHaveText('Paused. 0 moves.');
      await activate(memory.getByRole('button', { name: 'Resume', exact: true }), pointer);
      await expect(memory.getByRole('status')).toHaveText('0 moves.');
      await activate(memory.getByRole('link', { name: 'Back to Arcade', exact: true }), pointer);
      await expect(page).toHaveURL(/entry=play/);
      await activate(page.getByRole('link', { name: 'Memory Shelves', exact: true }), pointer);
      await expect(memory.getByRole('status')).toHaveText('0 moves.');

      await activate(memory.getByRole('link', { name: 'Back to Arcade', exact: true }), pointer);
      await activate(page.getByRole('link', { name: 'Harbor Rhythm', exact: true }), pointer);
      await expect(page).toHaveURL(/\/town\/rhythm\?from=arcade$/);
      const rhythm = page.locator('app-harbor-rhythm');
      const rhythmHelp = rhythm.locator('details summary');
      await expect(rhythm.getByText('grants 5 Stamps')).toBeHidden();
      await activate(rhythmHelp, pointer);
      await expect(rhythm.getByText('grants 5 Stamps')).toBeVisible();
      await activate(rhythmHelp, pointer);
      await activate(rhythm.getByRole('button', { name: 'Play untimed sequence', exact: true }), pointer);
      await expect(rhythm.getByRole('status')).toHaveText('0 of 16. Next Bell. Accuracy not scored yet.');
      if (pointer === 'touch') await rhythm.getByRole('button', { name: 'Pause', exact: true }).tap();
      else await page.keyboard.press('p');
      await expect(rhythm.getByRole('status')).toHaveText('Paused. 0 of 16. Next Bell. Accuracy not scored yet.');
      if (pointer === 'touch') await rhythm.getByRole('button', { name: 'Resume', exact: true }).tap();
      else await page.keyboard.press('p');
      await expect(rhythm.getByRole('status')).toHaveText('0 of 16. Next Bell. Accuracy not scored yet.');
      const rhythmStatus = await rhythm.getByRole('status').innerText();
      await activate(rhythm.getByRole('link', { name: 'Back to Arcade', exact: true }), pointer);

      await page.goto('/media/library?kind=artist');
      await activate(page.getByRole('link', { name: 'Harbor Rhythm', exact: true }), pointer);
      await expect(page).toHaveURL(/\/town\/rhythm\?from=music/);
      await expect(page.locator('app-harbor-rhythm').getByRole('status')).toHaveText(rhythmStatus);
      await expect(page.getByRole('link', { name: 'Back to Music', exact: true })).toBeVisible();
      await activate(page.getByRole('link', { name: 'Back to Music', exact: true }), pointer);
      await expect(page).toHaveURL(/\/media\/library\?kind=artist/);

      const keys = await page.evaluate(() => Object.keys(sessionStorage));
      expect(keys.some(key => key.startsWith('town.memory-shelves.v1.'))).toBe(true);
      expect(keys.some(key => key.startsWith('town.harbor-rhythm.v1.'))).toBe(true);
      expect(keys.some(key => key.startsWith('media-arcade-play:'))).toBe(false);
      expect(opens).toEqual(['memory-shelves', 'harbor-rhythm']);
      expect(writes).toEqual([]);
      expect((await savedItem(request, saved.id)).status).toBe('want');
      const listed = await (await request.get('/media/api/library?kind=game')).json();
      expect(listed.total).toBe(1);
    });
  });
}
