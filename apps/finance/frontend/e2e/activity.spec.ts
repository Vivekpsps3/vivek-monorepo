import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { test, expect } from './frozen-clock';
import { syntheticVault } from './synthetic-vault';
import { moneyText } from './money-text';

/**
 * F12 acceptance: header action order, the period summary with per-type
 * counts, the Filters panel and chips, the responsive four-column table,
 * row details, and corrections through shared actions and dated filters.
 */

const activitySeed = {
  bank_accounts: [{ id: 40, bank_slug: 'chase', account_mask: '1111', account_key: 'card-a', display_name: 'Daily card', confirmed: true }],
  transactions: [
    { id: 1, date: '2026-10-05', type: 'expense', kind: 'purchase', category: 'Food and Drink', amount: 10, description: 'CORNER CAFE 123', merchant: 'Corner Cafe', bank_account_key: 'card-a', account_display: 'Daily card', source: 'import' },
    { id: 2, date: '2026-10-12', type: 'expense', kind: 'purchase', category: 'Shopping', amount: 9, description: 'HARDWARE STORE 22' },
    { id: 3, date: '2026-10-15', type: 'expense', kind: 'refund', category: 'Shopping', amount: 5, description: 'HARDWARE STORE 22 REFUND' },
    { id: 4, date: '2026-10-01', type: 'income', kind: 'income', category: 'Salary', amount: 5000, description: 'Paycheck' },
    { id: 5, date: '2026-07-04', type: 'expense', kind: 'purchase', category: 'Travel', amount: 120, description: 'Flight' },
  ],
};

test('a zero-match type link recovers all rows and deleting the last one restores the checklist', async ({ page }) => {
  const vault = await syntheticVault(page, { transactions: [activitySeed.transactions[1]] });
  await vault.open('/spending?v=income&month=all');
  await expect(page.getByText('Nothing matches these filters')).toBeVisible();
  await expect(page.getByText('No transactions yet')).toHaveCount(0);
  await page.locator('.empty-actions').getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL(url => !url.searchParams.has('v') && url.searchParams.get('month') === 'all');
  const table = page.getByRole('table', { name: 'Transactions history' });
  await expect(table).toContainText('HARDWARE STORE 22');
  await table.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog', { name: 'Delete transaction?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'No transactions yet' })).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page.locator('.first-steps')).toContainText('0 of 4 done');
  await expect(page.locator('.first-steps a')).toHaveCount(4);
});

test('filtered export includes every match beyond the visible page and excludes other months', async ({ page }) => {
  const transactions = Array.from({ length: 101 }, (_, i) => ({
    ...activitySeed.transactions[1], id: i + 10, description: 'Matched ' + i,
  }));
  const vault = await syntheticVault(page, { transactions: [...transactions, activitySeed.transactions[4]] });
  await vault.open('/spending?month=2026-10');
  await expect(page.locator('.list-hint')).toContainText('100 shown of 101');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv.trim().split('\n')).toHaveLength(102);
  expect(csv).not.toContain('Flight');
  expect(csv).toContain('Matched 100');
});

function watchConsole(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', message => {
    const text = message.text();
    if (/Content Security Policy|Trusted Types|Refused to/i.test(text)) violations.push(text);
  });
  page.on('pageerror', error => {
    if (/Content Security Policy|Trusted Types|Refused to/i.test(error.message)) violations.push(error.message);
  });
  return violations;
}

async function expectCleanPage(page: Page, violations: string[]): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(overflow).toBe(true);
  expect(violations).toEqual([]);
}

async function setup(page: Page) {
  const vault = await syntheticVault(page, activitySeed);
  await vault.open('/spending?t=activity&month=2026-10');
  return vault;
}

for (const width of [390, 1280]) {
  for (const theme of ['light'] as const) {
    test.describe(`[${width} ${theme}]`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
        await page.addInitScript(choice => localStorage.setItem('suite-theme', choice), theme);
        await page.emulateMedia({ colorScheme: theme });
      });

      test('actions order', async ({ page }) => {
        const violations = watchConsole(page);
        await setup(page);
        const actions = page.locator('.header-actions');
        const buttons = actions.getByRole('button');
        await expect(buttons.nth(0)).toHaveText('Add transaction');
        await expect(buttons.nth(1)).toHaveText('Import');
        if (width === 390) {
          const first = await buttons.nth(0).boundingBox();
          const second = await buttons.nth(1).boundingBox();
          expect(Math.abs((first?.y ?? 0) - (second?.y ?? 0))).toBeLessThanOrEqual(2);
          expect(first?.width ?? 999).toBeLessThanOrEqual(195);
          expect(second?.width ?? 999).toBeLessThanOrEqual(195);
        }
        await expectCleanPage(page, violations);
      });

      test('period summary', async ({ page }) => {
        const violations = watchConsole(page);
        await setup(page);
        await expect(page.locator('#period-eyebrow')).toHaveText('October 2026');
        const spent = page.locator('.month-total--expense');
        await expect(spent).toContainText(moneyText('$14.00'));
        await expect(spent).toContainText('2 purchases, 1 refund');
        const income = page.locator('.month-total--income');
        await expect(income).toContainText(moneyText('$5,000.00'));
        await expect(income).toContainText('1 deposit');
        await expect(page.locator('.month-total--net')).toContainText(moneyText('+$4,986.00'));
        await expectCleanPage(page, violations);
      });

      test('All months', async ({ page }) => {
        const violations = watchConsole(page);
        await setup(page);
        await page.getByRole('button', { name: 'All months' }).click();
        await expect(page.locator('#period-eyebrow')).toHaveText('All time');
        await expect(page.locator('.month-total--expense')).toContainText(moneyText('$134.00'));
        await expectCleanPage(page, violations);
      });

      test('empty month', async ({ page }) => {
        const violations = watchConsole(page);
        const vault = await syntheticVault(page, activitySeed);
        await vault.open('/spending?t=activity&month=2026-09');
        await expect(page.getByText('No activity in September.', { exact: true })).toBeVisible();
        await expect(page.locator('.month-totals')).toHaveCount(0);
        await expect(page.getByText('No transactions yet')).toHaveCount(0);
        await expect(page.getByText('Nothing matches these filters')).toHaveCount(0);
        await page.getByRole('button', { name: 'All months' }).click();
        await expect(page.getByRole('table', { name: 'Transactions history' })).toContainText('Corner Cafe');
        await expectCleanPage(page, violations);
      });

      test('filters panel and chips', async ({ page }) => {
        const violations = watchConsole(page);
        await setup(page);
        const toggle = page.getByRole('button', { name: 'Filters', exact: true });
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('#activity-filters')).toBeHidden();
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#tx-type-filter')).toBeFocused();
        await page.locator('#tx-category-filter').selectOption('shopping');
        await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
        const chip = page.getByRole('button', { name: 'Remove filter Category: Shopping' });
        await expect(chip).toBeVisible();
        await expect(page.locator('#period-eyebrow')).toHaveText('October 2026 · filtered');
        await chip.click();
        await expect(page.locator('.filter-chip')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
        await expectCleanPage(page, violations);
      });

      test('one toolbar row', async ({ page }) => {
        test.skip(width !== 1280, 'desktop layout only');
        const violations = watchConsole(page);
        await setup(page);
        const search = page.getByLabel('Search transactions');
        const filters = page.getByRole('button', { name: 'Filters', exact: true });
        const exportCsv = page.getByRole('button', { name: 'Export CSV' });
        const ys = await Promise.all([search, filters, exportCsv].map(async locator => (await locator.boundingBox())?.y ?? 0));
        expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2);
        await expect(page.locator('#tx-category-filter')).toBeHidden();
        await expectCleanPage(page, violations);
      });

      test('table', async ({ page }) => {
        test.skip(width !== 1280, 'desktop layout only');
        const violations = watchConsole(page);
        await setup(page);
        const table = page.getByRole('table', { name: 'Transactions history' });
        await expect(table.getByRole('columnheader')).toHaveCount(4);
        for (const name of ['Date', 'Description', 'Amount', 'Actions']) {
          await expect(table.getByRole('columnheader', { name, exact: true })).toBeVisible();
        }
        const cafeRow = table.getByRole('row').filter({ hasText: 'Corner Cafe' });
        await expect(cafeRow).toContainText('Food and Drink');
        await expect(cafeRow).toContainText('Imported');
        const refundRow = table.getByRole('row').filter({ hasText: 'HARDWARE STORE 22 REFUND' });
        await expect(refundRow).toContainText('Refund');
        await expect(refundRow).toContainText(moneyText('+$5.00'));
        await expectCleanPage(page, violations);
        for (const desktopWidth of [1280, 1024]) {
          await page.setViewportSize({ width: desktopWidth, height: 768 });
          const sortAmount = table.getByRole('columnheader', { name: 'Amount' });
          await sortAmount.getByRole('button', { name: 'Amount' }).press('Enter');
          await expect(sortAmount).toHaveAttribute('aria-sort', 'descending');
          await expect(table.locator('tbody tr').first()).toContainText('Paycheck');
          const sortDate = table.getByRole('columnheader', { name: 'Date' });
          await sortDate.getByRole('button', { name: 'Date' }).press('Enter');
          await expect(sortDate).toHaveAttribute('aria-sort', 'descending');
          await expect(table.locator('tbody tr').first()).toContainText('HARDWARE STORE 22 REFUND');
          await expectCleanPage(page, violations);
        }
      });

    });
  }
}

for (const [width, height] of [[320, 844], [390, 844], [1280, 800]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`Activity filters and correction at ${width} in ${theme}`, () => {
      const touch = width < 769;
      test.use({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });

      test('combines date, range, account, category and trip on one ledger', async ({ page }, info) => {
        await page.addInitScript(choice => localStorage.setItem('suite-theme', choice), theme);
        const vault = await syntheticVault(page, {
          ...activitySeed,
          transactions: [
            { ...activitySeed.transactions[0], trip_id: 5 },
            { ...activitySeed.transactions[1], date: '2026-10-06', trip_id: 5 },
            { ...activitySeed.transactions[2], trip_id: 8, bank_account_key: 'card-a', account_display: 'Daily card' },
          ],
        });
        await page.route('**/travel/api/home', route => route.fulfill({
          json: { in_progress: [{ id: 5, title: 'Coast field trip' }], upcoming: [], past: [] },
        }));
        await vault.open('/spending?month=all');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        const filter = page.getByRole('button', { name: 'Filters', exact: true });
        if (touch) await filter.tap();
        else await filter.press('Enter');
        const panel = page.getByRole('group', { name: 'Filters', exact: true });
        const exact = panel.getByLabel('Exact day');
        const from = panel.getByLabel('From date');
        const through = panel.getByLabel('Through date');
        const trip = panel.getByLabel('Trip', { exact: true });
        await expect(trip.locator('option')).toHaveText(['All trips', 'No trip', 'Coast field trip', 'Trip #8']);
        await exact.fill('2026-10-05');
        await expect(page).toHaveURL(url => url.searchParams.get('date') === '2026-10-05');
        const visibleRows = page.getByRole('table', { name: 'Transactions history' }).locator('tbody tr');
        await expect(visibleRows).toHaveCount(1);
        await expect(visibleRows.first()).toContainText('Corner Cafe');

        await from.fill('2026-10-04');
        await through.fill('2026-10-07');
        await expect(page).toHaveURL(url => url.searchParams.get('through') === '2026-10-07' && !url.searchParams.has('date'));
        await expect(visibleRows).toHaveCount(2);
        await trip.selectOption('5');
        await panel.getByLabel('Category', { exact: true }).selectOption({ label: 'Food and Drink' });
        await panel.getByLabel('Account', { exact: true }).selectOption({ label: 'Daily card' });
        await expect(visibleRows).toHaveCount(1);
        await expect(visibleRows.first()).toContainText('Imported');
        await expect(page.getByRole('button', { name: 'Remove filter Trip: Coast field trip' })).toBeVisible();
        await through.press('Escape');
        await expect(page.getByRole('button', { name: 'Filters (5)', exact: true })).toBeFocused();
        await expect(panel).toBeHidden();

        const row = visibleRows.first();
        const edit = row.getByRole('button', { name: 'Edit', exact: true });
        const remove = row.getByRole('button', { name: 'Delete', exact: true });
        const editBox = await edit.boundingBox();
        const deleteBox = await remove.boundingBox();
        for (const box of [editBox, deleteBox]) {
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
          expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
        }
        expect(editBox?.y).toBe(deleteBox?.y);
        if (touch) await edit.tap();
        else await edit.press('Enter');
        const editor = page.getByRole('dialog', { name: 'Edit transaction' });
        await expect(editor.getByLabel('Amount')).toHaveValue('10');
        await expect(editor.getByLabel('Description (optional)')).toHaveAttribute('readonly', '');
        await page.keyboard.press('Escape');
        await expect(editor).toHaveCount(0);
        await expect(edit).toBeFocused();
        const audit = await new AxeBuilder({ page }).analyze();
        expect(audit.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
        await expectCleanPage(page, []);
        const screenshot = info.outputPath('activity.png');
        await page.screenshot({ path: screenshot, fullPage: true });
        await info.attach('activity', { path: screenshot, contentType: 'image/png' });
      });
    });
  }
}

for (const [width, height] of [[320, 844], [390, 844], [1280, 800]] as const) {
  test.describe(`Activity record details and actions at ${width}`, () => {
    const touch = width < 769;
    test.use({ viewport: { width, height }, hasTouch: touch });

    test('shows source details and corrects a credit without changing its import identity', async ({ page }, info) => {
      const ambiguous = {
        ...activitySeed.transactions[0], id: 6, amount: 29, kind: 'ambiguous_credit',
        merchant: 'Statement credit', description: 'UNCODED STATEMENT CREDIT', account_display: null,
        import_receipt_id: 42, review_reason: 'The statement did not provide a credit type.',
      };
      const imported = { ...activitySeed.transactions[0], import_receipt_id: 42 };
      const manual = { ...activitySeed.transactions[1], source: 'manual' };
      const vault = await syntheticVault(page, {
        bank_accounts: activitySeed.bank_accounts,
        transactions: [imported, manual, ambiguous],
      });
      await vault.open('/spending?t=activity&month=2026-10');
      const history = page.getByRole('table', { name: 'Transactions history' });
      const rows = history.locator('tbody tr');
      await expect(rows).toHaveCount(3);
      const cafe = history.getByRole('row').filter({ hasText: 'Corner Cafe' });
      const credit = history.getByRole('row').filter({ hasText: 'Statement credit' });
      const manualRow = history.getByRole('row').filter({ hasText: manual.description });
      const details = cafe.locator('summary');
      const cafeEdit = cafe.getByRole('button', { name: 'Edit', exact: true });
      const cafeDelete = cafe.getByRole('button', { name: 'Delete', exact: true });
      await expect(cafe.getByText('CORNER CAFE 123', { exact: true })).toBeHidden();
      await expect(cafe.getByText('Imported', { exact: true })).toHaveCount(1);
      for (const control of [details, cafeEdit, cafeDelete]) {
        await expect(control).toBeVisible();
        const box = await control.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      }
      if (touch) await details.tap();
      else await details.press('Enter');
      await expect(cafe.getByText('CORNER CAFE 123', { exact: true })).toBeVisible();
      await expect(cafe.getByText('Daily card', { exact: true })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await cafe.screenshot({ path: info.outputPath('imported-row.png') });

      await expect(manualRow.locator('summary')).toHaveCount(0);
      const manualEdit = manualRow.getByRole('button', { name: 'Edit', exact: true });
      const manualDelete = manualRow.getByRole('button', { name: 'Delete', exact: true });
      if (touch) await manualEdit.tap();
      else await manualEdit.press('Enter');
      const editor = page.getByRole('dialog', { name: 'Edit transaction' });
      const cancelEdit = editor.getByRole('button', { name: 'Cancel' });
      if (touch) await cancelEdit.tap();
      else await cancelEdit.press('Enter');
      await expect(manualEdit).toBeFocused();
      if (touch) await manualDelete.tap();
      else await manualDelete.press('Enter');
      const confirmation = page.getByRole('dialog', { name: 'Delete transaction?' });
      const cancelDelete = confirmation.getByRole('button', { name: 'Cancel' });
      await expect(confirmation).toBeVisible();
      if (touch) await cancelDelete.tap();
      else await cancelDelete.press('Enter');
      await expect(manualDelete).toBeFocused();
      await expect(rows).toHaveCount(3);
      expect(vault.mutations).toHaveLength(0);

      const search = page.getByLabel('Search transactions');
      await search.fill('UNCODED STATEMENT CREDIT');
      await expect(rows).toHaveCount(1);
      await expect(page).toHaveURL(url => url.searchParams.get('q') === ambiguous.description);
      const creditDetails = credit.locator('summary');
      if (touch) await creditDetails.tap();
      else await creditDetails.press('Enter');
      await expect(credit.getByText(ambiguous.review_reason, { exact: true })).toBeVisible();
      await expect(credit.getByText('Daily card', { exact: true })).toBeVisible();
      await expect(credit.getByText('Credit type needed', { exact: true })).toBeVisible();
      const creditEdit = credit.getByRole('button', { name: 'Edit', exact: true });
      if (touch) await creditEdit.tap();
      else await creditEdit.press('Enter');
      await expect(page).toHaveURL(url => url.searchParams.get('edit') === String(ambiguous.id));
      const originalDescription = editor.getByLabel('Description (optional)');
      await expect(originalDescription).toHaveValue(ambiguous.description);
      await expect(originalDescription).toHaveAttribute('readonly', '');
      await editor.getByLabel('Activity kind').selectOption('refund');
      const save = editor.getByRole('button', { name: 'Save', exact: true });
      if (touch) await save.tap();
      else await save.press('Enter');
      await expect(editor).toHaveCount(0);
      await expect(creditEdit).toBeFocused();
      await expect(page).toHaveURL(url => url.searchParams.get('q') === ambiguous.description
        && url.searchParams.get('month') === '2026-10' && !url.searchParams.has('edit'));
      await expect(credit.getByText('Refund', { exact: true })).toBeVisible();
      await expect(credit.getByText(ambiguous.review_reason, { exact: true })).toHaveCount(0);
      await expect(credit.getByText('Imported', { exact: true })).toBeVisible();
      expect(vault.data('transactions').find(row => row.id === ambiguous.id)).toMatchObject({
        ...ambiguous, kind: 'refund', import_edited: true,
      });
      await expectCleanPage(page, []);
    });
  });
}
