import { test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { syntheticVault } from '../apps/finance/frontend/e2e/synthetic-vault';

const SHOTS = path.join(__dirname, 'screenshots');
const BASE = process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8871';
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
    ],
    subscriptions: [
      { id: 30, name: 'Harbor streaming', category: 'entertainment', amount: 15.49, frequency: 'monthly', next_bill_date: '2026-10-28', is_active: true },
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

async function settle(page: Page) {
  await page.waitForLoadState('domcontentloaded');
  await page.locator('main, app-root, body').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(700);
}

async function capture(page: Page, name: string, viewport: 'desktop' | 'mobile') {
  await settle(page);
  await page.screenshot({ path: path.join(SHOTS, `visual-${name}-${viewport}.png`), fullPage: false });
}

test.describe.configure({ mode: 'serial' });

test('remaining suite screens', async ({ browser }) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const publicContext = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const publicPage = await publicContext.newPage();
  await publicPage.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await publicPage.setViewportSize(VIEWPORTS.desktop);
  await publicPage.goto('/auth/login');
  await publicPage.getByRole('heading', { name: 'Sign in' }).waitFor();
  await capture(publicPage, 'auth-login', 'desktop');
  await publicContext.close();

  const context = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await page.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  await page.goto('/hub');

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/media');
  await page.getByRole('heading', { name: 'In progress' }).waitFor({ timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await capture(page, 'media-now', 'desktop');
  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto('/media');
  await page.waitForTimeout(1200);
  await capture(page, 'media-now', 'mobile');

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/travel');
  const openTrip = page.getByRole('link', { name: /Open this trip/ }).first();
  await openTrip.waitFor({ timeout: 15_000 });
  await openTrip.click();
  await capture(page, 'travel-trip-detail', 'desktop');
  await page.setViewportSize(VIEWPORTS.mobile);
  await capture(page, 'travel-trip-detail', 'mobile');

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/hub');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await capture(page, 'search-dialog', 'desktop');
  await page.getByRole('combobox', { name: 'Search' }).fill('Synthetic');
  await page.waitForTimeout(800);
  await capture(page, 'search-results', 'desktop');
  await page.keyboard.press('Escape');

  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto('/hub');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await capture(page, 'search-dialog', 'mobile');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Switch apps and destinations/ }).click();
  await capture(page, 'app-switcher', 'mobile');

  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/hub');
  const account = page.getByRole('button', { name: /synthetic/i }).first();
  if (await account.count()) {
    await account.click();
    await capture(page, 'account-menu', 'desktop');
  }

  await page.evaluate(() => localStorage.setItem('suite-theme', 'dark'));
  for (const [route, name] of [
    ['/hub', 'hub-dark'],
    ['/town', 'town-dark'],
    ['/travel', 'travel-dark'],
    ['/media', 'media-dark'],
    ['/pixels', 'pixels-dark'],
    ['/', 'public-home-dark'],
  ] as const) {
    for (const viewport of ['desktop', 'mobile'] as const) {
      await page.setViewportSize(VIEWPORTS[viewport]);
      await page.goto(route);
      await capture(page, name, viewport);
    }
  }

  await context.close();
});

test('unlocked finance screens', async ({ browser }) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const emptyContext = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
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
  await emptyPage.setViewportSize(VIEWPORTS.desktop);
  await emptyPage.goto('/finance/vault/unlock');
  await emptyPage.getByRole('heading', { name: /Unlock/ }).waitFor({ timeout: 10_000 }).catch(() => {});
  await capture(emptyPage, 'finance-vault-unlock', 'desktop');
  await emptyContext.close();

  const context = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('suite-theme', 'light');
    localStorage.setItem('finance-auto-price-check:987', 'off');
  });
  const vault = await syntheticVault(page, financeSeed());
  vault.setQuote('VOO', { price: 512.4 });
  vault.setQuote('VXUS', { price: 61.2 });

  const routes: Array<[string, string]> = [
    ['/', 'finance-home'],
    ['/have', 'finance-have'],
    ['/have?t=holdings', 'finance-holdings'],
    ['/have?t=hall', 'finance-hall'],
    ['/have?t=gallery', 'finance-gallery'],
    ['/have?t=study', 'finance-study'],
    ['/spending', 'finance-activity'],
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
    await page.setViewportSize(VIEWPORTS[viewport]);
    await vault.open('/');
    for (const [route, name] of routes) {
      await vault.open(route);
      await capture(page, name, viewport);
    }
  }

  await page.setViewportSize(VIEWPORTS.desktop);
  await vault.open('/spending');
  const add = page.getByRole('button', { name: 'Add transaction', exact: true });
  if (await add.count()) {
    await add.click();
    await capture(page, 'finance-add-transaction', 'desktop');
    await page.keyboard.press('Escape');
  }

  await page.evaluate(() => localStorage.setItem('suite-theme', 'dark'));
  await vault.open('/');
  await capture(page, 'finance-home-dark', 'desktop');
  await page.setViewportSize(VIEWPORTS.mobile);
  await vault.open('/');
  await capture(page, 'finance-home-dark', 'mobile');
  await context.close();
});
