import { test, type Page, type Browser } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { syntheticVault } from '../apps/finance/frontend/e2e/synthetic-vault';

const SHOTS = path.join(__dirname, 'screenshots');
const LOG = path.join(__dirname, 'capture-visual2-log.json');
const BASE = process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8873';

type Shot = { name: string; viewport: string; ok: boolean; url?: string; note?: string };
const log: Shot[] = [];

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

function financeSeed() {
  return {
    assets: [
      { id: 1, name: 'Harbor checking', category: 'cash', current_value: 8400, as_of_date: '2026-10-22' },
      { id: 2, name: 'Rainy-day savings', category: 'cash', current_value: 12600, as_of_date: '2026-10-20' },
    ],
    liabilities: [
      { id: 11, name: 'Everyday card', category: 'credit_card', balance_owed: 420, as_of_date: '2026-10-21' },
    ],
    holdings: [
      {
        id: 10, symbol: 'VOO', shares: 8, purchase_price: 410, purchase_date: '2022-01-01',
        current_price: 512.4, price_source: 'live', price_as_of: '2026-10-20T14:38:00Z',
        position_as_of: '2026-10-10', company_name: 'Vanguard 500', account_display: 'Brokerage',
      },
      {
        id: 12, symbol: 'VXUS', shares: 14, purchase_price: 52, purchase_date: '2023-04-12',
        current_price: 61.2, price_source: 'live', price_as_of: '2026-10-20T14:38:00Z',
        position_as_of: '2026-10-10', company_name: 'Vanguard Total International', account_display: 'Brokerage',
      },
    ],
    transactions: [
      { id: 20, date: '2026-10-18', type: 'expense', kind: 'purchase', category: 'Food', amount: 46.2, description: 'BOARDWALK MARKET', merchant: 'Boardwalk Market' },
      { id: 21, date: '2026-10-16', type: 'income', kind: 'income', category: 'Pay', amount: 3600, description: 'Harbor deposit' },
      { id: 22, date: '2026-10-12', type: 'expense', kind: 'purchase', category: 'Transit', amount: 18, description: 'FERRY PASS', merchant: 'Harbor Ferry' },
      { id: 23, date: '2026-10-08', type: 'expense', kind: 'purchase', category: 'Housing', amount: 1200, description: 'Harbor rent payment' },
      { id: 24, date: '2026-12-04', type: 'expense', kind: 'purchase', category: 'Food', amount: 22.4, description: 'HARBOR CAFE', merchant: 'Harbor Cafe' },
      { id: 25, date: '2026-12-11', type: 'expense', kind: 'purchase', category: 'Transit', amount: 9.5, description: 'FERRY PASS', merchant: 'Harbor Ferry' },
    ],
    subscriptions: [
      { id: 30, name: 'Harbor streaming', category: 'entertainment', amount: 15.49, frequency: 'monthly', next_bill_date: '2026-12-28', is_active: true },
    ],
    fixed_expenses: [
      { id: 80, name: 'Harbor rent', category: 'Rent', amount: 1200, frequency: 'monthly', start_date: '2026-01-05', due_day: 5, autopay: true, payment_account: 'Harbor checking', is_active: true },
      { id: 81, name: 'Pier gas', category: 'Utilities', amount: 55, frequency: 'monthly', start_date: '2026-01-12', due_day: 12, autopay: false, is_active: true },
    ],
    job_incomes: [{
      id: 66, employer: 'Harbor Studio', pay_frequency: 'annual', base_pay: 72000,
      payday_frequency: 'monthly', first_pay_date: '2026-01-15',
      effective_date: '2025-11-01', is_active: true,
    }],
  };
}

async function settle(page: Page, ms = 550) {
  await page.waitForLoadState('domcontentloaded');
  await page.locator('main, app-root, body').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function capture(page: Page, name: string, viewport: string, note?: string) {
  const file = path.join(SHOTS, `visual2-${name}-${viewport}.png`);
  try {
    await settle(page);
    await page.screenshot({ path: file, fullPage: false });
    log.push({ name, viewport, ok: true, url: page.url(), note });
  } catch (error) {
    log.push({ name, viewport, ok: false, url: page.url(), note: String(error) });
  }
}

async function visit(
  page: Page,
  route: string,
  name: string,
  viewports: Array<'desktop' | 'mobile'> = ['desktop', 'mobile'],
) {
  for (const viewport of viewports) {
    await page.setViewportSize(VIEWPORTS[viewport]);
    try {
      await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await capture(page, name, viewport);
    } catch (error) {
      log.push({ name, viewport, ok: false, url: route, note: String(error) });
    }
  }
}

function writeLog() {
  fs.writeFileSync(LOG, JSON.stringify(log, null, 2));
}

async function seedTownRich(page: Page) {
  const reset = await page.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  if (!reset.ok()) throw new Error(`town-rich seed failed: ${reset.status()}`);
  await page.goto('/hub');
  const extras = [
    { kind: 'movie', title: 'Synthetic Harbor Film', creator: 'A. Director', year: 2019, status: 'completed' },
    { kind: 'tv', title: 'Synthetic Pier Series', creator: 'B. Showrunner', year: 2021, status: 'in_progress' },
    { kind: 'game', title: 'Synthetic Tide Game', creator: 'C. Studio', year: 2020, status: 'want' },
    { kind: 'book', title: 'Dune', creator: 'Frank Herbert', year: 1965, status: 'in_progress' },
    { kind: 'artist', title: 'Synthetic Quay Quartet', creator: 'Synthetic Quay Quartet', year: 2018, status: 'want' },
  ];
  for (const body of extras) {
    await page.request.post(`${BASE}/media/api/library`, { data: body }).catch(() => {});
  }
}

test.describe.configure({ mode: 'serial' });

test('public, auth, hub, settings, town, pixels, travel, media', async ({ browser }) => {
  fs.mkdirSync(SHOTS, { recursive: true });

  const publicContext = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const publicPage = await publicContext.newPage();
  await publicPage.addInitScript(() => localStorage.setItem('suite-theme', 'light'));

  for (const [route, name] of [
    ['/', 'public-home'],
    ['/home', 'public-home-alias'],
    ['/work', 'public-work'],
    ['/about', 'public-about'],
    ['/secrets', 'public-secrets'],
    ['/unknown-page', 'public-404'],
  ] as const) {
    await visit(publicPage, route, name);
  }

  await publicPage.setViewportSize(VIEWPORTS.desktop);
  await publicPage.goto('/');
  await settle(publicPage);
  await publicPage.keyboard.press('Tab');
  await capture(publicPage, 'public-skip-focus', 'desktop', 'keyboard skip-link focus');

  await publicPage.context().clearCookies();
  await visit(publicPage, '/auth/login', 'auth-login');
  await visit(publicPage, '/auth/signup', 'auth-signup');
  await publicPage.setViewportSize(VIEWPORTS.desktop);
  await publicPage.goto('/auth/login');
  await settle(publicPage);
  const show = publicPage.getByRole('button', { name: /show/i }).first();
  if (await show.count()) {
    await show.click();
    await capture(publicPage, 'auth-login-show', 'desktop', 'password visibility control');
  }
  await publicContext.close();

  const context = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await seedTownRich(page);

  const privateRoutes: Array<[string, string]> = [
    ['/hub', 'hub'],
    ['/hub/agenda', 'hub-agenda'],
    ['/hub/admin', 'hub-admin'],
    ['/settings', 'settings'],
    ['/settings/account', 'settings-account'],
    ['/settings/profile', 'settings-profile'],
    ['/settings/appearance', 'settings-appearance'],
    ['/settings/game', 'settings-game'],
    ['/settings/travel', 'settings-travel'],
    ['/settings/finance', 'settings-finance'],
    ['/settings/keys', 'settings-keys'],
    ['/settings/connections', 'settings-connections'],
    ['/settings/calendars', 'settings-calendars'],
    ['/settings/photos', 'settings-photos'],
    ['/settings/notes', 'settings-notes'],
    ['/town', 'town'],
    ['/town/home/living', 'town-home-living'],
    ['/town/home/study', 'town-home-study'],
    ['/town/home/bedroom', 'town-home-bedroom'],
    ['/town/home/courtyard', 'town-home-courtyard'],
    ['/town/library', 'town-library'],
    ['/town/library/study', 'town-study'],
    ['/town/hall', 'town-hall'],
    ['/town/hall/journal', 'town-hall-journal'],
    ['/town/quests', 'town-quests'],
    ['/town/residents', 'town-residents'],
    ['/town/discoveries', 'town-discoveries'],
    ['/town/workshop', 'town-workshop'],
    ['/town/keepsakes', 'town-keepsakes'],
    ['/town/memory', 'town-memory'],
    ['/town/rhythm', 'town-rhythm'],
    ['/town/clinic', 'town-clinic'],
    ['/town/gym', 'town-gym'],
    ['/town/review', 'town-review'],
    ['/town/world', 'world-legacy'],
    ['/pixels', 'pixels-year'],
    ['/pixels/life', 'pixels-life'],
    ['/pixels/photos', 'pixels-photos'],
    ['/pixels/day?date=2026-10-29', 'pixels-day'],
    ['/travel', 'travel-trips'],
    ['/travel/terminal', 'travel-terminal'],
    ['/travel/trips/new', 'travel-new-trip'],
    ['/travel/memories', 'travel-memories'],
    ['/travel/pto', 'travel-pto'],
    ['/travel/calendar', 'travel-calendar'],
    ['/travel/settings', 'travel-settings'],
    ['/media', 'media-now'],
    ['/media/library', 'media-library'],
    ['/media/library?kind=book', 'media-books'],
    ['/media/library?kind=movie', 'media-movies'],
    ['/media/library?kind=tv', 'media-series'],
    ['/media/library?kind=game', 'media-games'],
    ['/media/library?kind=artist', 'media-music'],
    ['/media/search', 'media-search'],
    ['/media/calendar', 'media-calendar'],
    ['/media/add', 'media-add'],
    ['/finance', 'finance-locked'],
    ['/finance/vault/setup', 'finance-vault-setup'],
    ['/finance/vault/unlock', 'finance-vault-unlock'],
  ];

  for (const [route, name] of privateRoutes) {
    await visit(page, route, name);
  }

  const trips = await page.request.get(`${BASE}/travel/api/trips`);
  if (trips.ok()) {
    const payload = await trips.json();
    const rows = Array.isArray(payload) ? payload : payload.trips || payload.items || [];
    const trip = rows[0];
    if (trip?.id) await visit(page, `/travel/trips/${trip.id}`, 'travel-trip-detail');
    else log.push({ name: 'travel-trip-detail', viewport: 'desktop', ok: false, note: 'no trip id' });
  } else {
    log.push({ name: 'travel-trip-detail', viewport: 'desktop', ok: false, note: `trips ${trips.status()}` });
  }

  const library = await page.request.get(`${BASE}/media/api/library`);
  if (library.ok()) {
    const payload = await library.json();
    const rows = Array.isArray(payload) ? payload : payload.items || payload.entries || [];
    const item = rows.find((row: { title?: string }) => row.title === 'Dune') || rows[0];
    const id = item?.id || item?.entry_id || item?.catalog_id;
    if (id) await visit(page, `/media/item/${id}`, 'media-item-detail');
    else log.push({ name: 'media-item-detail', viewport: 'desktop', ok: false, note: 'no media id' });
  }

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/hub');
  await settle(page);
  const search = page.getByRole('button', { name: 'Search', exact: true });
  if (await search.count()) {
    await search.click();
    await capture(page, 'search-dialog', 'desktop');
    const box = page.getByRole('combobox', { name: 'Search' }).or(page.getByRole('searchbox')).or(page.locator('input[type="search"], input[aria-label="Search"]')).first();
    if (await box.count()) {
      await box.fill('Synthetic');
      await page.waitForTimeout(700);
      await capture(page, 'search-results', 'desktop');
    }
    await page.keyboard.press('Escape');
  } else {
    log.push({ name: 'search-dialog', viewport: 'desktop', ok: false, note: 'Search button missing' });
  }

  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto('/hub');
  await settle(page);
  const searchMobile = page.getByRole('button', { name: 'Search', exact: true });
  if (await searchMobile.count()) {
    await searchMobile.click();
    await capture(page, 'search-dialog', 'mobile');
    await page.keyboard.press('Escape');
  }

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/hub');
  await settle(page);
  const account = page.getByRole('button', { name: /account|synthetic/i }).first();
  if (await account.count()) {
    await account.click();
    await capture(page, 'account-menu', 'desktop');
    await page.keyboard.press('Escape');
  }
  const quick = page.getByRole('button', { name: /quick add/i }).first();
  if (await quick.count()) {
    await quick.click();
    await capture(page, 'hub-quick-add', 'desktop');
    await page.keyboard.press('Escape');
  }
  const filter = page.getByRole('button', { name: /filter/i }).first();
  if (await filter.count()) {
    await filter.click();
    await capture(page, 'hub-filter', 'desktop');
    await page.keyboard.press('Escape');
  }

  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto('/hub');
  await settle(page);
  const switcher = page.getByRole('button', { name: /Switch apps and destinations|Hub/i }).first();
  if (await switcher.count()) {
    await switcher.click();
    await capture(page, 'app-switcher', 'mobile');
    await page.keyboard.press('Escape');
  }
  await page.goto('/finance');
  await settle(page);
  const financeSwitch = page.getByRole('button', { name: /Switch apps and destinations|Finance/i }).first();
  if (await financeSwitch.count()) {
    await financeSwitch.click();
    await capture(page, 'finance-mobile-nav', 'mobile');
    await page.keyboard.press('Escape');
  }

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/town');
  await settle(page, 800);
  const habit = page.getByRole('button', { name: /check|mark|done|complete/i }).first();
  if (await habit.count()) {
    await habit.click();
    await page.waitForTimeout(400);
    await capture(page, 'town-habit-check', 'desktop', 'habit check interaction');
  }
  const today = page.getByRole('button', { name: /today/i }).first();
  if (await today.count()) {
    await page.setViewportSize(VIEWPORTS.mobile);
    await page.goto('/town');
    await settle(page);
    if (await today.count()) {
      await today.click().catch(() => {});
      await capture(page, 'town-today-disclosure', 'mobile');
    }
  }

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/travel/trips/new');
  await settle(page);
  const mode = page.getByRole('button', { name: /manual|plan|flight/i }).first();
  if (await mode.count()) {
    await mode.click();
    await capture(page, 'travel-new-trip-mode', 'desktop');
  }

  await page.goto('/media/add');
  await settle(page);
  const titleField = page.getByLabel(/title/i).first();
  if (await titleField.count()) {
    await titleField.fill('');
    const save = page.getByRole('button', { name: /save|add/i }).first();
    if (await save.count()) {
      await save.click();
      await page.waitForTimeout(400);
      await capture(page, 'media-add-validation', 'desktop');
    }
  }

  await page.goto('/settings/appearance');
  await settle(page);
  const darkBtn = page.getByRole('button', { name: /dark/i }).first();
  if (await darkBtn.count()) {
    await darkBtn.hover();
    await capture(page, 'settings-appearance-hover', 'desktop', 'theme control hover');
  }

  await context.close();
  writeLog();
});

test('empty seeds, life birthday, dark mode', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('suite-theme', 'light'));

  await page.request.post(`${BASE}/e2e/reset?seed=town-empty`);
  await visit(page, '/town', 'town-empty');
  await visit(page, '/hub', 'hub-empty');
  await visit(page, '/media', 'media-now-empty');
  await visit(page, '/travel', 'travel-empty');

  await page.request.post(`${BASE}/e2e/reset?seed=pixels-empty`);
  await visit(page, '/pixels', 'pixels-year-empty');
  await visit(page, '/pixels/life', 'pixels-life-empty');

  await page.request.post(`${BASE}/e2e/reset?seed=pixels-facts`);
  await visit(page, '/pixels/life', 'pixels-life-filled');
  await visit(page, '/pixels', 'pixels-year-facts');
  await visit(page, '/town/library/study', 'town-study-facts');

  await page.addInitScript(() => localStorage.setItem('suite-theme', 'dark'));
  await page.evaluate(() => localStorage.setItem('suite-theme', 'dark'));
  await page.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  await page.goto('/hub');
  for (const body of [
    { kind: 'book', title: 'Dune', creator: 'Frank Herbert', year: 1965, status: 'in_progress' },
    { kind: 'tv', title: 'Synthetic Pier Series', creator: 'B. Showrunner', year: 2021, status: 'in_progress' },
  ]) {
    await page.request.post(`${BASE}/media/api/library`, { data: body }).catch(() => {});
  }
  for (const [route, name] of [
    ['/', 'public-home-dark'],
    ['/hub', 'hub-dark'],
    ['/town', 'town-dark'],
    ['/travel', 'travel-dark'],
    ['/media', 'media-dark'],
    ['/pixels', 'pixels-dark'],
    ['/settings', 'settings-dark'],
    ['/media/library', 'media-library-dark'],
  ] as const) {
    await visit(page, route, name);
  }

  await context.close();
  writeLog();
});

test('unlocked finance with synthetic vault', async ({ browser }) => {
  const emptyContext = await browser.newContext({
    baseURL: `${BASE}/finance/`,
    timezoneId: 'America/Los_Angeles',
  });
  const emptyPage = await emptyContext.newPage();
  await emptyPage.addInitScript(() => {
    localStorage.setItem('suite-theme', 'light');
    localStorage.setItem('finance-auto-price-check:987', 'off');
  });
  const empty = await syntheticVault(emptyPage, {});
  await emptyPage.setViewportSize(VIEWPORTS.desktop);
  await empty.open('/');
  await capture(emptyPage, 'finance-home-empty', 'desktop');
  await emptyPage.setViewportSize(VIEWPORTS.mobile);
  await empty.open('/');
  await capture(emptyPage, 'finance-home-empty', 'mobile');
  await emptyContext.close();

  const seededContext = await browser.newContext({
    baseURL: `${BASE}/finance/`,
    timezoneId: 'America/Los_Angeles',
  });
  const finance = await seededContext.newPage();
  await finance.addInitScript(() => {
    localStorage.setItem('suite-theme', 'light');
    localStorage.setItem('finance-auto-price-check:987', 'off');
  });
  const vault = await syntheticVault(finance, financeSeed());
  vault.setQuote('VOO', { price: 512.4 });
  vault.setQuote('VXUS', { price: 61.2 });

  await finance.setViewportSize(VIEWPORTS.desktop);
  await finance.goto('/finance/vault/unlock');
  await finance.getByRole('heading', { name: /Unlock/ }).waitFor({ timeout: 10_000 }).catch(() => {});
  await capture(finance, 'finance-vault-unlock-form', 'desktop');
  await finance.setViewportSize(VIEWPORTS.mobile);
  await capture(finance, 'finance-vault-unlock-form', 'mobile');

  const financeRoutes: Array<[string, string]> = [
    ['/', 'finance-home'],
    ['/have', 'finance-have'],
    ['/have?t=holdings', 'finance-holdings'],
    ['/have?t=hall', 'finance-hall'],
    ['/have?t=gallery', 'finance-gallery'],
    ['/have?t=study', 'finance-study'],
    ['/spending', 'finance-activity'],
    ['/spending?month=2026-12', 'finance-activity-december'],
    ['/spending?month=2026-10', 'finance-activity-october'],
    ['/spending?t=activity&v=all', 'finance-activity-all'],
    ['/spending?t=calendar', 'finance-calendar'],
    ['/imports', 'finance-imports'],
    ['/bills', 'finance-bills'],
    ['/pay', 'finance-pay'],
    ['/planning', 'finance-planning'],
    ['/planning/retirement', 'finance-planning-retirement'],
    ['/planning/simulation', 'finance-planning-simulation'],
    ['/planning/savings', 'finance-planning-savings'],
    ['/planning/debt', 'finance-planning-debt'],
    ['/planning/projection', 'finance-planning-projection'],
    ['/planning/research', 'finance-planning-research'],
  ];

  for (const viewport of ['desktop', 'mobile'] as const) {
    await finance.setViewportSize(VIEWPORTS[viewport]);
    await vault.open('/');
    for (const [route, name] of financeRoutes) {
      try {
        await vault.open(route);
        await capture(finance, name, viewport);
      } catch (error) {
        log.push({ name, viewport, ok: false, url: route, note: String(error) });
      }
    }
  }

  await finance.setViewportSize(VIEWPORTS.desktop);
  await vault.open('/spending');
  const add = finance.getByRole('button', { name: 'Add transaction', exact: true });
  if (await add.count()) {
    await add.click();
    await capture(finance, 'finance-add-transaction', 'desktop');
    await finance.keyboard.press('Escape');
  }

  await vault.open('/have');
  const addBalance = finance.getByRole('button', { name: /add|balance|account/i }).first();
  if (await addBalance.count()) {
    await addBalance.click().catch(() => {});
    await capture(finance, 'finance-add-balance', 'desktop');
    await finance.keyboard.press('Escape');
  }

  await vault.open('/bills');
  const billRow = finance.locator('table tbody tr, .bill, [data-bill]').first();
  if (await billRow.count()) {
    await billRow.hover().catch(() => {});
    await capture(finance, 'finance-bills-hover', 'desktop');
  }

  await finance.goto('/town/clinic');
  await capture(finance, 'town-clinic-vault', 'desktop');
  await finance.setViewportSize(VIEWPORTS.mobile);
  await finance.goto('/town/clinic');
  await capture(finance, 'town-clinic-vault', 'mobile');
  await finance.setViewportSize(VIEWPORTS.desktop);
  await finance.goto('/town/gym');
  await capture(finance, 'town-gym-vault', 'desktop');
  await finance.setViewportSize(VIEWPORTS.mobile);
  await finance.goto('/town/gym');
  await capture(finance, 'town-gym-vault', 'mobile');
  await finance.setViewportSize(VIEWPORTS.desktop);
  await finance.goto('/town/review');
  await capture(finance, 'town-review-vault', 'desktop');

  await finance.evaluate(() => localStorage.setItem('suite-theme', 'dark'));
  await finance.reload();
  await vault.open('/');
  await finance.setViewportSize(VIEWPORTS.desktop);
  await capture(finance, 'finance-home-dark', 'desktop');
  await finance.setViewportSize(VIEWPORTS.mobile);
  await vault.open('/');
  await capture(finance, 'finance-home-dark', 'mobile');
  await finance.setViewportSize(VIEWPORTS.desktop);
  await vault.open('/have?t=holdings');
  await capture(finance, 'finance-holdings-dark', 'desktop');

  await seededContext.close();
  writeLog();
});
