import { createHash } from 'node:crypto';
import { test, expect, frozenNow, frozenToday } from './frozen-clock';
import { moneyText } from './money-text';
import { field, syntheticVault } from './synthetic-vault';

const today = frozenToday;
const nativeHoverTitleSelector = 'ui-card[title], ui-page-header[title], ui-empty-state[title], nav [title], ui-button[title], button[title], a[title]';
const expectQuoteRequests = async (vault: Awaited<ReturnType<typeof syntheticVault>>, symbols: string[]) => {
  await expect.poll(() => vault.quoteRequests.map(symbol => symbol.toUpperCase()).sort()).toEqual([...symbols].sort());
};
const expectHoldingPrice = async (vault: Awaited<ReturnType<typeof syntheticVault>>, symbol: string, price: number) => {
  await expect.poll(() => vault.data('holdings').find(row => row.symbol.toUpperCase() === symbol.toUpperCase())?.current_price)
    .toBe(price);
};
const seed = () => ({
  assets: [{ id: 10, name: 'Checking', category: 'cash', current_value: 1000, as_of_date: '2026-01-01' }],
  liabilities: [{ id: 11, name: 'Card balance', category: 'credit_card', balance_owed: 100, as_of_date: '2026-01-01' }],
  holdings: [{ id: 12, symbol: 'VOO', shares: 1, purchase_price: 80, purchase_date: '2026-01-01', current_price: 100, price_source: 'manual' }],
  transactions: [
    { id: 20, date: today(), type: 'expense', kind: 'purchase', category: 'Food', amount: 100, description: 'SOURCE GROCERY', merchant: 'Grocery' },
    { id: 21, date: today(), type: 'expense', kind: 'refund', category: 'Food', amount: 25, description: 'SOURCE REFUND', merchant: 'Grocery' },
    { id: 22, date: today(), type: 'income', kind: 'income', category: 'Salary', amount: 200, description: 'Paycheck' },
    { id: 23, date: today(), type: 'expense', kind: 'payment', category: 'Card', amount: 500, description: 'AUTOPAY PAYMENT' },
    { id: 24, date: today(), type: 'income', kind: 'ambiguous_credit', category: 'Unresolved', amount: 30, description: 'UNKNOWN CREDIT' },
  ],
});

function spendingPlanSeed(gap = false) {
  const now = frozenNow();
  const periods = Array.from({ length: 3 }, (_, index) => {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3 + index, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    return { start: first.toISOString().slice(0, 10), end: last.toISOString().slice(0, 10) };
  });
  return {
    bank_accounts: [{ id: 40, bank_slug: 'chase', account_mask: 'card', account_key: 'card', display_name: 'Daily card', confirmed: true }],
    import_batches: periods.map((period, index) => ({
      id: 50 + index, record_type: 'bank_receipt', bank_slugs: ['chase'], filenames: [`month-${index}.csv`],
      status: 'complete', started_at: period.start, completed_at: period.end, selected_row_count: 2,
      inserted_count: 2, unresolved: [], account_displays: ['Daily card'],
      coverage: [{ account_key: 'card', account_display: 'Daily card', confirmed: true,
        start_date: gap && index === 1 ? period.start.slice(0, 8) + '02' : period.start, end_date: period.end }],
    })),
    transactions: periods.flatMap((period, index) => [
      { id: 60 + index * 2, date: period.start, type: 'expense', kind: 'purchase', category: 'Food', amount: 30, description: 'Covered groceries', bank_account_key: 'card' },
      { id: 61 + index * 2, date: period.start, type: 'expense', kind: 'refund', category: 'Food', amount: 3, description: 'Covered refund', bank_account_key: 'card' },
    ]),
    fixed_expenses: [{ id: 80, name: 'Fixed commitment', category: 'utilities', amount: 10, frequency: 'monthly', start_date: periods[0].start, is_active: true }],
  };
}

function dateAtOffset(date: Date, offset: number, day: number): string {
  const month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
  const lastDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  return `${month.toISOString().slice(0, 7)}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function shiftIsoDate(value: string, days: number): string {
  const shifted = new Date(`${value}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function legacyChaseDedupeKey(date: string, amount: number, description: string): string {
  const normalizedDescription = description.trim().replace(/\s+/g, ' ').toLowerCase();
  const normalizedAmount = (Math.round(amount * 100) / 100).toFixed(2);
  return createHash('sha256')
    .update(['chase', 'chase', date, normalizedAmount, normalizedDescription].join('|'))
    .digest('hex');
}

test('empty vault supports keyboard transaction entry and a failed save can be retried', async ({ page }) => {
  const vault = await syntheticVault(page);
  await vault.open('/spending?t=activity');
  const add = page.locator('ui-page-header').getByRole('button', { name: 'Add transaction', exact: true });
  await expect(add).toBeVisible();
  await add.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add transaction' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Date', { exact: true })).toBeFocused();
  await dialog.getByLabel('Category', { exact: true }).fill('Food');
  await dialog.getByLabel('Amount', { exact: true }).fill('12.50');
  await dialog.getByLabel('Description (optional)', { exact: true }).fill('Keyboard purchase');
  vault.failNextWrites();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect.poll(() => vault.mutations.length).toBe(1);
  expect(vault.data('transactions')).toHaveLength(0);
  await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(vault.data('transactions')).toHaveLength(1);
  expect(vault.data('transactions')[0].description).toBe('Keyboard purchase');
  expect(vault.mutations.every(change => !JSON.stringify(change.body).includes('Keyboard purchase'))).toBe(true);
  await vault.reload();
  await expect(page.getByText('Keyboard purchase', { exact: true }).first()).toBeVisible();
});

test('recorded totals count refunds and exclude payments and unresolved credits on Home, Activity and Calendar', async ({ page }) => {
  const vault = await syntheticVault(page, seed());
  await vault.open('/');
  await expectQuoteRequests(vault, ['VOO']);
  await expectHoldingPrice(vault, 'VOO', 125);
  const activity = page.locator('.home-tile--activity');
  await expect(activity).toContainText(moneyText('$200.00'));
  await expect(activity).toContainText(moneyText('$75.00'));
  await expect(page.locator('.home-tile').filter({ hasText: 'Net worth' })).toContainText(moneyText('$1,025.00'));
  await vault.open('/spending?t=activity');
  await expect(page.locator('.month-total--expense')).toContainText(moneyText('$75.00'));
  await expect(page.locator('.month-total--income')).toContainText(moneyText('$200.00'));
  await vault.open('/spending?t=calendar');
  await expect(page.locator('.month-total--expense')).toContainText(moneyText('$75.00'));
  await expect(page.locator('.month-totals')).toContainText(moneyText('$200.00'));
  expect(vault.data('holdings')[0].current_price).toBe(125);
  expect(vault.data('holdings')[0].quote_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(vault.data('holdings')[0].quote_date! <= today()).toBe(true);
  expect(vault.data('assets')[0].current_value).toBe(1000);
  expect(vault.data('holdings')[0].shares).toBe(1);
});

test('Spending opens on Activity without review controls and Home has no review queue', async ({ page }) => {
  const oldDate = shiftIsoDate(today(), -45);
  const vault = await syntheticVault(page, {
    assets: [{ id: 10, name: 'Checking', category: 'cash', current_value: 1000, as_of_date: oldDate }],
    liabilities: [{ id: 11, name: 'Card balance', category: 'credit_card', balance_owed: 100, as_of_date: oldDate }],
    transactions: [{ id: 20, date: today(), type: 'expense', kind: 'purchase', category: 'Food', amount: 20,
      description: 'Older card record', reviewed: false }],
  });

  await vault.open('/spending');
  await expect(page.getByRole('link', { name: 'Activity', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('app-spending-hub').getByRole('link', { name: 'Imports', exact: true })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Imports', exact: true })).toHaveAttribute('href', '/finance/imports');
  await expect(page.locator('app-transactions')).toBeVisible();
  await expect(page.locator(nativeHoverTitleSelector)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Review', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reviewed', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: /review/i })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Older card record' })).toContainText(moneyText('$20.00'));

  await vault.open('/');
  await expect(page.locator('.review-queue-card')).toHaveCount(0);
  await expect(page.locator(nativeHoverTitleSelector)).toHaveCount(0);
  await expect(page.locator('.home-tile').filter({ hasText: 'Net worth' })).toContainText(moneyText('$900.00'));
  expect(vault.data('transactions')[0]).toMatchObject({ description: 'Older card record', amount: 20 });

  await vault.open('/planning');
  await expect(page.locator(nativeHoverTitleSelector)).toHaveCount(0);
});

test('Charts show one cashflow and do not change financial records', async ({ page }) => {
  const now = frozenNow();
  const monthStart = dateAtOffset(now, 0, 1);
  const vault = await syntheticVault(page, {
    ...seed(),
    fixed_expenses: [{ id: 80, name: 'Monthly bill', category: 'Utilities', amount: 10, frequency: 'monthly',
      start_date: monthStart, due_day: 1, autopay: true, payment_account: 'Checking', is_active: true }],
    subscriptions: [{ id: 81, name: 'Annual subscription', category: 'Software', amount: 120, frequency: 'annual',
      next_bill_date: today(), payment_account: 'Card', is_active: true }],
  });
  const initialData = {
    assets: vault.data('assets'),
    liabilities: vault.data('liabilities'),
    holdings: vault.data('holdings'),
    transactions: vault.data('transactions'),
  };
  await vault.open('/');
  await expectQuoteRequests(vault, ['VOO']);
  await expectHoldingPrice(vault, 'VOO', 125);
  await expect(page.locator('.home-tile').filter({ hasText: 'Net worth' })).toContainText(moneyText('$1,025.00'));
  const refreshedData = {
    assets: vault.data('assets'),
    liabilities: vault.data('liabilities'),
    holdings: vault.data('holdings'),
    transactions: vault.data('transactions'),
  };
  const quoteRequestCount = vault.quoteRequests.length;
  const mutationCount = vault.mutations.length;

  const charts = page.locator('app-charts');
  const note = charts.locator('.chart-note');
  await expect(charts.getByRole('button', { name: 'Recorded', exact: true })).toHaveCount(0);
  await expect(charts.getByRole('button', { name: 'Scheduled', exact: true })).toHaveCount(0);
  await expect(note).toContainText(moneyText('Income $200.00'));
  await expect(note).toContainText(moneyText('Spending $205.00'));
  await expect(note).toContainText('counted once');
  await charts.getByRole('button', { name: 'Show as table' }).first().click();
  const currentMonthRow = charts.getByRole('table', { name: 'Monthly cashflow' }).getByRole('row').last();
  await expect(currentMonthRow).toContainText(moneyText('$205.00'));
  expect(vault.mutations).toHaveLength(mutationCount);
  expect(vault.quoteRequests).toHaveLength(quoteRequestCount);
  expect(vault.data('assets')).toEqual(refreshedData.assets);
  expect(vault.data('liabilities')).toEqual(refreshedData.liabilities);
  expect(vault.data('holdings')).toEqual(refreshedData.holdings);
  expect(vault.data('transactions')).toEqual(refreshedData.transactions);
  expect(refreshedData).not.toEqual(initialData);
});

test('Upcoming commitments are date sorted and show account, autopay and frequency', async ({ page }) => {
  const soon = shiftIsoDate(today(), 2);
  const later = shiftIsoDate(today(), 5);
  const vault = await syntheticVault(page, {
    fixed_expenses: [{ id: 80, name: 'Internet bill', category: 'Utilities', amount: 60, frequency: 'monthly',
      start_date: later, due_day: null, autopay: false, payment_account: 'Everyday checking', is_active: true }],
    subscriptions: [{ id: 81, name: 'Cloud storage', category: 'Software', amount: 120, frequency: 'annual',
      next_bill_date: soon, payment_account: 'Travel card', is_active: true }],
  });
  await vault.open('/bills');

  const commitments = page.getByRole('table', { name: 'Bills and subscriptions' });
  const rows = commitments.getByRole('row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText('Cloud storage');
  await expect(rows.nth(1)).toContainText('Travel card');
  await expect(rows.nth(1)).toContainText('Upcoming');
  await expect(rows.nth(1)).not.toContainText('Manual');
  await expect(rows.nth(1)).not.toContainText('Autopay');
  await expect(rows.nth(1)).toContainText('Annual');
  await expect(rows.nth(1)).toContainText(moneyText('$120.00'));
  await expect(rows.nth(2)).toContainText('Internet bill');
  await expect(rows.nth(2)).toContainText('Everyday checking');
  await expect(rows.nth(2)).toContainText('Manual');
  await expect(rows.nth(2)).toContainText('Monthly');
  await expect(rows.nth(2)).toContainText(moneyText('$60.00'));
});

test('Calendar keeps its selected date when opening Add transaction', async ({ page }) => {
  const vault = await syntheticVault(page);
  await vault.open('/spending?t=calendar');
  const selected = `${today().slice(0, 8)}05`;
  await page.locator(`[data-date="${selected}"]`).click();
  await page.getByRole('link', { name: /^Add transaction on / }).click();
  const dialog = page.getByRole('dialog', { name: 'Add transaction' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Date', { exact: true })).toHaveValue(selected);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('summaries include transactions beyond 5,000 while visible rows remain paginated', async ({ page }) => {
  test.setTimeout(60_000);
  const rows = Array.from({ length: 5_101 }, (_, index) => ({
    id: index + 1, date: today(), type: 'expense', category: 'Food', amount: 1,
    description: `Purchase ${index}`,
  }));
  const vault = await syntheticVault(page, { transactions: rows });
  await vault.open('/');
  await expect(page.locator('.home-tile--activity')).toContainText(moneyText('$5,101.00'), { timeout: 30_000 });
  await vault.open('/spending?t=activity');
  await expect(page.locator('.month-total--expense')).toContainText(moneyText('$5,101.00'), { timeout: 30_000 });
  expect(await page.locator('tbody tr').count()).toBeLessThan(5_101);
});

test('legacy spending links translate to Activity filters and direct destinations stay accessible', async ({ page }) => {
  const vault = await syntheticVault(page, seed());
  await vault.open('/spending?t=pay', page, '/spending?t=activity&v=income');
  const nav = page.getByRole('navigation', { name: 'Finance sections' });
  await expect(nav.getByRole('link', { name: 'Activity', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Imports', exact: true })).toHaveAttribute('href', '/finance/imports');
  await expect(page).toHaveURL(/v=income/);
  await expect(page.getByRole('heading', { name: 'Work income', exact: true })).toBeVisible();
  await vault.open('/spending?t=spend', page, '/spending?t=activity&v=spending');
  await expect(page).toHaveURL(/v=spending/);
  await expect(page.getByRole('heading', { name: 'Work income', exact: true })).toHaveCount(0);
  await vault.open('/planning');
  const tools = page.getByRole('navigation', { name: 'Planning tools', exact: true });
  for (const label of ['Retirement', 'Simulation', 'Savings', 'Debt', 'Projection', 'Stock research']) {
    await expect(tools.getByRole('link', { name: label })).toBeVisible();
  }
});

test('planning accepts only covered selected spending and persists its composition without changing actual balances', async ({ page }) => {
  const vault = await syntheticVault(page, { ...spendingPlanSeed(), assets: seed().assets });
  await vault.open('/planning');
  await page.getByRole('combobox', { name: 'Spending basis', exact: true }).selectOption('components');
  await expect(field(page, 'Fixed annual spending')).toHaveValue('120');
  await field(page, 'Irregular annual spending').fill('600');
  await page.locator('details.spending-suggestion-details > summary').click({ position: { x: 8, y: 8 } });
  await page.getByLabel('Select account Daily card', { exact: true }).check();
  await page.getByLabel('Select category Food', { exact: true }).check();
  await expect(page.locator('.spending-suggestion-result')).toContainText(moneyText('$324'));
  expect(vault.data('planning_profiles')).toHaveLength(0);
  await expect(field(page, 'Variable annual spending')).toHaveValue('0');
  vault.failWriteIn('planning_profiles');
  await page.getByRole('button', { name: 'Accept spending suggestion', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Accept spending suggestion', exact: true })).toBeEnabled();
  expect(vault.data('planning_profiles')).toHaveLength(0);
  await expect(field(page, 'Variable annual spending')).toHaveValue('0');
  await page.getByRole('button', { name: 'Accept spending suggestion', exact: true }).click();
  await expect(field(page, 'Variable annual spending')).toHaveValue('324');
  await expect(page.getByLabel('Composed annual spending', { exact: true })).toContainText(moneyText('$1,044'));
  const stored = vault.data('planning_profiles')[0];
  const payload = typeof stored.payload_json === 'string' ? JSON.parse(stored.payload_json) : stored.payload;
  expect(payload.spending_mode).toBe('components');
  expect(payload.spending_components).toMatchObject({ fixed_annual: 120, variable_annual: 324, irregular_annual: 600 });
  expect(payload.spending_acceptance).toBeTruthy();
  expect(vault.data('assets')[0].current_value).toBe(1000);
  expect(vault.data('transactions')).toHaveLength(6);
});

test('a coverage gap prevents a planning estimate and preserves a legacy manual profile', async ({ page }) => {
  const vault = await syntheticVault(page, { ...spendingPlanSeed(true), planning_profiles: [{
    id: 90, name: 'Legacy manual plan', base_currency: 'USD', payload_json: JSON.stringify({ annual_spending: 7777 }),
  }] });
  await vault.open('/planning/simulation');
  await expect(page.getByRole('heading', { level: 1, name: 'Simulation' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Simulation', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('combobox', { name: 'Load saved inputs', exact: true }).selectOption('90');
  const spending = page.locator('summary').filter({ hasText: 'Yearly spending' });
  await expect(spending).toContainText('7,777');
  await spending.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Spending basis', exact: true })).toHaveValue('manual');
  await expect(field(page, 'Manual annual spending')).toHaveValue('7777');
  await page.locator('details.spending-suggestion-details > summary').click({ position: { x: 8, y: 8 } });
  await page.getByLabel('Select account Daily card', { exact: true }).check();
  await page.getByLabel('Select category Food', { exact: true }).check();
  await expect(page.getByText(/Coverage is incomplete/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept spending suggestion', exact: true })).toBeDisabled();
  await expect(field(page, 'Manual annual spending')).toHaveValue('7777');
  expect(JSON.parse(vault.data('planning_profiles')[0].payload_json).annual_spending).toBe(7777);
});

test('Fidelity market values survive an interrupted replacement and explicit refresh follows automatic entry quotes', async ({ page }) => {
  const initial = seed();
  const vault = await syntheticVault(page, {
    ...initial,
    brokerage_accounts: [{ id: 30, broker_slug: 'fidelity', broker_name: 'Fidelity', account_mask: 'Z111', label: 'Fidelity ···Z111' }],
    holdings: [{ ...initial.holdings[0], brokerage_account_id: 30, account_display: 'Fidelity ···Z111' }],
  });
  await vault.open('/have?t=holdings');
  await expectQuoteRequests(vault, ['VOO']);
  await expectHoldingPrice(vault, 'VOO', 125);
  await page.getByRole('button', { name: 'Holdings actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Import from Fidelity', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: /Import from Fidelity/ });
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'positions.csv', mimeType: 'text/csv', buffer: Buffer.from(
      'Account Number,Account Name,Symbol,Quantity,Average Cost Basis,Last Price,Current Value\nZ111,Individual,VOO,2,80,120,240\nZ111,Individual,SPAXX,100,,1,100\n'
    ),
  });
  await dialog.getByRole('button', { name: /Preview/ }).click();
  await expect(dialog.getByRole('table', { name: 'Fidelity import preview' })).toContainText(moneyText('$240'));
  expect(vault.quoteRequests.map(symbol => symbol.toUpperCase())).toEqual(['VOO']);
  vault.failWriteIn('holdings');
  await dialog.getByRole('button', { name: 'Replace', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Replace Fidelity holdings?' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Replace', exact: true }).click();
  await expect.poll(() => vault.data('import_batches').filter(row => row.record_type === 'holding_stage').length).toBe(1);
  expect(vault.data('holdings')).toHaveLength(1);
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('link', { name: 'Home', exact: true }).first().click();
  await expect(page.locator('.home-tile').filter({ hasText: 'Net worth' })).toContainText(moneyText('$1,025.00'));
  await vault.open('/have?t=holdings');
  await page.getByRole('link', { name: 'Finish your Fidelity import', exact: true }).click();
  await expect(page).toHaveURL(/\/finance\/imports$/);
  expect(vault.data('holdings')).toHaveLength(1);
  await page.getByRole('button', { name: 'Resume Fidelity import', exact: true }).click();
  await expect.poll(() => vault.data('holdings').map(row => String(row.symbol).toUpperCase()).sort()).toEqual(['SPAXX', 'VOO']);
  expect(vault.quoteRequests.map(symbol => symbol.toUpperCase())).toEqual(['VOO']);
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Holdings', exact: true }).click();
  await expect(page.locator('.summary-card')).toContainText(moneyText('$340.00'));
  await expect(page.locator('app-portfolio')).toContainText(/unavailable|unknown/i);
  expect(vault.quoteRequests.map(symbol => symbol.toUpperCase())).toEqual(['VOO']);
  await page.getByRole('button', { name: 'Holdings actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Refresh prices', exact: true }).click();
  await expect.poll(() => vault.quoteRequests.slice(1).map(symbol => symbol.toUpperCase()).sort()).toEqual(['SPAXX', 'VOO']);
  await expect(page.locator('.summary-card')).toContainText(moneyText('$12,750.00'));
  expect(vault.data('assets')[0].current_value).toBe(1000);
  for (const holding of vault.data('holdings')) {
    expect(holding.quote_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(holding.quote_date! <= today()).toBe(true);
    expect(holding.position_as_of ?? null).toBeNull();
  }
});

test('mapping a legacy Chase transaction is opt-in and keeps a later identical row in a new account', async ({ page }) => {
  const date = '2026-10-01';
  const description = 'SOURCE LEGACY COFFEE';
  const legacy = {
    id: 70, date, type: 'expense', category: 'Food', amount: 10, description,
    merchant: 'Coffee shop', source: 'import',
    dedupe_key: legacyChaseDedupeKey(date, 10, description),
  };
  const vault = await syntheticVault(page, {
    bank_accounts: [{ id: 40, bank_slug: 'chase', account_mask: 'chase', account_key: 'chase-account-a',
      display_name: 'Chase account A', confirmed: true }],
    transactions: [legacy],
  });
  const preservedTransactionFields = {
    date: legacy.date, type: legacy.type, category: legacy.category, amount: legacy.amount,
    description: legacy.description, merchant: legacy.merchant,
  };
  const csv = Buffer.from([
    'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
    `${date},${date},${description},Food,Sale,-10,`,
  ].join('\n'));
  await vault.open('/spending?t=imports', page, '/imports');

  const importButton = page.getByRole('button', { name: 'Import', exact: true });
  await importButton.click();
  let dialog = page.getByRole('dialog', { name: 'Import from bank', exact: true });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'legacy.csv', mimeType: 'text/csv', buffer: csv });
  await dialog.getByLabel('Bank for legacy.csv', { exact: true }).selectOption('chase');
  await dialog.getByRole('combobox', { name: /Account identity for this file/ }).selectOption('40');
  const mapping = dialog.getByRole('checkbox', { name: /Map matching legacy transactions to this account/ });
  await expect(mapping).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Preview all files', exact: true }).click();
  await expect(dialog.locator('.import-summary')).toContainText('1 new · 0 already imported');
  await dialog.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(mapping).toBeVisible();
  await mapping.check();
  await dialog.getByRole('button', { name: 'Preview all files', exact: true }).click();
  await expect(dialog.locator('.import-summary')).toContainText('0 new · 1 already imported');
  const mapAction = dialog.getByRole('button', { name: 'Map 1 legacy transaction', exact: true });
  await expect(mapAction).toBeEnabled();
  await mapAction.click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => vault.data('transactions').find(row => row.id === legacy.id)?.bank_account_key).toBe('chase-account-a');
  expect(vault.data('transactions')).toHaveLength(1);
  expect(vault.data('transactions')[0]).toMatchObject({
    ...preservedTransactionFields,
    bank_account_key: 'chase-account-a',
    account_display: 'Chase account A',
    source_bank: 'chase',
    source_account_mask: 'chase',
  });
  expect(vault.data('transactions')[0].kind).toBeUndefined();

  await importButton.click();
  dialog = page.getByRole('dialog', { name: 'Import from bank', exact: true });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'fresh-account.csv', mimeType: 'text/csv', buffer: csv });
  await dialog.getByLabel('Bank for fresh-account.csv', { exact: true }).selectOption('chase');
  await dialog.getByLabel('Account name', { exact: true }).fill('Chase account B');
  await expect(dialog.getByRole('checkbox', { name: /Map matching legacy transactions to this account/ })).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Preview all files', exact: true }).click();
  await expect(dialog.locator('.import-summary')).toContainText('1 new · 0 already imported');
  await dialog.getByRole('button', { name: 'Import 1 transaction', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => vault.data('transactions').length).toBe(2);

  const mappedLegacy = vault.data('transactions').find(row => row.id === legacy.id)!;
  const freshAccountRow = vault.data('transactions').find(row => row.id !== legacy.id)!;
  expect(mappedLegacy).toMatchObject({
    ...preservedTransactionFields,
    bank_account_key: 'chase-account-a',
    account_display: 'Chase account A',
  });
  expect(mappedLegacy.kind).toBeUndefined();
  expect(freshAccountRow).toMatchObject({
    date, type: 'expense', category: 'Food', amount: 10, description,
    bank_account_key: expect.not.stringMatching(/^chase-account-a$/),
    account_display: 'Chase account B',
    kind: 'purchase',
  });
});

test('bank imports require account identity, resume one receipt, and undo retains edited records', async ({ page }) => {
  const vault = await syntheticVault(page);
  await vault.open('/spending?t=imports', page, '/imports');
  await page.locator('.header-actions').getByRole('button', { name: 'Import', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Import from bank', exact: true });
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(
      `Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n${today()},${today()},SOURCE COFFEE,Food,Sale,-10,\n${today()},${today()},SOURCE BOOK,Shopping,Sale,-20,\n${today()},${today()},MISC CREDIT,Uncategorized,Credit,5,\n`
    ),
  });
  await dialog.getByLabel('Bank for statement.csv', { exact: true }).selectOption('chase');
  await expect(dialog.getByRole('button', { name: 'Preview all files', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Preview all files', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Choose CSV files and select a bank for every file.');
  await dialog.getByLabel('Account name', { exact: true }).fill('Daily card');
  await dialog.getByLabel('From', { exact: true }).fill(`${today().slice(0, 8)}01`);
  await dialog.getByLabel('Through', { exact: true }).fill(today());
  await dialog.getByLabel("I confirm these dates are the statement's covered period").check();
  await dialog.getByRole('button', { name: 'Preview all files', exact: true }).click();
  await expect(dialog).toContainText('MISC CREDIT');
  vault.failWriteIn('transactions', 2);
  await dialog.getByRole('button', { name: /^Import .*transaction/ }).click();
  await expect.poll(() => vault.data('transactions').length).toBe(1);
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await vault.reload();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resume import', exact: true }).click();
  await expect.poll(() => vault.data('transactions').length).toBe(3);
  expect(new Set(vault.data('transactions').map(row => row.import_receipt_id)).size).toBe(1);
  const credit = vault.data('transactions').find(row => row.description === 'MISC CREDIT');
  expect(credit?.kind).toBe('ambiguous_credit');
  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  const historyRow = page.getByRole('row').filter({ hasText: 'SOURCE COFFEE' });
  await historyRow.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Edit transaction' });
  await editor.getByLabel('Merchant (optional)', { exact: true }).fill('Coffee shop');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toBeHidden();
  await page.getByRole('link', { name: 'Import history', exact: true }).click();
  await expect(page).toHaveURL(/\/finance\/imports/);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Undo this import?' });
  await expect(confirmation).toContainText('1 transaction you edited will stay.');
  // Interrupt after the undoing checkpoint, before removing any rows.
  vault.failWriteIn('import_batches', 2);
  await confirmation.getByRole('button', { name: 'Undo import', exact: true }).click();
  const resumeUndo = page.getByRole('button', { name: 'Resume undo', exact: true });
  await expect(resumeUndo).toBeEnabled();
  await expect(page.getByRole('button', { name: /^(Undo|Resume|Resume import)$/ })).toHaveCount(0);
  expect(vault.data('transactions')).toHaveLength(3);
  await vault.reload();
  await resumeUndo.click();
  const resume = page.getByRole('dialog', { name: 'Resume undo?' });
  await expect(resume).toContainText('1 transaction you edited will stay.');
  await expect(resume).toContainText('Statement coverage has already been withdrawn.');
  await resume.getByRole('button', { name: 'Resume undo', exact: true }).click();
  // The unedited rows disappear before the receipt is marked withdrawn. Waiting
  // only for one transaction left reads undo_summary before that write lands.
  await expect.poll(() => {
    const pending = vault.data('import_batches').find(row => row.status === 'withdrawn');
    return pending?.undo_summary != null;
  }).toBe(true);
  expect(vault.data('transactions')).toHaveLength(1);
  expect(vault.data('transactions')[0].merchant).toBe('Coffee shop');
  expect(vault.data('transactions')[0].description).toBe('SOURCE COFFEE');
  const receipt = vault.data('import_batches').find(row => row.status === 'withdrawn');
  expect(receipt?.coverage?.length ?? 0).toBe(0);
  expect(receipt?.undo_summary?.edited).toBe(1);
  await expect(page.getByRole('button', { name: 'Delete receipt', exact: true })).toBeEnabled();
  await expect(resumeUndo).toHaveCount(0);
  await expect(page.getByText('Coverage withdrawn', { exact: true })).toBeVisible();
});

test('phone Activity rows expand with the original description and keyboard access', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const vault = await syntheticVault(page, seed());
  await vault.open('/spending?t=activity');
  const row = page.getByRole('table', { name: 'Transactions history' }).locator('tbody tr').filter({
    has: page.getByText('SOURCE GROCERY', { exact: true }),
  });
  const memo = row.getByText('SOURCE GROCERY', { exact: true });
  const edit = row.getByRole('button', { name: 'Edit', exact: true });
  const remove = row.getByRole('button', { name: 'Delete', exact: true });
  await expect(row).toBeVisible();
  await expect(memo).toBeHidden();
  await expect(edit).toBeVisible();
  await expect(remove).toBeVisible();
  await row.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(memo).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(remove).toBeFocused();
  const width = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(width.document).toBeLessThanOrEqual(width.viewport);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '/tmp/finance-activity-mobile.png', fullPage: true });
});
