import { test } from '@playwright/test';
import path from 'node:path';
import { syntheticVault } from '../apps/finance/frontend/e2e/synthetic-vault';

const SHOTS = path.join(__dirname, 'screenshots');
const BASE = process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8873';

test('recapture finance home dark', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: `${BASE}/finance/`,
    timezoneId: 'America/Los_Angeles',
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('suite-theme', 'dark');
    localStorage.setItem('finance-auto-price-check:987', 'off');
  });
  const vault = await syntheticVault(page, {
    assets: [
      { id: 1, name: 'Harbor checking', category: 'cash', current_value: 8400, as_of_date: '2026-10-22' },
      { id: 2, name: 'Rainy-day savings', category: 'cash', current_value: 12600, as_of_date: '2026-10-20' },
    ],
    liabilities: [
      { id: 11, name: 'Everyday card', category: 'credit_card', balance_owed: 420, as_of_date: '2026-10-21' },
    ],
    holdings: [{
      id: 10, symbol: 'VOO', shares: 8, purchase_price: 410, purchase_date: '2022-01-01',
      current_price: 512.4, price_source: 'live', price_as_of: '2026-10-20T14:38:00Z',
      position_as_of: '2026-10-10', company_name: 'Vanguard 500',
    }],
    transactions: [
      { id: 24, date: '2026-12-04', type: 'expense', kind: 'purchase', category: 'Food', amount: 22.4, description: 'HARBOR CAFE', merchant: 'Harbor Cafe' },
    ],
  });
  vault.setQuote('VOO', { price: 512.4 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await vault.open('/');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SHOTS, 'visual2-finance-home-dark-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await vault.open('/');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SHOTS, 'visual2-finance-home-dark-mobile.png') });
  await context.close();
});
