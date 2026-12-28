import { chooseColorTheme } from './user-menu.mjs';
import { expect, test, type Locator, type Page } from './fixtures';
import AxeBuilder from '@axe-core/playwright';

test('public pages prerender meaningful HTML and never request private APIs', async ({ page, request }) => {
  const calls: string[] = [];
  page.on('request', r => { if (/\/(?:api|travel\/api|media\/api)\//.test(new URL(r.url()).pathname)) calls.push(r.url()); });
  for (const route of ['/', '/home', '/work', '/about', '/secrets']) {
    const source = await request.get(route);
    expect(source.status()).toBe(200);
    expect(await source.text()).toMatch(/<h1[\s>]/);
    await page.goto(route);
    await expect(page.locator('main').first()).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  expect(calls).toEqual([]);
  expect((await request.get('/missing-asset.js')).status()).toBe(404);
  expect((await request.get('/unknown-page')).status()).toBe(404);
});

test('Skip to content keeps the current task, filters and unsaved PTO draft', async ({ page, request }) => {
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/hub/agenda?date=2026-08-01&sources=media');
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  const apps = page.getByRole('navigation', { name: 'Apps', exact: true });
  const toggle = apps.getByRole('button', { name: /Switch apps and destinations/ });
  const skip = page.getByRole('link', { name: 'Skip to content', exact: true });
  async function skipHeader(next: Locator) {
    const url = page.url();
    await page.getByRole('link', { name: 'Open Hub', exact: true }).press('Shift+Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('#workspace-content')).toBeFocused();
    await expect(page).toHaveURL(url);
    await expect(next).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    expect(documents).toEqual([]);
  }

  const travel = page.getByRole('button', { name: 'Travel', exact: true });
  await expect(travel).toHaveAttribute('aria-pressed', 'false');
  await skipHeader(page.getByRole('button', { name: 'Quick add' }));
  await expect(travel).toHaveAttribute('aria-pressed', 'false');

  await toggle.click();
  await apps.getByRole('combobox', { name: 'Sections in' }).selectOption('Media');
  await apps.getByRole('link', { name: 'Library in Media', exact: true }).click();
  const query = page.getByRole('searchbox', { name: 'Search your library' });
  await query.fill('Dune');
  await query.press('Enter');
  await expect(page).toHaveURL(/q=Dune/);
  await skipHeader(page.getByRole('link', { name: 'Now', exact: true }));
  await expect(query).toHaveValue('Dune');

  await toggle.click();
  await apps.getByRole('combobox', { name: 'Sections in' }).selectOption('Travel');
  await apps.getByRole('link', { name: 'PTO in Travel', exact: true }).click();
  const balance = page.getByLabel('Starting balance');
  await balance.fill('48');
  await skipHeader(page.getByRole('link', { name: 'Trips', exact: true }));
  await expect(balance).toHaveValue('48');
  await page.goBack();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page).toHaveURL(/\/travel\/pto$/);
  await expect(balance).toHaveValue('48');
});

type CryptoOperation = 'keys' | 'encrypt' | 'decrypt';

async function holdDemoCrypto(page: Page) {
  await page.addInitScript(() => {
    function waitForRelease(operation: string) {
      document.documentElement.dataset.demoCrypto = operation;
      return new Promise<void>((resolve, reject) => {
        window.addEventListener('test-demo-' + operation, event => {
          delete document.documentElement.dataset.demoCrypto;
          if ((event as CustomEvent<boolean>).detail) reject(new Error('Synthetic browser failure'));
          else resolve();
        }, { once: true });
      });
    }

    const subtle = crypto.subtle;
    const deriveBits = subtle.deriveBits.bind(subtle);
    const encrypt = subtle.encrypt.bind(subtle);
    const decrypt = subtle.decrypt.bind(subtle);
    let firstDerivation = true;
    subtle.deriveBits = async (...args) => {
      if (firstDerivation) {
        firstDerivation = false;
        await waitForRelease('keys');
      }
      return deriveBits(...args);
    };
    subtle.encrypt = async (...args) => {
      await waitForRelease('encrypt');
      return encrypt(...args);
    };
    subtle.decrypt = async (...args) => {
      await waitForRelease('decrypt');
      return decrypt(...args);
    };
  });

  return async (operation: CryptoOperation, fail = false) => {
    await expect(page.locator('html')).toHaveAttribute('data-demo-crypto', operation);
    await page.evaluate(({ operation, fail }) => {
      window.dispatchEvent(new CustomEvent('test-demo-' + operation, { detail: fail }));
    }, { operation, fail });
  };
}

const demoViewports = [
  { width: 320, height: 844 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
];

for (const viewport of demoViewports) for (const input of ['keyboard', 'touch'] as const) {
  const keyboard = input === 'keyboard';
  const theme = keyboard ? 'light' : 'dark';
  test.describe('encryption demo at ' + viewport.width + 'px with ' + input, () => {
    test.use({ viewport, hasTouch: !keyboard, colorScheme: theme });

    test('keeps actions visible and verifies a long message locally', async ({ page, serverURL }) => {
      const releaseCrypto = await holdDemoCrypto(page);
      const requests: string[] = [];
      const releaseManifest = new URL('/version.json', serverURL).href;
      page.on('request', request => {
        // The production shell checks release freshness independently of the demo.
        if (request.method() === 'GET' && request.url() === releaseManifest && request.postData() === null) return;
        if (['fetch', 'xhr'].includes(request.resourceType()) || request.method() !== 'GET') {
          requests.push(request.url());
        }
      });
      await page.goto('/secrets');

      const alert = page.getByRole('main').getByRole('alert');
      const editor = page.getByRole('textbox', { name: 'Message', exact: true });
      const encrypt = page.getByRole('button', { name: 'Encrypt message', exact: true });
      const decrypt = page.getByRole('button', { name: 'Decrypt message', exact: true });
      const clear = page.getByRole('button', { name: 'Clear', exact: true });
      const help = page.locator('summary').filter({ hasText: 'How the demo works' });
      const ciphertext = page.locator('.ciphertext code');
      const message = 'Synthetic browser-local text 🌊.\n'.repeat(64);
      const activate = async (control: Locator) => {
        if (keyboard) {
          await expect(control).toBeFocused();
          await page.keyboard.press('Enter');
        } else {
          await control.tap();
        }
      };

      await expect(editor).toBeInViewport({ ratio: 1 });
      await expect(encrypt).toBeInViewport({ ratio: 1 });
      await expect(encrypt).toBeDisabled();
      await expect(page.getByText('Deriving keys…')).toBeVisible();
      await releaseCrypto('keys');
      await expect(encrypt).toBeEnabled();
      await expect(editor).toHaveAccessibleDescription('Your message and keys stay in this browser.');
      await expect(page.getByText('Two independent key pairs', { exact: false })).toBeHidden();

      if (keyboard) {
        await editor.focus();
        await page.keyboard.press('Tab');
      }
      await activate(encrypt);
      await expect(editor).toBeFocused();
      await expect(alert).toHaveText('Enter a message to encrypt.');
      if (keyboard) {
        await page.keyboard.insertText(message);
        await page.keyboard.press('Tab');
      } else {
        await editor.fill(message);
      }

      await activate(encrypt);
      const encrypting = page.getByRole('button', { name: 'Encrypting…' });
      await expect(encrypting).toBeDisabled();
      await expect(editor).toHaveAttribute('readonly', '');
      if (keyboard) await expect(encrypting).toBeFocused();
      await releaseCrypto('encrypt', true);
      await expect(alert).toContainText('Encryption failed');
      await expect(editor).toHaveValue(message);
      await expect(editor).toBeEditable();

      await activate(encrypt);
      await releaseCrypto('encrypt');
      await expect(decrypt).toBeInViewport({ ratio: 1 });
      await expect(ciphertext.first()).toBeVisible();
      expect((await ciphertext.first().textContent())?.split(', ')).toHaveLength(12);
      expect((await ciphertext.last().textContent())?.split(', ')).toHaveLength(new TextEncoder().encode(message).length);
      if (keyboard) {
        await page.keyboard.press('Tab');
        await expect(clear).toBeFocused();
        await page.keyboard.press('Tab');
      }

      await activate(decrypt);
      const decrypting = page.getByRole('button', { name: 'Decrypting…' });
      await expect(decrypting).toBeDisabled();
      await expect(encrypt).toBeDisabled();
      if (keyboard) await expect(decrypting).toBeFocused();
      await releaseCrypto('decrypt', true);
      await expect(alert).toContainText('Decryption failed');
      await expect(page.getByRole('heading', { name: 'Recovered message', exact: true })).toBeHidden();

      await activate(decrypt);
      await releaseCrypto('decrypt');
      await expect(page.getByRole('heading', { name: 'Recovered message', exact: true })).toBeVisible();
      await expect(page.getByText('Authentication tag verified.')).toBeVisible();
      expect(await page.locator('.decrypted-message').textContent()).toBe(message);
      await expect(editor).toHaveValue(message);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

      if (keyboard) await page.keyboard.press('Tab');
      await activate(help);
      await expect(page.getByText('Two independent key pairs', { exact: false })).toBeVisible();

      for (const button of [encrypt, decrypt, clear, help]) {
        expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      expect(requests).toEqual([]);
    });
  });
}

for (const width of [320, 1440]) for (const theme of ['light', 'dark'] as const) test(`the persistent shell works at ${width}px ${theme} with a locked Finance vault`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/hub');
  await chooseColorTheme(page, theme);
  for (const route of ['/travel', '/travel/trips/new', '/travel/pto', '/travel/settings', '/media/library', '/media/search', '/media/add', '/media/calendar', '/hub']) {
    await page.goto(route);
    // Wait for the routed page before opening its switcher. Legacy settings
    // redirects finish navigation after the shell first mounts.
    await expect(page.locator('main').first()).toBeVisible();
    if (width <= 640) {
      await page.locator('.app-switcher__toggle').click();
      await expect(page.locator('#app-switcher-menu')).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'Hub', exact: true })).toHaveCount(1);
    if (width <= 640) {
      await page.keyboard.press('Escape');
      await expect(page.locator('#app-switcher-menu')).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.screenshot({ path: test.info().outputPath('hub.png'), fullPage: true });
});

test('forced colors and reduced motion retain usable native controls and modal focus', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto('/travel/trips/new');
  await page.getByRole('radio', { name: 'Manual', exact: true }).click();
  await page.getByLabel('Departure date').fill('2026-12-01');
  await page.getByLabel('Return date').fill('2026-12-03');
  await page.getByRole('textbox', { name: 'Destination city', exact: true }).fill('Kyoto');
  await page.getByRole('link', { name: 'Hub', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep planning', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Destination city', exact: true })).toHaveValue('Kyoto');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('200 percent content zoom and reduced transparency retain readable controls', async ({ page, request }) => {
  await request.post('/e2e/reset');
  const created = await request.post('/media/api/library', { data: { kind: 'book', title: 'A'.repeat(300), creator: 'A long creator name '.repeat(10) } });
  expect(created.ok(), await created.text()).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  for (const route of ['/hub', '/travel/trips/new', '/media/library', '/media/add']) {
    await page.goto(route);
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await expect(page.locator('.suite-header')).toHaveCSS('backdrop-filter', 'none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.screenshot({ path: test.info().outputPath('zoomed-controls.png'), fullPage: true });
});
