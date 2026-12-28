import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const hatchName = 'Strict G03 hatch';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString(), rows: {} };
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
await context.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
const page = await context.newPage();
page.setDefaultTimeout(15000);

async function waitSettled() {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
}

async function unlockIfNeeded() {
  await waitSettled();
  if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').waitFor({ timeout: 10000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled();
  }
}

try {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded();
  await page.locator('a.garage-list__link', { hasText: hatchName }).click();
  await waitSettled();
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Archive vehicle' }).click();
  await page.waitForTimeout(250);
  await page.locator('#garage-archive-on').fill('2026-12-20');
  await page.waitForTimeout(150);
  await page.locator('#garage-archive-on').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));
  report.archiveHint = await page.locator('#garage-archive-on').evaluate((el) => ({
    value: el.value,
    hint: el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || '',
    text: el.closest('.garage-archive')?.innerText || '',
  }));
  await page.screenshot({ path: `${out}/strict-e-archive-date-civil-hint-1280.png` });
  await page.getByRole('button', { name: 'Keep active' }).click();
  await page.waitForTimeout(200);

  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Archive vehicle' }).click();
  await page.waitForTimeout(200);
  await page.locator('#garage-archive-on').fill('2026-12-20');
  await page.getByRole('button', { name: 'Confirm archive' }).click();
  await page.waitForTimeout(900);
  await waitSettled();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  report.archivedNotice = await page.locator('.garage-notice').allInnerTexts();
  report.archivedBodyTop = (await page.locator('main.garage').innerText()).slice(0, 1200);
  await page.screenshot({ path: `${out}/strict-e-archived-hatch-notice-1280.png` });

  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Restore vehicle' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await page.waitForTimeout(900);
  await waitSettled();
  report.restored = {
    logService: await page.getByRole('button', { name: 'Log service' }).count(),
    name: await page.locator('#garage-vehicle-name').innerText(),
  };
  await page.screenshot({ path: `${out}/strict-e-end-hatch-restored-1280.png` });
} catch (error) {
  report.crash = String(error);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-e-g03-run3.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log(JSON.stringify(report, null, 2));
}
