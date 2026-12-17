import { type Page } from '@playwright/test';
import { test, expect } from './frozen-clock';
import { syntheticVault } from './synthetic-vault';
import { chaseEmpty, chaseGood, chaseWrong } from './fixtures/bank-csv';

// F9: bank first, plain errors, usable preview, Undo with counts, delete receipt.

async function openImport(page: Page) {
  await page.goto('/finance/imports');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import from bank' })).toBeVisible();
}

/** Add a file and complete the bank-first step the way a user does: pick the
 * file's bank, then name the new account identity for it. */
async function addFileAndChooseBank(page: Page, name: string, csv: string) {
  await page.locator('#import-file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByLabel(`Bank for ${name}`, { exact: true }).selectOption('chase');
  await page.getByLabel('Account name', { exact: true }).fill('Chase card');
}

test('a short phone opens on the file picker, keeps bank help optional and cancels without writing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  const vault = await syntheticVault(page, {});
  await vault.open('/imports?start=bank');
  const dialog = page.getByRole('dialog', { name: 'Import from bank' });
  const input = dialog.getByLabel('Choose CSV files', { exact: true });
  await expect(input).toBeFocused();
  await expect(input).toBeInViewport({ ratio: 1 });
  await expect(input).toHaveAccessibleDescription(/Preview your transactions/);
  await expect(dialog.getByText(/American Express/)).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(dialog.locator('summary')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText(/American Express/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/finance\/imports\/?$/);
  expect(vault.mutations).toHaveLength(0);
});

test('empty Activity keeps a failed receipt reachable and a corrected preview cancelable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const receipt = {
    id: 24, record_type: 'bank_receipt', bank_slugs: ['chase'], filenames: ['broken.csv'],
    status: 'partial', started_at: '2026-10-01', selected_row_count: 0, inserted_count: 0,
    unresolved: [{ filename: 'broken.csv', line: 2, reason: 'Invalid date' }], account_displays: ['Card'],
  };
  const vault = await syntheticVault(page, { import_batches: [receipt] });
  await vault.open('/spending');
  await expect(page.getByRole('heading', { name: 'No transactions yet' })).toBeInViewport();
  await page.getByRole('link', { name: 'Import history', exact: true }).click();
  await page.getByRole('button', { name: 'Reattach corrected CSV' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import from bank' });
  await expect(dialog).toContainText('Replace broken.csv in receipt #24');
  await expect(dialog.locator('#import-file')).toBeFocused();
  await addFileAndChooseBank(page, 'corrected.csv', chaseGood);
  await dialog.getByRole('button', { name: 'Preview all files' }).click();
  await expect(dialog).toContainText('GROCER');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/finance\/imports\/?$/);
  await expect(page.getByRole('button', { name: 'Reattach corrected CSV' })).toBeVisible();
  expect(vault.mutations).toHaveLength(0);
  expect(vault.data('import_batches')).toEqual([expect.objectContaining(receipt)]);
});

test('a wrong-shape CSV gets the plain not-a-bank-export sentence, never raw parser text', async ({ page }) => {
  const vault = await syntheticVault(page, {});
  await vault.open('/spending?t=imports', page, '/imports');
  await openImport(page);
  await addFileAndChooseBank(page, 'wrong.csv', chaseWrong);
  await expect(page.locator('.import-file-entry')).toContainText('wrong.csv');
  await page.getByRole('button', { name: 'Preview all files' }).click();
  await expect(page.locator('.import-file-preview')).toContainText("This file doesn't look like a bank export.");
});

test('an empty CSV says the file has no transactions', async ({ page }) => {
  const vault = await syntheticVault(page, {});
  await vault.open('/spending?t=imports', page, '/imports');
  await openImport(page);
  await addFileAndChooseBank(page, 'empty.csv', chaseEmpty);
  await page.getByRole('button', { name: 'Preview all files' }).click();
  await expect(page.locator('.import-file-preview')).toContainText('That file has no transactions in it.');
});

test('a phone preview focuses one summary and leaves interrupted undo in Imports', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const vault = await syntheticVault(page, { import_batches: [{
    id: 24, record_type: 'bank_receipt', bank_slugs: ['chase'], filenames: ['old.csv'],
    status: 'undoing', started_at: '2026-10-01', selected_row_count: 1, inserted_count: 1,
    unresolved: [], account_displays: ['Card'],
  }] });
  await vault.open('/spending?t=imports', page, '/imports');
  await expect(page.getByRole('button', { name: 'Resume undo', exact: true })).toBeVisible();
  await openImport(page);
  await addFileAndChooseBank(page, 'chase.csv', chaseGood);
  await page.getByRole('button', { name: 'Preview all files' }).click();
  const summary = page.locator('.import-summary');
  await expect(summary).toBeFocused();
  await expect(summary).toBeInViewport({ ratio: 1 });
  await expect(summary).toContainText('read ·');
  await expect(summary).toContainText('new');
  const importButton = page.getByRole('button', { name: /Import \d+ transaction/ });
  await expect(importButton).toBeVisible();
  const preview = page.getByRole('dialog', { name: 'Import from bank' });
  await expect(preview.getByText(/Import history/)).toHaveCount(0);
  await expect(preview.getByText('old.csv')).toHaveCount(0);
  await preview.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await expect(preview.locator('.import-summary').first()).toContainText('Selected 0');
  expect(vault.mutations).toHaveLength(0);
});
