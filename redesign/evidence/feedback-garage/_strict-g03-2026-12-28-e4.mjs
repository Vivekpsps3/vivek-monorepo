import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const hatchName = 'Strict G03 hatch';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString() };
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
await context.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
const page = await context.newPage();
page.setDefaultTimeout(15000);
page.on('dialog', async (dialog) => { await dialog.accept(); });

async function waitSettled() {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
}

try {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await waitSettled();
  if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled();
  }
  await page.locator('a.garage-list__link', { hasText: hatchName }).click();
  await waitSettled();
  await page.getByRole('button', { name: 'Log service' }).click();
  await page.locator('#garage-visit-date').waitFor();
  await page.locator('#garage-visit-date').fill('2026-12-12');
  await page.locator('#garage-visit-reading').fill('42180');
  const tire = page.locator('.garage-visit-tasks label').filter({ hasText: 'Tire rotation' }).locator('input');
  if (await tire.count()) await tire.check();
  await page.waitForTimeout(300);
  const notice = page.locator('form[data-editing="visit"] .garage-notice').first();
  await notice.scrollIntoViewIfNeeded();
  report.preview = await page.locator('form[data-editing="visit"]').innerText();
  report.notices = await page.locator('form[data-editing="visit"] .garage-notice').allInnerTexts();
  await page.screenshot({ path: `${out}/strict-e-visit-preview-notice-1280.png` });
  await page.locator('form [data-edit-cancel]').click();
  await page.waitForTimeout(300);
  report.cancelled = !(await page.locator('#garage-visit-date').count());
  report.url = page.url();
  report.title = await page.title();
} catch (error) {
  report.crash = String(error);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-e-g03-run4.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log(JSON.stringify(report, null, 2));
}
