import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';
const report = {};

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  timezoneId: 'America/Los_Angeles',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('dialog', (dialog) => dialog.accept());

try {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  await page.locator('[data-garage-state]').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  });
  const state = await page.locator('[data-garage-state]').getAttribute('data-garage-state');
  if (state === 'locked' || state === 'absent') {
    const link = state === 'absent' ? 'Set up vault' : 'Unlock';
    await page.getByRole('link', { name: link }).click();
    if (state === 'absent') {
      await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
      await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
      await page.getByRole('button', { name: 'Create vault' }).click();
    } else {
      await page.locator('#vault-passphrase').fill(passphrase);
      await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    }
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  }
  const wagon = page.locator('.garage-list__link', { hasText: 'Synthetic wagon' }).first();
  await wagon.waitFor({ timeout: 15000 });
  await wagon.click();
  await page.getByRole('button', { name: 'Update reading' }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Update reading' }).click();
  await page.locator('#garage-reading-value').click();
  await page.waitForTimeout(400);
  report.dock = await page.locator('.phone-dock').getAttribute('aria-label');
  report.editing = await page.locator('.phone-dock.is-editing').count();
  report.field = await page.locator('#garage-reading-value').boundingBox();
  report.cancel = await page.getByRole('button', { name: 'Cancel' }).boundingBox();
  report.save = await page.getByRole('button', { name: 'Save reading' }).boundingBox();
  report.overlap = report.field && report.cancel
    ? !(report.field.y + report.field.height <= report.cancel.y || report.cancel.y + report.cancel.height <= report.field.y)
    : null;
  await page.screenshot({ path: `${out}/coord-g03-focus-390.png` });
  report.pass = report.editing === 1 && report.overlap === false;
} catch (error) {
  report.pass = false;
  report.fail = String(error && error.stack ? error.stack : error);
  await page.screenshot({ path: `${out}/coord-g03-focus-fail.png` }).catch(() => {});
} finally {
  await writeFile(`${out}/g03-phone-focus.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
if (!report.pass) process.exit(1);
