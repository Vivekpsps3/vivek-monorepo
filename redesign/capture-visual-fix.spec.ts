import { test, type Page } from '@playwright/test';
import path from 'node:path';
import { syntheticVault } from '../apps/finance/frontend/e2e/synthetic-vault';

const SHOTS = path.join(__dirname, 'screenshots');
const BASE = process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8871';

async function capture(page: Page, name: string, viewport: 'desktop' | 'mobile') {
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, `visual-${name}-${viewport}.png`), fullPage: false });
}

test('recapture dark, media now, activity, vault unlock', async ({ browser }) => {
  const media = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const page = await media.newPage();
  await page.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await page.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  await page.goto('/hub');
  for (const body of [
    { kind: 'book', title: 'Dune', creator: 'Frank Herbert', year: 1965, status: 'in_progress' },
    { kind: 'tv', title: 'Synthetic Pier Series', creator: 'B. Showrunner', year: 2021, status: 'in_progress' },
  ]) {
    await page.request.post(`${BASE}/media/api/library`, { data: body });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/media');
  await capture(page, 'media-now', 'desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/media');
  await capture(page, 'media-now', 'mobile');
  await media.close();

  const dark = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const darkPage = await dark.newPage();
  await darkPage.addInitScript(() => localStorage.setItem('suite-theme', 'dark'));
  await darkPage.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  for (const [route, name] of [
    ['/hub', 'hub-dark'],
    ['/town', 'town-dark'],
    ['/travel', 'travel-dark'],
    ['/media', 'media-dark'],
    ['/pixels', 'pixels-dark'],
    ['/', 'public-home-dark'],
  ] as const) {
    await darkPage.setViewportSize({ width: 1280, height: 800 });
    await darkPage.goto(route);
    await capture(darkPage, name, 'desktop');
    await darkPage.setViewportSize({ width: 390, height: 844 });
    await darkPage.goto(route);
    await capture(darkPage, name, 'mobile');
  }
  await dark.close();

  const finance = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const financePage = await finance.newPage();
  await financePage.addInitScript(() => {
    localStorage.setItem('suite-theme', 'light');
    localStorage.setItem('finance-auto-price-check:987', 'off');
  });
  const vault = await syntheticVault(financePage, {
    assets: [{ id: 1, name: 'Harbor checking', category: 'cash', current_value: 8400, as_of_date: '2026-10-22' }],
    holdings: [{
      id: 10, symbol: 'VOO', shares: 8, purchase_price: 410, purchase_date: '2022-01-01',
      current_price: 512.4, price_source: 'live', price_as_of: '2026-10-20T14:38:00Z',
      position_as_of: '2026-10-10', company_name: 'Vanguard 500',
    }],
    transactions: [
      { id: 20, date: '2026-10-18', type: 'expense', kind: 'purchase', category: 'Food', amount: 46.2, description: 'BOARDWALK MARKET', merchant: 'Boardwalk Market' },
      { id: 21, date: '2026-10-16', type: 'income', kind: 'income', category: 'Pay', amount: 3600, description: 'Harbor deposit' },
    ],
  });
  await financePage.setViewportSize({ width: 1280, height: 800 });
  await financePage.goto('/finance/vault/unlock');
  await financePage.getByRole('heading', { name: /Unlock/ }).waitFor({ timeout: 10_000 });
  await capture(financePage, 'finance-vault-unlock', 'desktop');
  await financePage.setViewportSize({ width: 390, height: 844 });
  await capture(financePage, 'finance-vault-unlock', 'mobile');

  await vault.open('/spending?t=activity&v=all');
  await financePage.setViewportSize({ width: 1280, height: 800 });
  await capture(financePage, 'finance-activity-all', 'desktop');
  await financePage.setViewportSize({ width: 390, height: 844 });
  await capture(financePage, 'finance-activity-all', 'mobile');

  await financePage.evaluate(() => localStorage.setItem('suite-theme', 'dark'));
  await financePage.addInitScript(() => localStorage.setItem('suite-theme', 'dark'));
  await finance.close();

  const financeDark = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const fd = await financeDark.newPage();
  await fd.addInitScript(() => {
    localStorage.setItem('suite-theme', 'dark');
    localStorage.setItem('finance-auto-price-check:987', 'off');
  });
  const darkVault = await syntheticVault(fd, {
    assets: [{ id: 1, name: 'Harbor checking', category: 'cash', current_value: 8400, as_of_date: '2026-10-22' }],
    holdings: [{
      id: 10, symbol: 'VOO', shares: 8, purchase_price: 410, purchase_date: '2022-01-01',
      current_price: 512.4, price_source: 'live', company_name: 'Vanguard 500',
    }],
  });
  await fd.setViewportSize({ width: 1280, height: 800 });
  await darkVault.open('/');
  await capture(fd, 'finance-home-dark', 'desktop');
  await fd.setViewportSize({ width: 390, height: 844 });
  await darkVault.open('/');
  await capture(fd, 'finance-home-dark', 'mobile');
  await financeDark.close();
});
