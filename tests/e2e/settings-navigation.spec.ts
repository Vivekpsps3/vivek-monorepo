import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from './fixtures';
import { chooseColorTheme, openUserMenu } from './user-menu.mjs';

const views = [
  { name: 'phone', viewport: { width: 390, height: 844 }, theme: 'dark', hasTouch: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 }, theme: 'light', hasTouch: false },
] as const;

for (const view of views) {
  test.describe(view.name, () => {
    test.use({ viewport: view.viewport, hasTouch: view.hasTouch, reducedMotion: 'reduce' });

    test(`settings groups and deep links at ${view.viewport.width}px in ${view.theme}`, async ({ page }) => {
      await page.goto('/hub');
      await chooseColorTheme(page, view.theme);
      const menu = await openUserMenu(page);
      await menu.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(page).toHaveURL(/\/settings$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused();
      const nav = page.getByRole('navigation', { name: 'Settings', exact: true });
      await expect(nav.getByRole('heading', { name: 'Account and security' })).toBeVisible();
      await expect(nav.getByRole('heading', { name: 'Preferences' })).toBeVisible();
      await expect(nav.getByRole('heading', { name: 'Connections' })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'About' })).toHaveCount(0);
      await expect(nav.getByRole('link', { name: 'Account', exact: true })).toHaveAttribute('href', '/settings/account');
      await expect(nav.getByRole('link', { name: 'Finance', exact: true })).toHaveAttribute('href', '/settings/finance');
      await expect(nav.getByRole('link', { name: 'Calendar subscriptions' })).toHaveAttribute('href', '/settings/calendars');

      const preferences = nav.locator('.settings-group').filter({ hasText: 'Preferences' });
      await expect(preferences.getByRole('link', { name: 'Travel time off' })).toHaveAttribute('href', '/settings/travel');
      const game = nav.getByRole('link', { name: 'Game', exact: true });
      const box = await game.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      if (view.hasTouch) await game.tap();
      else await game.press('Enter');
      await expect(page).toHaveURL(/\/settings\/game$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Game' })).toBeFocused();
      await expect(page.getByRole('link', { name: 'Open Town' })).toHaveAttribute('href', '/town');
      if (view.hasTouch) await page.getByRole('link', { name: '← Settings' }).tap();
      else await page.goBack();
      await expect(page).toHaveURL(/\/settings$/);

      const connection = nav.getByRole('link', { name: 'Flight schedules' });
      await connection.click();
      await expect(page).toHaveURL(/\/settings\/connections$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Flight schedules' })).toBeFocused();
      await expect(page.getByRole('textbox', { name: 'Hours in a workday' })).toHaveCount(0);
      expect((await page.reload())?.status()).toBe(200);
      await expect(page.getByLabel('New FlightAware API key')).toBeVisible();
      if (!view.hasTouch) await expect(connection).toHaveAttribute('aria-current', 'page');

      const result = await new AxeBuilder({ page }).analyze();
      expect(result.violations.filter(issue =>
        issue.id === 'color-contrast' || issue.impact === 'serious' || issue.impact === 'critical',
      )).toEqual([]);
      await page.screenshot({ path: test.info().outputPath(`connection-${view.name}.png`), fullPage: true });
    });
  });
}

test('an old About bookmark opens the Settings index and keeps Back usable', async ({ page }) => {
  await page.goto('/hub');
  await page.goto('/settings/about');
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page).toHaveTitle('Settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Back to Hub' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Settings', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/hub$/);
});

async function activate(link: Locator, touch: boolean): Promise<void> {
  if (touch) await link.tap();
  else await link.press('Enter');
}

async function settingsFromAccount(page: Page, touch: boolean): Promise<void> {
  await activate(page.locator('.user-menu-toggle'), touch);
  const menu = page.getByRole('navigation', { name: 'User options' });
  await activate(menu.getByRole('button', { name: 'Settings', exact: true }), touch);
  await expect(page).toHaveURL(/\/settings$/);
}

test('refreshing a pre-existing About history entry keeps the owner-bound return', async ({ page }) => {
  await page.goto('/travel');
  await settingsFromAccount(page, false);
  const back = page.getByRole('link', { name: 'Back to Travel' });
  await expect(back).toBeVisible();
  await page.evaluate(() => history.replaceState(history.state, '', '/settings/about'));
  await page.reload();
  await expect(page).toHaveURL(/\/settings$/);
  await back.click();
  await expect(page).toHaveURL(/\/travel$/);
});

for (const width of [390, 1280]) for (const theme of ['light', 'dark'] as const) {
  const touch = width === 390;
  test.describe(`task return at ${width}px ${theme}`, () => {
    test.use({ viewport: { width, height: touch ? 844 : 800 }, hasTouch: touch, reducedMotion: 'reduce' });

    test('returns after refresh to the exact trip day through section links and browser history', async ({ page, request }) => {
      await request.post('/e2e/reset');
      const created = await request.post('/travel/api/trips', { data: {
        title: 'Portland', start_date: '2026-11-18', end_date: '2026-11-26', status: 'booked',
      } });
      expect(created.ok(), await created.text()).toBeTruthy();
      const trip = await created.json();
      const source = `/travel/trips/${trip.id}?day=2026-11-23`;
      await page.goto(source);
      await chooseColorTheme(page, theme);
      const day = page.locator('#itinerary-day-2026-11-23');
      await expect(day).toBeInViewport();
      await settingsFromAccount(page, touch);
      const settings = page.getByRole('navigation', { name: 'Settings', exact: true });
      const back = page.getByRole('link', { name: 'Back to trip' });
      await expect(back).toHaveAttribute('href', source);
      await activate(settings.getByRole('link', { name: 'Game', exact: true }), touch);
      await expect(page).toHaveURL(/\/settings\/game$/);
      await activate(page.getByRole('link', { name: 'Color theme', exact: true }), touch);
      await expect(page).toHaveURL(/\/settings\/appearance$/);
      await expect(page.getByRole('link', { name: 'See on Town' })).toHaveAttribute('href', '/town');
      await page.goBack();
      await expect(page).toHaveURL(/\/settings\/game$/);
      await expect(back).toBeVisible();
      await page.goForward();
      await expect(page).toHaveURL(/\/settings\/appearance$/);
      expect((await page.reload())?.ok()).toBeTruthy();
      await expect(back).toBeInViewport();
      expect((await back.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
      await page.screenshot({ path: test.info().outputPath(`return-${width}-${theme}.png`), fullPage: true });
      await activate(back, touch);
      await expect(page).toHaveURL(new URL(source, page.url()).href);
      await expect(day).toBeInViewport();
      await expect(page.locator('.user-menu-toggle button')).toBeFocused();
    });

    test('keeps collection filters, scroll and the selected Town room through Settings', async ({ page, request }) => {
      expect((await request.post('/e2e/reset', { data: { seed: 'town' } })).ok()).toBeTruthy();
      for (let index = 1; index <= 24; index++) {
        const saved = await request.post('/media/api/library', {
          data: { kind: 'book', title: `Harbor guide ${String(index).padStart(2, '0')}`, status: 'want' },
        });
        expect(saved.ok(), await saved.text()).toBeTruthy();
      }
      const collection = '/media/library?kind=book&status=want&sort=title&q=Harbor';
      await page.goto(collection);
      await chooseColorTheme(page, theme);
      await expect(page.getByRole('link', { name: 'Harbor guide 24', exact: true })).toBeAttached();
      await page.evaluate(() => window.scrollTo({ top: 385, behavior: 'instant' }));
      const top = await page.evaluate(() => window.scrollY);
      expect(top).toBeGreaterThan(100);
      await settingsFromAccount(page, touch);
      const back = page.getByRole('link', { name: 'Back to Media library' });
      await expect(back).toHaveAttribute('href', '/media/library?kind=book&status=want&sort=title');
      expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('Harbor');
      await activate(page.getByRole('link', { name: 'Account', exact: true }), touch);
      await expect(page).toHaveURL(/\/settings\/account$/);
      const financeSection = page.getByRole('link', { name: 'Change your vault passphrase, manage locks, or back up and restore encrypted data' });
      await activate(financeSection, touch);
      await expect(page).toHaveURL(/\/settings\/finance$/);
      await page.reload();
      await expect(page.getByText('Finance is locked. Unlock to see settings.', { exact: true })).toBeVisible();
      await activate(back, touch);
      await expect(page).toHaveURL(new URL(collection, page.url()).href);
      await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - top)).toBeLessThan(30);
      await expect(page.locator('.user-menu-toggle button')).toBeFocused();

      const room = '/town/hall?object=progress&scale=1.5';
      await page.goto(room);
      await expect(page.getByRole('heading', { name: 'Progress dial', exact: true })).toBeVisible();
      await settingsFromAccount(page, touch);
      const backToRoom = page.getByRole('link', { name: 'Back to Town room' });
      await activate(page.getByRole('link', { name: 'Appearance', exact: true }), touch);
      await activate(backToRoom, touch);
      await expect(page).toHaveURL(new URL(room, page.url()).href);
      await expect(page.getByRole('heading', { name: 'Progress dial', exact: true })).toBeVisible();
      const selected = page.locator('a[data-object="progress"][aria-current="true"]');
      await expect(selected).toBeFocused();
    });
  });
}

test('Travel time off guards hours and carries the Terminal return through Flight schedules', async ({ page }) => {
  await page.goto('/travel/terminal?object=desk');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await settingsFromAccount(page, false);
  await page.getByRole('link', { name: 'Travel time off' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Travel time off' })).toBeFocused();
  const main = page.getByRole('main');
  await expect(main.getByLabel('New FlightAware API key')).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'PTO policy' })).toHaveAttribute('href', '/travel/pto');
  const hours = main.getByLabel('Hours in a workday');
  await hours.fill('7.25');
  const connection = main.getByRole('link', { name: 'Flight schedules' });
  await connection.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(connection).toBeFocused();
  await expect(page).toHaveURL(/\/settings\/travel$/);
  await expect(hours).toHaveValue('7.25');
  await connection.press('Enter');
  await dialog.getByRole('button', { name: 'Leave settings' }).click();
  await expect(page).toHaveURL(/\/settings\/connections$/);
  await page.reload();
  await expect(main.getByLabel('New FlightAware API key')).toBeVisible();
  await expect(hours).toHaveCount(0);
  await main.getByRole('link', { name: 'Back to Travel' }).click();
  await expect(page).toHaveURL(/\/travel\/terminal\?object=desk$/);
});

test('keeps a connector draft on cancel and returns to the task after confirming', async ({ page }) => {
  await page.goto('/travel');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await settingsFromAccount(page, false);
  await page.getByRole('link', { name: 'Flight schedules' }).click();
  const draft = page.getByLabel('New FlightAware API key');
  await draft.fill('synthetic-keep-on-cancel');
  const back = page.getByRole('link', { name: 'Back to Travel' });
  await back.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page).toHaveURL(/\/settings\/connections$/);
  await expect(draft).toHaveValue('synthetic-keep-on-cancel');
  await back.click();
  await dialog.getByRole('button', { name: 'Leave settings' }).click();
  await expect(page).toHaveURL(/\/travel$/);
  await expect(page.locator('.user-menu-toggle button')).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('link', { name: 'Back to Travel' })).toBeVisible();
});

test('direct, expired and unrelated-owner Settings entries return safely at 320px with large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/settings/appearance');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const home = page.getByRole('link', { name: 'Back to Hub' });
  await expect(home).toBeInViewport();
  expect((await home.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await home.click();
  await expect(page).toHaveURL(/\/hub$/);

  for (const invalidation of ['expired', 'owner', 'unknown'] as const) {
    await page.goto('/media/library');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await settingsFromAccount(page, false);
    await expect(page.getByRole('link', { name: 'Back to Media library' })).toBeVisible();
    await page.evaluate(mode => {
      const state = history.state;
      const origin = state.suiteReturnSource;
      if (mode === 'expired') origin.settings.expiresAt = Date.now() - 1;
      else if (mode === 'owner') origin.owner += 1;
      else origin.path = 'https://example.test/private';
      history.replaceState(state, '');
    }, invalidation);
    await page.reload();
    await expect(home).toHaveAttribute('href', '/hub');
    await home.click();
    await expect(page).toHaveURL(/\/hub$/);
  }
});

test('signing out clears the connection settings while a key save is pending', async ({ page }) => {
  await page.route('**/travel/api/settings', route => route.fulfill({
    json: {
      flightaware: { source: 'database', configured: true, personal: true, last4: 'A791' },
      pto: { hours_per_day: '8', sick_prompt_dismissed: false },
    },
  }));
  let releaseSave!: () => void;
  let releaseLogout!: () => void;
  const save = new Promise<void>(resolve => { releaseSave = resolve; });
  const logout = new Promise<void>(resolve => { releaseLogout = resolve; });
  await page.route('**/travel/api/settings/flightaware', async route => {
    await save;
    await route.fulfill({ json: { configured: true, source: 'database', last4: 'B971' } }).catch(() => undefined);
  });
  await page.route('**/api/auth/logout', async route => {
    await logout;
    // Browser-local clearing is under test. Keep the worker's shared synthetic login available.
    await route.fulfill({ json: { ok: true } }).catch(() => undefined);
  });
  try {
    await page.goto('/settings/connections');
    await expect(page.getByText('Key ending A791')).toBeVisible();
    await page.getByLabel('New FlightAware API key').fill('synthetic-owner-draft-B971');
    const request = page.waitForRequest(req => req.url().endsWith('/travel/api/settings/flightaware') && req.method() === 'PUT');
    await page.getByRole('button', { name: 'Save key' }).click();
    await request;

    const menu = await openUserMenu(page);
    await menu.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Your session ended' })).toBeVisible();
    releaseSave();
    await expect(page.getByText('Key ending A791')).toHaveCount(0);
    await expect(page.getByLabel('New FlightAware API key')).toHaveCount(0);
    await expect(page.getByText('Key saved.', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify([
      history.state, Object.entries(localStorage), Object.entries(sessionStorage),
    ]))).not.toContain('synthetic-owner-draft-B971');
  } finally {
    releaseSave();
    releaseLogout();
  }
});

test('Account points to vault setup before exporting from an unconfigured workspace', async ({ page }) => {
  await page.goto('/settings/account');
  await page.getByRole('link', { name: 'Open holdings export' }).click();
  await expect(page).toHaveURL(url => url.pathname === '/finance/vault/setup'
    && url.searchParams.get('next') === '/finance/imports?start=holdings-export');
  await expect(page.getByRole('heading', { name: 'Create your vault' })).toBeVisible();
});
