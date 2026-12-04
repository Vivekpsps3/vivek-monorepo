import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from './fixtures';
import { SYNTHETIC_VAULT_PASSPHRASE, syntheticVault } from '../../apps/finance/frontend/e2e/synthetic-vault';
import { starterHomeLayout } from '../../apps/web/src/app/town/home-rooms';

const PATH = '/tmp/synthetic-note-vault';
const ORIGIN = 'https://photos.synthetic.test';
const KEY = 'synthetic-photo-key-home06';
const TITLE = 'Harbor morning note';
const EXCERPT = 'Synthetic cedar excerpt';
const OTHER = 'Second harbor';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function noteBody(includeBound: boolean) {
  const notes = [
    { id: 'notes/other.md', identity: '56:78', title: OTHER, excerpt: 'Still on the source.', dates: [] },
  ];
  if (includeBound) {
    notes.unshift({ id: 'notes/harbor.md', identity: '12:34', title: TITLE, excerpt: EXCERPT, dates: [] });
  }
  return { state: 'ready', excluded: false, truncated: false, notes };
}

function dayBody(includeBound: boolean) {
  return {
    state: 'ready',
    date: '2024-03-10',
    origin: ORIGIN,
    version: '3.3.5',
    assets: includeBound ? [{
      id: 'asset-a',
      file_created_at: '2024-03-10T16:15:00.000Z',
      local_offset_hours: -8,
      capture_clock: '08:15',
    }] : [],
    next_cursor: null,
    total: includeBound ? 1 : 0,
    empty: !includeBound,
    missing_capture_date: 0,
    excluded: { locked: 0, trash: 0, hidden: 0, archive: 0, partner: 0 },
  };
}

async function activate(target: Locator, touch: boolean): Promise<void> {
  if (touch) await target.tap();
  else {
    await target.focus();
    await target.press('Enter');
  }
}

async function atLeast44(target: Locator): Promise<void> {
  const box = await target.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
}

async function push(page: Page, path: string): Promise<void> {
  await page.evaluate(next => {
    history.pushState(null, '', next);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  }, path);
  const pathname = path.split('?')[0];
  await page.waitForURL(url => url.pathname === pathname);
}

async function unlock(page: Page, touch: boolean): Promise<void> {
  await page.goto('/finance/vault/unlock');
  await page.getByRole('textbox', { name: 'Vault passphrase', exact: true }).fill(SYNTHETIC_VAULT_PASSPHRASE);
  await activate(page.getByRole('button', { name: 'Unlock', exact: true }), touch);
  await expect(page).toHaveURL(/\/finance\/?$/);
}

async function connectNotes(page: Page, touch: boolean): Promise<void> {
  await push(page, '/settings/notes');
  const directory = page.getByLabel('Vault directory', { exact: true });
  await expect(directory).toBeVisible({ timeout: 20_000 });
  await directory.fill(PATH);
  await activate(page.getByRole('button', { name: 'Connect', exact: true }), touch);
  await expect(page.locator('#note-status')).toContainText('Connected.');
}

async function connectPhotos(page: Page, touch: boolean): Promise<void> {
  await push(page, '/settings/photos');
  await page.getByLabel('Photo server', { exact: true }).fill(ORIGIN);
  await page.getByLabel('API key', { exact: true }).fill(KEY);
  await activate(page.getByRole('button', { name: 'Test connection' }), touch);
  await expect(page.locator('#photo-status')).toHaveText(`Connected to ${ORIGIN}. Immich 3.3.5.`);
}

for (const { width, height, theme, touch } of [
  { width: 390, height: 844, theme: 'light', touch: true },
  { width: 390, height: 844, theme: 'dark', touch: true },
  { width: 1280, height: 800, theme: 'light', touch: false },
  { width: 1280, height: 800, theme: 'dark', touch: false },
] as const) {
  test.describe(`frames ${width}x${height} ${theme}`, () => {
    test.use({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: 'reduce',
      colorScheme: theme === 'dark' ? 'dark' : 'light',
    });

    test('binds a frame, clears it on lock, and leaves a deleted source empty', async ({ page }, info) => {
      test.setTimeout(180_000);
      const seen = { note: true, photo: true };
      const reads: string[] = [];
      const layoutPuts: string[] = [];
      let noteDeletes = 0;
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.route('**/api/notes/vault/**', async route => {
        const request = route.request();
        if (request.method() === 'DELETE') noteDeletes += 1;
        const url = request.url();
        const body = request.postData() ?? '';
        expect(url).not.toContain(PATH);
        expect(body).not.toContain(TITLE);
        if (url.includes('/probe')) {
          await route.fulfill({ json: { state: 'connected' } });
          return;
        }
        const payload = noteBody(seen.note);
        reads.push(JSON.stringify(payload.notes.map(note => note.identity)));
        await route.fulfill({ json: payload });
      });
      await page.route('**/api/photos/immich/**', async route => {
        const url = route.request().url();
        expect(url).not.toContain(KEY);
        if (url.includes('/probe')) {
          await route.fulfill({
            json: { state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'abc' },
          });
          return;
        }
        if (url.includes('/day')) {
          await route.fulfill({ json: dayBody(seen.photo) });
          return;
        }
        await route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      });
      await page.route('**/api/town/layouts/**', async route => {
        if (route.request().method() === 'PUT') layoutPuts.push(route.request().postData() ?? '');
        await route.fulfill({
          json: { room_id: 'living', revision: 1, items: starterHomeLayout('living') },
        });
      });
      const vault = await syntheticVault(page);
      await vault.open('/hub');
      await connectNotes(page, touch);
      await connectPhotos(page, touch);
      await push(page, '/town/home/living?object=living-frame');
      const frame = page.locator('app-frame-binding');
      await expect(frame.getByText('Sample coastal print')).toBeVisible({ timeout: 20_000 });
      await expect(frame.getByText('No photo is saved.')).toBeVisible();
      const source = frame.getByLabel('Source id');
      const save = frame.getByRole('button', { name: 'Save binding' });
      await atLeast44(source);
      await atLeast44(save);
      await atLeast44(frame.getByLabel('Source kind'));
      await source.fill('12:34');
      await activate(save, touch);
      await expect(frame.locator('[data-frame-title]')).toHaveText(TITLE);
      await expect(frame.locator('[data-frame-excerpt]')).toHaveText(EXCERPT);
      if (!touch) await expect(frame.locator('[data-frame-status]')).toBeFocused();
      const stored = vault.data('frame_bindings');
      expect(stored.map(row => row.source_id)).toEqual(['12:34']);
      expect(JSON.stringify(stored)).not.toContain(TITLE);
      expect(JSON.stringify(stored)).not.toContain(EXCERPT);
      expect(layoutPuts).toEqual([]);
      expect((await new AxeBuilder({ page }).include('app-frame-binding').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      const motion = await frame.evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
      await page.screenshot({ path: info.outputPath(`bound-${theme}.png`) });

      await push(page, '/settings/finance');
      await activate(page.getByRole('button', { name: 'Lock Finance', exact: true }), touch);
      await expect(page.getByText('Finance locked.')).toBeVisible();
      expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(TITLE);
      await page.goto('/town/home/living?object=living-frame');
      await expect(frame.getByText('Sample coastal print')).toBeVisible({ timeout: 20_000 });
      await expect(frame.getByText('No photo is saved.')).toBeVisible();
      await expect(frame.locator('[data-frame-title]')).toHaveCount(0);
      await expect(frame.getByText(TITLE)).toHaveCount(0);
      await expect(frame.getByText(EXCERPT)).toHaveCount(0);
      await expect(frame.locator('img')).toHaveCount(0);
      await page.screenshot({ path: info.outputPath(`locked-${theme}.png`) });

      seen.note = false;
      await unlock(page, touch);
      await connectNotes(page, touch);
      expect(reads.at(-1)).toContain('56:78');
      expect(reads.at(-1)).not.toContain('12:34');
      await push(page, '/town/home/living?object=living-frame');
      await expect(frame.locator('[data-frame-empty]')).toHaveText('This frame is empty. The source is gone.', { timeout: 20_000 });
      await expect(frame.getByText(TITLE)).toHaveCount(0);
      await expect(frame.getByText(OTHER)).toHaveCount(0);
      await activate(frame.getByRole('button', { name: 'Remove binding' }), touch);
      await expect(frame.getByText('The frame binding is removed. The photo or note was not deleted.')).toBeVisible();
      await expect(frame.getByText('Sample coastal print')).toBeVisible();
      expect(vault.data('frame_bindings')).toEqual([]);
      expect(noteDeletes).toBe(0);
      expect(layoutPuts.join('')).not.toContain(TITLE);
      expect(layoutPuts).toEqual([]);
      const layout = await page.evaluate(async () => {
        const response = await fetch('/api/town/layouts/living');
        return response.json();
      });
      expect(layout.items.some((item: { instance_id?: string }) => item.instance_id === 'living-frame')).toBeTruthy();

      await connectPhotos(page, touch);
      await push(page, '/town/home/living?object=living-frame');
      await frame.getByLabel('Source kind').selectOption('photo');
      await frame.getByLabel('Source id').fill('asset-a');
      await frame.getByLabel('Photo day').fill('2024-03-10');
      await activate(frame.getByRole('button', { name: 'Save binding' }), touch);
      const image = frame.locator('img.art');
      await expect(frame.getByText('Photo at 08:15')).toBeVisible({ timeout: 20_000 });
      await expect(image).toBeVisible();
      expect(await image.getAttribute('src')).toMatch(/^blob:/);
      const photoRow = vault.data('frame_bindings');
      expect(photoRow.map(row => row.source_id)).toEqual(['asset-a']);
      expect(JSON.stringify(photoRow)).not.toContain('08:15');
      await page.screenshot({ path: info.outputPath(`photo-${theme}.png`) });

      await push(page, '/settings/finance');
      await activate(page.getByRole('button', { name: 'Lock Finance', exact: true }), touch);
      await expect(page.getByText('Finance locked.')).toBeVisible();
      await page.goto('/town/home/living?object=living-frame');
      await expect(frame.getByText('Sample coastal print')).toBeVisible({ timeout: 20_000 });
      await expect(frame.getByText('Photo at 08:15')).toHaveCount(0);
      await expect(frame.locator('img')).toHaveCount(0);
      await expect(frame.locator('[data-frame-title]')).toHaveCount(0);

      seen.photo = false;
      await unlock(page, touch);
      await connectPhotos(page, touch);
      await push(page, '/town/home/living?object=living-frame');
      await expect(frame.locator('[data-frame-empty]')).toHaveText('This frame is empty. The source is gone.', { timeout: 20_000 });
      await expect(frame.getByText('Photo at 08:15')).toHaveCount(0);
      expect(layoutPuts).toEqual([]);
      await page.screenshot({ path: info.outputPath(`missing-${theme}.png`) });
    });
  });
}
