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
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGMQT27EihiGlgQAarA+wcl2HNAAAAAASUVORK5CYII=',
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

async function connectPhotos(page: Page, touch: boolean, saved = false): Promise<void> {
  await push(page, '/settings/photos');
  // The connection form mounts before the vault finishes restoring its saved origin.
  const origin = page.getByLabel('Photo server', { exact: true });
  if (saved) await expect(origin).toHaveValue(ORIGIN);
  else await origin.fill(ORIGIN);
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

      await connectPhotos(page, touch, true);
      await push(page, '/town/home/living?object=living-frame');
      await frame.getByLabel('Source kind').selectOption('photo');
      await frame.getByLabel('Source id').fill('asset-a');
      await frame.getByLabel('Photo day').fill('2024-03-10');
      await activate(frame.getByRole('button', { name: 'Save binding' }), touch);
      const image = frame.locator('img.art');
      await expect(frame.getByText('Photo at 08:15')).toBeVisible({ timeout: 20_000 });
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(8);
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
      await connectPhotos(page, touch, true);
      await push(page, '/town/home/living?object=living-frame');
      await expect(frame.locator('[data-frame-empty]')).toHaveText('This frame is empty. The source is gone.', { timeout: 20_000 });
      await expect(frame.getByText('Photo at 08:15')).toHaveCount(0);
      expect(layoutPuts).toEqual([]);
      await page.screenshot({ path: info.outputPath(`missing-${theme}.png`) });
    });

    test('pages a trip day and clears private frames without deleting the layout', async ({ page }, info) => {
      test.setTimeout(240_000);
      const cursors: Array<string | null> = [];
      let noteDays = 0;
      let noteDeletes = 0;
      const layoutPuts: string[] = [];
      const excluded = { locked: 0, trash: 0, hidden: 0, archive: 0, partner: 0 };
      await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
      await page.route('**/api/notes/vault/**', async route => {
        const request = route.request();
        if (request.method() === 'DELETE') noteDeletes += 1;
        const url = request.url();
        const body = request.postData() ?? '';
        expect(url).not.toContain(PATH);
        expect(url).not.toContain(KEY);
        expect(body).not.toContain('Cedar note');
        if (url.includes('/probe')) {
          await route.fulfill({ json: { state: 'connected' } });
          return;
        }
        if (url.includes('/day')) {
          noteDays += 1;
          const day = (JSON.parse(body) as { day?: string }).day ?? '2024-03-10';
          const notes = Array.from({ length: 10 }, (_, index) => {
            const name = String(index + 1).padStart(2, '0');
            return {
              id: `notes/cedar-${name}.md`,
              identity: `21:${index + 1}`,
              title: `Cedar note ${name}`,
              excerpt: `Synthetic cedar ${name}`,
              dates: [{ day, source: 'frontmatter' }],
            };
          });
          await route.fulfill({ json: { state: 'ready', created: false, truncated: true, notes } });
          return;
        }
        await route.fulfill({
          json: {
            state: 'ready',
            excluded: false,
            truncated: false,
            notes: [{
              id: 'notes/harbor.md',
              identity: '12:34',
              title: 'Harbor morning note',
              excerpt: 'Synthetic cedar excerpt',
              dates: [{ day: '2024-03-10', source: 'frontmatter' }],
            }],
          },
        });
      });
      await page.route('**/api/photos/immich/**', async route => {
        const request = route.request();
        const url = request.url();
        expect(url).not.toContain(KEY);
        if (url.includes('/probe')) {
          await route.fulfill({
            json: { state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'abc' },
          });
          return;
        }
        if (url.includes('/day')) {
          const payload = JSON.parse(request.postData() ?? '{}') as { cursor?: string };
          const cursor = typeof payload.cursor === 'string' ? payload.cursor : null;
          cursors.push(cursor);
          const assets = cursor === 'page-2'
            ? [{ id: 'asset-c', file_created_at: '2024-03-10T18:05:00.000Z', local_offset_hours: -8, capture_clock: '10:05' }]
            : [
              { id: 'asset-a', file_created_at: '2024-03-10T16:15:00.000Z', local_offset_hours: -8, capture_clock: '08:15' },
              { id: 'asset-b', file_created_at: '2024-03-10T17:20:00.000Z', local_offset_hours: -8, capture_clock: '09:20' },
            ];
          await route.fulfill({
            json: {
              state: 'ready',
              assets,
              next_cursor: cursor === 'page-2' ? null : 'page-2',
              total: 3,
              empty: false,
              missing_capture_date: 0,
              excluded,
            },
          });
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
      await page.route('**/travel/api/home**', async route => {
        await route.fulfill({
          json: {
            in_progress: [{
              id: 4,
              title: 'Paper coast',
              start_date: '2024-03-10',
              end_date: '2024-03-11',
              status: 'planning',
              days: [
                { on_date: '2024-03-10', city: 'Harbor' },
                { on_date: '2024-03-11', city: 'Harbor' },
              ],
            }, {
              id: 5,
              title: 'Lake',
              start_date: '2024-03-10',
              end_date: '2024-03-10',
              status: 'planning',
              days: [{ on_date: '2024-03-10', city: 'Island' }],
            }],
            upcoming: [],
            past: [],
          },
        });
      });
      await page.route('**/travel/api/memories**', async route => {
        await route.fulfill({
          json: {
            source: 'travel', zone: 'UTC', cap: 50, total: 0, included: 0,
            truncated: false, notice: '', differences: [], memories: [],
          },
        });
      });
      const vault = await syntheticVault(page);
      await vault.open('/hub');
      await connectNotes(page, touch);
      await connectPhotos(page, touch);
      await push(page, '/town/home/living?date=2024-03-10');
      const gallery = page.locator('app-memory-gallery');
      await expect(gallery.getByRole('heading', { name: 'Dated memories' })).toBeVisible({ timeout: 20_000 });
      const dayButton = gallery.getByRole('button', { name: 'Mar 10, 2024, Paper coast, Harbor', exact: true });
      await expect(dayButton).toHaveAttribute('aria-pressed', 'true');
      await atLeast44(dayButton);
      await expect(gallery.getByText('Not every note was loaded.')).toBeVisible();
      await expect(gallery.locator('[data-photo-id="asset-c"]')).toHaveCount(0);
      await expect(gallery.locator('[data-note-id="notes/cedar-09.md"]')).toHaveCount(0);
      expect(cursors.every(cursor => cursor == null)).toBeTruthy();
      const noted = noteDays;
      const photoLink = gallery.getByRole('link', { name: 'Open photo at 08:15 in Immich', exact: true });
      const noteLink = gallery.getByRole('link', { name: 'Open Cedar note 01 in Obsidian', exact: true });
      await expect(photoLink).toHaveAttribute('href', `${ORIGIN}/photos/asset-a`);
      await expect(photoLink).toHaveAttribute('target', '_blank');
      await expect(noteLink).toHaveAttribute('href', 'obsidian://open?vault=synthetic-note-vault&file=notes%2Fcedar-01.md');
      await atLeast44(photoLink);
      expect((await new AxeBuilder({ page }).include('app-memory-gallery').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      const motion = await gallery.evaluate(node => getComputedStyle(node).animationName);
      expect(motion === 'none' || motion === '').toBeTruthy();
      await page.screenshot({ path: info.outputPath(`gallery-home-${theme}.png`), fullPage: true });

      await activate(gallery.getByRole('button', { name: 'Show more photos', exact: true }), touch);
      await expect(gallery.locator('[data-photo-id="asset-c"]')).toBeVisible();
      await expect(gallery.getByRole('link', { name: 'Open photo at 10:05 in Immich' })).toHaveAttribute('href', `${ORIGIN}/photos/asset-c`);
      expect(cursors).toContain('page-2');
      await activate(gallery.getByRole('button', { name: 'Show more notes', exact: true }), touch);
      await expect(gallery.locator('[data-note-id="notes/cedar-09.md"]')).toBeVisible();
      await expect(gallery.locator('[data-note-id="notes/cedar-10.md"]')).toBeVisible();
      expect(noteDays).toBe(noted);

      const trip = gallery.getByRole('combobox', { name: 'Saved trip' });
      const overlap = gallery.getByRole('button', { name: 'Mar 10, 2024, Lake, Island' });
      const photoReads = cursors.length;
      await atLeast44(trip);
      await expect(trip).toHaveValue('4');
      if (touch) await trip.selectOption('5');
      else await trip.press('ArrowDown');
      await expect(overlap).toHaveAttribute('aria-pressed', 'false');
      await activate(overlap, touch);
      await expect(overlap).toHaveAttribute('aria-pressed', 'true');
      await expect(overlap).toBeInViewport();
      await page.goBack();
      await expect(trip).toHaveValue('4');
      await expect(dayButton).toHaveAttribute('aria-pressed', 'true');
      await page.goForward();
      await expect(overlap).toHaveAttribute('aria-pressed', 'true');
      expect(cursors.length).toBe(photoReads);
      expect(noteDays).toBe(noted);

      await activate(page.locator('[data-home-link="study"]'), touch);
      await expect(page).toHaveURL(/\/town\/home\/study/);
      expect(new URL(page.url()).searchParams.get('date')).toBe('2024-03-10');
      await activate(page.locator('[data-home-link="living"]'), touch);
      await activate(page.locator('[data-object="living-frame"]'), touch);
      expect(new URL(page.url()).searchParams.get('date')).toBe('2024-03-10');
      expect(new URL(page.url()).searchParams.get('object')).toBe('living-frame');
      expect(new URL(page.url()).searchParams.get('trip')).toBe('5');

      await push(page, '/travel/terminal?room=gallery&day=2024-03-10&trip=4');
      await expect(gallery.locator('[data-memory-gallery]')).toHaveAttribute('data-gallery-place', 'terminal', { timeout: 20_000 });
      await expect(page.getByRole('heading', { level: 1, name: 'Souvenir gallery', exact: true })).toBeVisible();
      expect(new URL(page.url()).searchParams.get('room')).toBe('gallery');
      const nextDay = gallery.getByRole('button', { name: 'Mar 11, 2024, Paper coast, Harbor', exact: true });
      await atLeast44(nextDay);
      await activate(nextDay, touch);
      await expect(page).toHaveURL(/room=gallery/);
      expect(new URL(page.url()).searchParams.get('day')).toBe('2024-03-11');
      expect(new URL(page.url()).searchParams.get('room')).toBe('gallery');
      const terminalPhoto = gallery.getByRole('link', { name: 'Open photo at 08:15 in Immich', exact: true });
      await expect(terminalPhoto).toHaveAttribute('href', `${ORIGIN}/photos/asset-a`);
      const popupPromise = page.waitForEvent('popup', { timeout: 3_000 }).catch(() => null);
      await activate(terminalPhoto, touch);
      const popup = await popupPromise;
      expect(new URL(page.url()).searchParams.get('room')).toBe('gallery');
      expect(new URL(page.url()).searchParams.get('day')).toBe('2024-03-11');
      if (popup) await popup.close().catch(() => undefined);
      expect((await new AxeBuilder({ page }).include('app-memory-gallery').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      await page.screenshot({ path: info.outputPath(`gallery-terminal-${theme}.png`), fullPage: true });

      await push(page, '/settings/photos');
      await activate(page.getByRole('button', { name: 'Disconnect', exact: true }), touch);
      const photoDialog = page.getByRole('dialog', { name: 'Disconnect photos?' });
      await activate(photoDialog.getByRole('button', { name: 'Disconnect', exact: true }), touch);
      await expect(photoDialog).toBeHidden();
      await push(page, '/town/home/living?date=2024-03-10');
      await expect(gallery.getByText('Photos are not connected.')).toBeVisible({ timeout: 20_000 });
      await expect(gallery.getByText('No photos on this day.')).toHaveCount(0);
      await expect(gallery.locator('[data-photo-id]')).toHaveCount(0);
      await expect(gallery.locator('[data-photo-frames] [data-frame-state="neutral"]').first()).toBeVisible();
      await expect(gallery.locator('[data-frame-title]').first()).toHaveText('Cedar note 01');
      expect(layoutPuts).toEqual([]);

      await push(page, '/settings/notes');
      await activate(page.getByRole('button', { name: 'Disconnect', exact: true }), touch);
      const noteDialog = page.getByRole('dialog', { name: 'Disconnect notes?' });
      await activate(noteDialog.getByRole('button', { name: 'Disconnect', exact: true }), touch);
      await expect(noteDialog).toBeHidden();
      await push(page, '/town/home/living?date=2024-03-10');
      await expect(gallery.getByText('Notes are not connected.')).toBeVisible({ timeout: 20_000 });
      await expect(gallery.locator('[data-frame-title]')).toHaveCount(0);
      await expect(gallery.getByText('Cedar note 01')).toHaveCount(0);
      await expect(gallery.locator('[data-note-frames] [data-frame-state="neutral"]').first()).toBeVisible();
      expect(noteDeletes).toBe(0);
      expect(layoutPuts).toEqual([]);
      const layout = await page.evaluate(async () => {
        const response = await fetch('/api/town/layouts/living');
        return response.json();
      });
      expect(layout.items.some((item: { instance_id?: string }) => item.instance_id === 'living-frame')).toBeTruthy();

      await push(page, '/settings/finance');
      await activate(page.getByRole('button', { name: 'Lock Finance', exact: true }), touch);
      await expect(page.getByText('Finance locked.')).toBeVisible();
      expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Cedar note 01');
      expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Synthetic cedar');
      await push(page, '/town/home/living?date=2024-03-10&object=living-frame');
      await expect(gallery.getByText('Finance is locked. Frames stay neutral.')).toHaveCount(2);
      await expect(gallery.locator('[data-frame-title]')).toHaveCount(0);
      await expect(gallery.getByText('Cedar note 01')).toHaveCount(0);
      await expect(page.locator('app-frame-binding').getByText('Sample coastal print')).toBeVisible();
      expect(layoutPuts).toEqual([]);
      expect(vault.data('frame_bindings')).toEqual([]);
      await page.screenshot({ path: info.outputPath(`gallery-neutral-${theme}.png`), fullPage: true });
    });
  });
}

test('Terminal loads dated memories only on entry and recovers a failed download on reload', async ({ page }) => {
  await page.goto('/travel/terminal');
  const open = page.getByRole('button', { name: 'Souvenir gallery', exact: true });
  await expect(open).toBeVisible();
  await expect(page.locator('app-memory-gallery')).toHaveCount(0);

  // Keep the mounted hall and API online. Only the new gallery scripts fail.
  await page.route('**/*.js', route => route.abort());
  await open.click();
  await expect(page.getByText('Dated memories couldn’t load. Reload the page to try again.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Souvenir gallery', exact: true })).toBeVisible();
  await page.unroute('**/*.js');
  await page.reload();
  await expect(page.locator('[data-gallery-place="terminal"]')).toBeVisible();
});
