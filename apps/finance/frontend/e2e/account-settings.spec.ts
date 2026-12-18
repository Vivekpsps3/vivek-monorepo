import { readFile } from 'node:fs/promises';
import { SYNTHETIC_VAULT_PASSPHRASE, syntheticVault } from './synthetic-vault';
import { createHash } from 'node:crypto';
import { expect, test } from './frozen-clock';
import AxeBuilder from '@axe-core/playwright';

test('Settings reaches real CSV/security flows and signs out this browser once', async ({ page, context }) => {
  test.setTimeout(120_000);
  const username = `account.${createHash('sha256').update(test.info().title).digest('hex').slice(0, 12)}`;
  await page.goto('/auth/login');
  const bootstrap = await page.request.get('/api/auth/bootstrap-status').then(r => r.json());
  if (!bootstrap.needs_setup) await page.goto('/auth/signup');
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel(bootstrap.needs_setup ? 'Display name' : 'Name', { exact: true }).fill('Synthetic account');
  await page.getByLabel('Vault passphrase', { exact: true }).fill('Synthetic account settings passphrase');
  await page.getByRole('button', { name: bootstrap.needs_setup ? 'Create admin account' : 'Sign up', exact: true }).click();
  await page.waitForURL(/\/hub$/);
  await page.goto('/settings/account');
  const name = page.getByLabel('Name', { exact: true });
  await name.fill('');
  await page.getByRole('button', { name: 'Save name', exact: true }).press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-describedby', /account-name-error/);
  await name.fill('Updated synthetic account');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/account/name') && r.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Save name', exact: true }).press('Enter');
  expect((await saved).ok()).toBe(true);
  const downloads: string[] = [];
  page.on('download', file => downloads.push(file.suggestedFilename()));
  for (const [kind, filename] of [['activity', 'transactions.csv'], ['holdings', 'holdings.csv']]) {
    const link = page.getByRole('link', { name: 'Open ' + kind + ' export', exact: true });
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await link.press('Enter');
    await expect(page).toHaveURL('/finance/imports?start=' + kind + '-export');
    const action = page.getByRole('button', { name: 'Export ' + kind + ' CSV', exact: true });
    await expect(action).toBeFocused();
    await expect(action).toHaveAccessibleDescription(/all .*unencrypted/);
    await expect(action).toBeEnabled();
    const download = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    expect((await download).suggestedFilename()).toBe(filename);
    await page.getByRole('link', { name: 'Back to Account settings' }).click();
    await expect(page.getByRole('heading', { name: 'Your data', exact: true })).toBeVisible();
  }
  expect(downloads).toEqual(['transactions.csv', 'holdings.csv']);
  await page.getByRole('link', { name: 'Change your vault passphrase, manage locks, or back up and restore encrypted data' }).click();
  for (const name of ['Change vault passphrase', 'Encrypted recovery backup', 'Restore encrypted backup']) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await page.goBack();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const otherTab = await context.newPage();
  await otherTab.goto('/settings/account');
  let logouts = 0;
  page.on('request', request => { if (request.url().endsWith('/api/auth/logout')) logouts++; });
  await page.getByRole('button', { name: 'Sign out of this browser', exact: true }).press('Enter');
  await page.waitForURL(/\/auth\/login/);
  await otherTab.waitForURL(/\/auth\/login/);
  expect(logouts).toBe(1);
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  await page.goto('/settings/account');
  await expect(page).toHaveURL(/\/auth\/login/);
});

test('activity export survives unlock and reload, waits for intent and covers every month', async ({ page }) => {
  await syntheticVault(page, {
    transactions: ['2023-08-12', '2025-02-24'].map((date, id) => ({
      id: id + 1, date, type: 'expense', amount: 10, category: 'Travel', description: 'Sample ' + id,
    })),
  });
  const files: string[] = [];
  page.on('download', file => files.push(file.suggestedFilename()));
  await page.goto('/settings/account');
  const entry = page.getByRole('link', { name: 'Open activity export' });
  await entry.click();
  await expect(page).toHaveURL(/vault\/unlock\?next=/);
  await page.getByLabel('Vault passphrase', { exact: true }).fill(SYNTHETIC_VAULT_PASSPHRASE);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  const action = page.getByRole('button', { name: 'Export activity CSV' });
  await expect(action).toBeFocused();
  await page.getByRole('link', { name: 'Back to Account settings' }).click();
  await entry.click();
  await expect(action).toBeFocused();
  await page.reload();
  await expect(action).toBeFocused();
  await expect(action).toBeEnabled();
  expect(files).toEqual([]);
  const downloaded = page.waitForEvent('download');
  await action.click();
  const csv = await readFile(await (await downloaded).path(), 'utf8');
  expect(csv.trim().split('\n')).toHaveLength(3);
  expect(csv).toContain('2023-08-12');
  expect(csv).toContain('2025-02-24');
  expect(files).toEqual(['transactions.csv']);
});
