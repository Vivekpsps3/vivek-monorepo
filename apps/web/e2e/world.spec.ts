import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '../../../tests/e2e/fixtures';

test.describe('Town landmarks', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test.beforeEach(async ({ request }) => {
    expect((await request.post('/e2e/reset?seed=pixels')).ok()).toBeTruthy();
  });

  for (const width of [390, 1280]) {
    for (const theme of ['light', 'dark'] as const) {
      for (const state of ['loading', 'ready', 'error'] as const) {
        test(`Town ${state} at ${width} ${theme}`, async ({ page }) => {
          await showShell(page, width, theme);
          if (state === 'loading') await holdGets(page, '/api/town');
          if (state === 'error') await failGets(page, '/api/town');
          try {
            await keyboardOpenApp(page, 'Town', width);
            const heading = page.getByRole('main').getByRole('heading', { level: 1 });
            if (state === 'ready') {
              const body = await (await page.request.get('/api/town?tz=America%2FLos_Angeles')).json();
              await expect(heading).toHaveText(body.town.name);
              await expect(page.getByRole('link', { name: 'Keepsake shelf' })).toBeVisible();
            } else {
              await expect(heading).toHaveText('Town');
              if (state === 'loading') await expect(page.getByRole('status', { name: 'Loading Town' })).toBeVisible();
              else await expect(page.getByText("Couldn't load your town.")).toBeVisible();
            }
            await expect(heading).toBeFocused();
            await expectPageLandmarks(page, state === 'ready' ? await townName(page) : 'Town');
            if (state === 'ready') await holdFocus(page.getByRole('link', { name: 'Keepsake shelf' }));
            else if (state === 'error') await holdFocus(page.getByRole('button', { name: 'Retry' }));
            else await holdFocus(heading);
            if (state === 'ready' && width === 1280 && theme === 'light') await keepDialogFocus(page);
          } finally {
            await releaseHeld(page);
          }
        });

      }
    }
  }
});

function studySave(page: Page, study: Locator): Locator {
  return page.getByRole('navigation', { name: 'Editing' }).getByRole('button', { name: 'Save', exact: true })
    .or(study.getByRole('button', { name: 'Save', exact: true }));
}

async function showShell(page: Page, width: number, theme: 'light' | 'dark'): Promise<void> {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
  await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
  await page.goto('/pixels?year=2026');
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.getByRole('heading', { level: 1, name: 'Pixels' })).toBeVisible();
}

async function keyboardOpenApp(page: Page, name: string, width: number): Promise<void> {
  if (width <= 640) {
    const toggle = page.locator('.app-switcher__toggle');
    await toggle.focus();
    await page.keyboard.press('Enter');
    const menu = page.locator('#app-switcher-menu');
    await expect(menu).toBeVisible();
    const link = menu.getByRole('group', { name: 'App home pages' }).getByRole('link', { name, exact: true });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(menu).toBeHidden();
    return;
  }
  const link = page.locator('nav.app-switcher__bar').getByRole('link', { name, exact: true });
  await link.focus();
  await page.keyboard.press('Enter');
}

async function townName(page: Page): Promise<string> {
  const body = await (await page.request.get('/api/town?tz=America%2FLos_Angeles')).json();
  return body.town.name as string;
}

async function expectPageLandmarks(page: Page, heading: string): Promise<void> {
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.locator('header.suite-header')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(heading);
  const scan = await new AxeBuilder({ page }).analyze();
  const landmark = scan.violations.filter(item =>
    item.id.startsWith('landmark-') || item.id === 'region' || item.id === 'page-has-heading-one');
  expect(landmark).toEqual([]);
}

async function holdFocus(locator: Locator): Promise<void> {
  await locator.focus();
  await expect(locator).toBeFocused();
  await locator.page().waitForTimeout(500);
  await expect(locator).toBeFocused();
  await expect(locator).not.toHaveAttribute('id', 'workspace-content');
}

async function keepDialogFocus(page: Page): Promise<void> {
  const opener = page.getByRole('button', { name: /Choose a first habit|New habit/ }).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  const field = page.getByRole('textbox', { name: 'Name' });
  await expect(field).toBeFocused();
  await page.waitForTimeout(500);
  await expect(field).toBeFocused();
}

const held: WeakMap<Page, Array<() => void>> = new WeakMap();

async function holdGets(page: Page, pathname: string): Promise<void> {
  let release = (): void => undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  held.set(page, [...(held.get(page) ?? []), release]);
  await page.route(url => new URL(url).pathname === pathname, async route => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    await gate;
    if (!route.request().url()) return;
    await route.continue().catch(() => undefined);
  });
}

async function failGets(page: Page, pathname: string): Promise<void> {
  await page.route(url => new URL(url).pathname === pathname, async route => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
  });
}

async function releaseHeld(page: Page): Promise<void> {
  for (const release of held.get(page) ?? []) release();
  held.delete(page);
}

test('study learning saves and undo retracts the dated annotation', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels')).ok()).toBeTruthy();
  const town = await (await request.get('/api/town?tz=America/Los_Angeles')).json() as { town: { today: string } };
  const today = town.town.today;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await page.goto('/town/library/study');
  await expect(page).toHaveURL(/\/town\/library\/study$/);
  await page.getByRole('button', { name: 'Add a concept', exact: true }).click();
  const study = page.locator('app-library-study');
  await study.getByLabel('Name', { exact: true }).fill('A tide worth remembering');
  await study.getByLabel('Note', { exact: true }).fill('A learning note saved through the real source.');
  await study.locator('#concept-understood').fill(today);
  await studySave(page, study).click();
  await expect(study.locator('form')).toHaveCount(0);
  await study.getByRole('tab', { name: 'Understood', exact: true }).click();
  const created = study.locator('article').filter({ has: page.getByRole('heading', { name: 'A tide worth remembering', exact: true }) });
  await expect(created).toBeVisible();
  const conceptDomId = await created.getAttribute('id');
  expect(conceptDomId).toMatch(/^concept-\d+$/);
  const conceptId = conceptDomId!.slice('concept-'.length);
  await page.goto(`/pixels/day?date=${today}`);
  const day = page.locator('app-day-detail');
  await expect(day.getByRole('heading', { name: 'A tide worth remembering', exact: true })).toBeVisible();
  const open = day.getByRole('link', { name: 'Open concept · A tide worth remembering' });
  await expect(open).toHaveAttribute('href', `/town/library/study/${conceptId}`);
  await open.click();
  const card = page.locator(`#concept-${conceptId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Study' })).toBeFocused();
  await card.getByRole('button', { name: 'Edit', exact: true }).click();
  await study.getByLabel('Name', { exact: true }).fill('Understanding the tide');
  await studySave(page, study).click();
  await expect(card).toBeFocused();
  await expect(card.getByRole('heading', { name: 'Understanding the tide', exact: true })).toBeVisible();
  await page.goto(`/pixels/day?date=${today}`);
  await expect(day.getByRole('heading', { name: 'Understanding the tide', exact: true })).toBeVisible();
  await page.goto(`/town/library/study/${conceptId}`);
  await page.locator(`#concept-${conceptId}`).getByRole('button', { name: 'Undo', exact: true }).click();
  await page.goto(`/pixels/day?date=${today}`);
  await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === today);
  await expect(page.locator('app-world')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Understanding the tide', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === today);
  await expect(page.getByRole('heading', { name: 'Understanding the tide', exact: true })).toHaveCount(0);
});

interface StudyConcept {
  id: number;
  name: string;
  note: string | null;
  source: string | null;
  understood_on: string | null;
  archived: boolean;
}

const csrf = { 'X-CSRF-Token': 'synthetic-csrf' };

async function atLeast44(control: Locator): Promise<void> {
  const box = await control.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
}

async function ownerConcept(request: APIRequestContext): Promise<StudyConcept> {
  const rows = await (await request.get('/api/world/concepts')).json() as StudyConcept[];
  const owner = rows.find(row => row.name === 'Synthetic concept');
  expect(owner).toBeTruthy();
  return owner!;
}

async function paintStudy(page: Page, width: number, height: number, theme: 'light' | 'dark'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
}

test.describe('Library study', () => {
  test.beforeEach(async ({ request }) => {
    expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  });

  test('keeps an old concept id, note, source, and understood date at 1280 light', async ({ page, request }) => {
    const owner = await ownerConcept(request);
    await paintStudy(page, 1280, 800, 'light');
    await page.goto(`/town/library/study/${owner.id}`);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const study = page.locator('app-library-study');
    await expect(study.getByRole('heading', { level: 1, name: 'Study' })).toBeVisible();
    const card = page.locator(`#concept-${owner.id}`);
    await expect(card).toContainText('Synthetic concept');
    await expect(card).toContainText('synthetic private note');
    await expect(card).toContainText('2026-08-15');
    await expect(study.getByRole('heading', { level: 1, name: 'Study' })).toBeFocused();
    const hall = study.getByRole('link', { name: 'Reading Hall', exact: true });
    await atLeast44(hall);
    await atLeast44(study.getByRole('tab', { name: 'Understood', exact: true }));
    const edit = card.getByRole('button', { name: 'Edit', exact: true });
    await atLeast44(edit);
    await edit.focus();
    await page.keyboard.press('Enter');
    await study.getByLabel('Note', { exact: true }).fill('A dated annotation kept after editing.');
    await study.getByLabel('Source', { exact: true }).fill('margin note');
    const save = studySave(page, study);
    await atLeast44(save);
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(card).toBeFocused();
    await expect(card).toContainText('A dated annotation kept after editing.');
    await expect(card).toContainText('margin note');
    await expect(card).toContainText('2026-08-15');
    await page.reload();
    await expect(card).toContainText('Synthetic concept');
    await expect(card).toContainText('A dated annotation kept after editing.');
    await expect(card).toContainText('margin note');
    await expect(card).toContainText('2026-08-15');
    expect(await study.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy();
    const scan = await new AxeBuilder({ page }).include('app-library-study').analyze();
    expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
    await page.goto('/town/world?visit=2026-08-15');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2026-08-15');
    await expect(page.locator('app-world')).toHaveCount(0);
    const day = page.locator('app-day-detail');
    await expect(day.getByRole('heading', { name: 'Synthetic concept', exact: true })).toBeVisible();
    await expect(day.getByRole('link', { name: 'Open concept · Synthetic concept' })).toHaveAttribute('href', `/town/library/study/${owner.id}`);
    await page.goto('/pixels?year=2026&day=2026-08-15');
    await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toBeVisible();
  });

  test('keeps unknown, archived, and other-owner boundaries', async ({ page, request }) => {
    const owner = await ownerConcept(request);
    const foreignId = owner.id + 1;
    await paintStudy(page, 1280, 800, 'light');
    await page.goto(`/town/library/study/${owner.id}`);
    await page.goto('/town/library/study/999999');
    const study = page.locator('app-library-study');
    await expect(page.locator('#concept-missing')).toHaveText("That concept doesn't exist.");
    await expect(study).not.toContainText('Foreign concept');
    await expect(study).not.toContainText('foreign private note');
    await page.goto(`/town/library/study/${foreignId}`);
    await expect(page.locator('#concept-missing')).toHaveText("That concept doesn't exist.");
    const hidden = await study.innerText();
    expect(hidden).not.toContain('Foreign concept');
    expect(hidden).not.toContain('foreign private note');
    const denied = await page.request.patch(`/api/world/concepts/${foreignId}`, {
      headers: csrf,
      data: { note: 'should not land', tz: 'America/Los_Angeles' },
    });
    expect(denied.status()).toBe(404);
    const archived = await page.request.patch(`/api/world/concepts/${owner.id}`, {
      headers: csrf,
      data: { archived: true, tz: 'America/Los_Angeles' },
    });
    expect(archived.ok(), await archived.text()).toBeTruthy();
    const active = await (await page.request.get('/api/world/concepts')).json() as StudyConcept[];
    expect(active.some(row => row.id === owner.id || row.name === 'Foreign concept')).toBe(false);
    const shelf = await (await page.request.get('/api/world/concepts?archived=1')).json() as StudyConcept[];
    const kept = shelf.find(row => row.id === owner.id);
    expect(kept?.note).toBe('synthetic private note');
    expect(kept?.understood_on).toBe('2026-08-15');
    expect(kept?.archived).toBe(true);
    await page.goto(`/town/library/study/${owner.id}`);
    await expect(page.getByRole('tab', { name: 'Archived', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(`#concept-${owner.id}`)).toContainText('synthetic private note');
    await expect(page.locator(`#concept-${owner.id}`)).toContainText('2026-08-15');
    await expect(page.locator('#concept-missing')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Not yet', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
    await page.goto('/town/world?visit=2026-08-15');
    await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2026-08-15');
    await expect(page.locator('app-world')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Synthetic concept', exact: true })).toHaveCount(0);
    await page.goto('/pixels?year=2026&day=2026-08-15');
    await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
  });

  test('Reading Hall opens the study list', async ({ page }) => {
    await paintStudy(page, 390, 844, 'light');
    await page.goto('/town/library');
    const open = page.getByRole('link', { name: 'Open study', exact: true });
    await expect(open).toBeVisible();
    await atLeast44(open);
    await open.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/town\/library\/study$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Study' })).toBeVisible();
    for (const name of ['Concepts', 'Notebook']) {
      const jump = page.getByRole('button', { name, exact: true });
      await expect(jump).toBeInViewport();
      await atLeast44(jump);
    }
    await expect(page.getByRole('button', { name: 'Add a concept', exact: true })).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(/Obsidian|import notes/i);
  });

  for (const [width, height, theme] of [[390, 844, 'light'], [1280, 800, 'dark']] as const) {
    test(`study surface stays within the viewport at ${width} ${theme}`, async ({ page, request }, info) => {
      const owner = await ownerConcept(request);
      await paintStudy(page, width, height, theme);
      await page.goto(`/town/library/study/${owner.id}`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const study = page.locator('app-library-study');
      await expect(study.getByRole('heading', { name: 'Synthetic concept' })).toBeVisible();
      await expect(study).toContainText('synthetic private note');
      await expect(study).toContainText('2026-08-15');
      await atLeast44(study.getByRole('tab', { name: 'Archived', exact: true }));
      await atLeast44(study.getByRole('link', { name: 'Town', exact: true }));
      expect(await study.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy();
      const scan = await new AxeBuilder({ page }).include('app-library-study').analyze();
      expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
      await info.attach(`study-${width}-${theme}`, { body: await study.screenshot(), contentType: 'image/png' });
    });
  }
});

test('redates, archives, and deletes the dated annotation', async ({ page, request }, info) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  const owner = await ownerConcept(request);
  await paintStudy(page, 1280, 800, 'light');
  await page.goto(`/town/library/study/${owner.id}`);
  const study = page.locator('app-library-study');
  const timeline = study.locator('.learning-timeline');
  const mark = timeline.locator(`[data-annotation="${owner.id}"]`);
  await expect(mark).toHaveAttribute('data-understood', '2026-08-15');
  await expect(mark).toContainText('synthetic private note');
  const link = mark.getByRole('link');
  await atLeast44(link);
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/town/library/study/${owner.id}$`));
  const card = page.locator(`#concept-${owner.id}`);
  const date = card.getByLabel('Change date');
  await date.fill('2026-08-01');
  await expect(mark).toHaveAttribute('data-understood', '2026-08-01');
  await expect(timeline).not.toContainText('2026-08-15');
  await page.reload();
  await expect(mark).toHaveAttribute('data-understood', '2026-08-01');
  await expect(mark).toContainText('synthetic private note');
  await page.goto('/pixels?year=2026&day=2026-08-01');
  await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toBeVisible();
  await page.goto('/pixels?year=2026&day=2026-08-15');
  await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
  await page.goto(`/town/library/study/${owner.id}`);
  const archive = page.locator(`#concept-${owner.id}`).getByRole('button', { name: 'Archive', exact: true });
  await archive.focus();
  await page.keyboard.press('Enter');
  await expect(timeline.locator('[data-annotation]')).toHaveCount(0);
  await study.getByRole('tab', { name: 'Archived', exact: true }).click();
  await expect(page.locator(`#concept-${owner.id}`)).toContainText('synthetic private note');
  await expect(page.locator(`#concept-${owner.id}`)).toContainText('2026-08-01');
  await page.goto('/pixels?year=2026&day=2026-08-01');
  await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
  await page.goto('/town/world?visit=2026-08-01');
  await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2026-08-01');
  await expect(page.locator('app-world')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Synthetic concept', exact: true })).toHaveCount(0);
  await page.goto(`/town/library/study/${owner.id}`);
  await study.getByRole('tab', { name: 'Archived', exact: true }).click();
  await page.locator(`#concept-${owner.id}`).getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('ui-confirm-dialog[scrolltarget=".main-content"]').getByRole('button', { name: 'Delete concept', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
  await expect(timeline).toContainText('No dated annotation yet.');
  const active = await (await page.request.get('/api/world/concepts')).json() as StudyConcept[];
  const archived = await (await page.request.get('/api/world/concepts?archived=1')).json() as StudyConcept[];
  expect(active.some(row => row.id === owner.id)).toBe(false);
  expect(archived.some(row => row.id === owner.id)).toBe(false);
  await page.goto('/town/world?visit=2026-08-01');
  await expect(page).toHaveURL(url => url.pathname === '/pixels/day' && url.searchParams.get('date') === '2026-08-01');
  await expect(page.locator('app-world')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Synthetic concept', exact: true })).toHaveCount(0);
  await page.goto('/pixels?year=2026&day=2026-08-01');
  await expect(page.getByRole('heading', { name: 'Synthetic concept' })).toHaveCount(0);
  await page.goto(`/town/library/study/${owner.id}`);
  expect(await study.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  const scan = await new AxeBuilder({ page }).include('app-library-study').analyze();
  expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
  await info.attach('study-1280-annotation', { body: await study.screenshot(), contentType: 'image/png' });
});

test('keeps the concept when the notebook cannot read notes', async ({ page, request }) => {
  expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
  const owner = await ownerConcept(request);
  const notes: string[] = [];
  page.on('request', seen => {
    if (new URL(seen.url()).pathname.startsWith('/api/notes/')) notes.push(seen.url());
  });
  await paintStudy(page, 1280, 800, 'light');
  await page.goto(`/town/library/study/${owner.id}`);
  const study = page.locator('app-library-study');
  await expect(study.locator('#notebook-status')).toHaveText('Notes are not connected.');
  await expect(study.locator(`#concept-${owner.id}`)).toContainText('synthetic private note');
  await expect(study.locator(`[data-annotation="${owner.id}"]`)).toHaveAttribute('data-understood', '2026-08-15');
  const day = study.locator('#notebook-day');
  await study.getByRole('button', { name: 'Concepts', exact: true }).press('Enter');
  await expect(study.locator('#concept-shelf-title')).toBeFocused();
  await study.getByRole('button', { name: 'Notebook', exact: true }).press('Enter');
  await expect(day).toBeFocused();
  await day.fill('1999-01-01');
  const show = study.getByRole('button', { name: 'Show this date', exact: true });
  await atLeast44(show);
  await show.focus();
  await page.keyboard.press('Enter');
  await expect(study.locator('#notebook-status')).toHaveText('Notes are not connected.');
  await expect(day).toHaveValue('1999-01-01');
  await expect(study.locator(`#concept-${owner.id}`)).toContainText('Synthetic concept');
  await expect(study.locator('a[href^="obsidian://"]')).toHaveCount(0);
  await expect(study.locator('textarea')).toHaveCount(0);
  await expect(study.locator('#review-obsidian')).toHaveCount(0);
  await expect(study.getByRole('link', { name: 'Weekly review', exact: true })).toHaveAttribute('href', '/town/review');
  expect(notes).toEqual([]);
  expect(await page.locator('body').innerText()).not.toMatch(/Obsidian|import notes/i);
  const scan = await new AxeBuilder({ page }).include('app-library-study').analyze();
  expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
});

test.describe('Library study on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('edits the dated annotation at 390 night with touch', async ({ page, request }) => {
    expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
    const owner = await ownerConcept(request);
    await paintStudy(page, 390, 844, 'dark');
    await page.goto(`/town/library/study/${owner.id}`);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const study = page.locator('app-library-study');
    const card = page.locator(`#concept-${owner.id}`);
    await expect(card).toContainText('synthetic private note');
    await expect(card).toContainText('2026-08-15');
    const edit = card.getByRole('button', { name: 'Edit', exact: true });
    await atLeast44(edit);
    await edit.tap();
    await study.getByLabel('Note', { exact: true }).fill('A dated annotation kept after a touch edit.');
    await study.getByLabel('Source', { exact: true }).fill('phone margin');
    const save = studySave(page, study);
    await atLeast44(save);
    await save.tap();
    await expect(card).toContainText('A dated annotation kept after a touch edit.');
    await expect(card).toContainText('2026-08-15');
    await page.reload();
    await expect(card).toContainText('A dated annotation kept after a touch edit.');
    await expect(card).toContainText('phone margin');
    await expect(card).toContainText('2026-08-15');
    expect(await study.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy();
    const scan = await new AxeBuilder({ page }).include('app-library-study').analyze();
    expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
    await page.goto('/town/library/study/999999');
    await expect(page.locator('#concept-missing')).toHaveText("That concept doesn't exist.");
  });

  test('redates the annotation at 390 night with touch', async ({ page, request }, info) => {
    expect((await request.post('/e2e/reset?seed=pixels-facts')).ok()).toBeTruthy();
    const owner = await ownerConcept(request);
    await paintStudy(page, 390, 844, 'dark');
    await page.goto(`/town/library/study/${owner.id}`);
    const study = page.locator('app-library-study');
    const mark = study.locator(`[data-annotation="${owner.id}"]`);
    await expect(mark).toContainText('synthetic private note');
    await atLeast44(mark.getByRole('link'));
    await page.locator(`#concept-${owner.id}`).getByLabel('Change date').fill('2026-08-02');
    await expect(mark).toHaveAttribute('data-understood', '2026-08-02');
    await expect(study.locator('.learning-timeline')).not.toContainText('2026-08-15');
    await page.reload();
    await expect(mark).toHaveAttribute('data-understood', '2026-08-02');
    await expect(mark).toContainText('synthetic private note');
    await study.getByRole('button', { name: 'Notebook', exact: true }).tap();
    await expect(study.locator('#notebook-day')).toBeFocused();
    const show = study.getByRole('button', { name: 'Show this date', exact: true });
    await atLeast44(show);
    await show.tap();
    await expect(study.locator('#notebook-status')).toHaveText('Notes are not connected.');
    await expect(page.locator(`#concept-${owner.id}`)).toContainText('Synthetic concept');
    expect(await study.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy();
    const scan = await new AxeBuilder({ page }).include('app-library-study').analyze();
    expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
    await info.attach('study-390-redate', { body: await study.screenshot(), contentType: 'image/png' });
  });
});
