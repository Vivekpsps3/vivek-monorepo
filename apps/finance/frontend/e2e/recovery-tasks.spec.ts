import { expect, test } from './frozen-clock';
import { SYNTHETIC_VAULT_PASSPHRASE, syntheticVault } from './synthetic-vault';

const tasks = [
  ['backup', 'Encrypted recovery backup', 'Download encrypted backup'],
  ['restore', 'Restore encrypted backup', 'Preview encrypted backup'],
  ['passphrase', 'Change vault passphrase', 'Change passphrase'],
] as const;

test.describe('Finance security links on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  for (const [task, title, action] of tasks) {
    test(`Imports opens only ${task}, restores focus on reload and keeps Back`, async ({ page }) => {
      const vault = await syntheticVault(page);
      await vault.open('/imports');
      const link = page.getByRole('link', { name: title, exact: true });
      const url = '/settings/finance?task=' + task;
      await expect(link).toHaveAttribute('href', url);
      const before = vault.mutations.length;
      const requests: string[] = [];
      page.on('request', request => {
        if (/recovery-snapshot|\/restore\/|passwordless\/credentials/.test(request.url())) requests.push(request.method());
      });
      if (task === 'passphrase') await link.press('Enter');
      else await link.tap();
      const heading = page.getByRole('heading', { name: title, level: 1, exact: true });
      const back = page.getByRole('link', { name: 'Back to Imports' });
      for (const refresh of [false, true]) {
        if (refresh) await page.reload();
        await expect(page).toHaveURL(new URL(url, page.url()).href);
        await expect(page.locator('app-finance-section form')).toHaveCount(1);
        await expect(heading).toBeFocused();
        await expect(heading).toBeInViewport();
        await expect(page.getByRole('button', { name: action, exact: true })).toBeVisible();
        await expect(back).toHaveAttribute('href', '/finance/imports');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
      expect(vault.mutations).toHaveLength(before);
      expect(requests).toEqual([]);
      if (task === 'backup') await back.tap();
      else await page.goBack();
      await expect(page).toHaveURL(/\/finance\/imports$/);
      await expect(link).toBeVisible();
      if (task === 'backup') await expect(link).toBeFocused();
    });
  }

  test('unlock returns to a clean restore task without adding a duplicate history entry', async ({ page }) => {
    const vault = await syntheticVault(page);
    await vault.open('/imports');
    await page.getByRole('link', { name: 'Restore encrypted backup' }).tap();
    const file = page.getByLabel('Encrypted backup file');
    const password = page.getByLabel('Restore backup password');
    await file.setInputFiles({ name: 'private.vvr', mimeType: 'application/json', buffer: Buffer.from('test') });
    await password.fill('synthetic secret');
    await page.getByRole('radio', { name: 'Replace the active vault' }).check();
    expect(await page.evaluate(() => location.href + JSON.stringify(history.state))).not.toMatch(/private.vvr|synthetic secret/);
    await page.getByRole('button', { name: 'Lock Finance', exact: true }).tap();
    await expect(file).toHaveCount(0);
    const unlock = page.getByRole('link', { name: 'Unlock', exact: true });
    await expect(unlock).toHaveAttribute('href', '/finance/vault/unlock?next=%2Fsettings%2Ffinance%3Ftask%3Drestore');
    await unlock.tap();
    await page.getByRole('textbox', { name: 'Vault passphrase', exact: true }).fill(SYNTHETIC_VAULT_PASSPHRASE);
    await page.getByRole('button', { name: 'Unlock', exact: true }).tap();
    await expect(page).toHaveURL(/\/settings\/finance\?task=restore$/);
    await expect(file).toHaveValue('');
    await expect(password).toHaveValue('');
    await expect(page.getByRole('radio', { name: 'Merge: skip existing IDs' })).toBeChecked();
    await expect(page.getByRole('heading', { name: 'Restore encrypted backup' })).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/\/finance\/imports$/);
  });
});
