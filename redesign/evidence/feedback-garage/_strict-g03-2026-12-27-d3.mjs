import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString(), rows: {}, steps: [] };
function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/Los_Angeles',
});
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
  await page.locator('a.garage-list__link, #garage-vehicle-name').first().waitFor({ timeout: 20000 });
}

async function openNamed(name) {
  await unlockIfNeeded();
  if (await page.locator('#garage-vehicle-name').count() && (await page.locator('#garage-vehicle-name').innerText()).trim() === name) return;
  await page.locator('a.garage-list__link', { hasText: name }).first().click();
  await waitSettled();
  await page.locator('#garage-vehicle-name').waitFor();
}

async function shot(name) {
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url() });
}

try {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await openNamed(wagonName);
  await page.locator('.garage-facts').scrollIntoViewIfNeeded();
  report.rows.wagonFacts = await page.locator('.garage-facts').innerText();
  await shot('strict-d-wagon-acquired-iso-1280');

  await page.goto(`${base}/garage?v=gar_h204_DMY-leo58VEflkIog`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded();
  await page.locator('#garage-vehicle-name').waitFor();
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Archive vehicle' }).click();
  await page.waitForTimeout(250);
  await page.locator('#garage-archive-on').fill('2026-12-20');
  await page.waitForTimeout(150);
  await page.locator('#garage-archive-on').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 80));
  report.rows.archiveDateHint = await page.locator('#garage-archive-on').evaluate((el) => ({
    value: el.value,
    hint: el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || '',
    archiveText: el.closest('.garage-archive')?.innerText || '',
  }));
  await shot('strict-d-archive-date-civil-1280');
  await page.getByRole('button', { name: 'Keep active' }).click();
  await page.waitForTimeout(200);

  await page.getByRole('button', { name: 'Log service' }).click();
  await page.locator('#garage-visit-date').waitFor();
  await page.locator('#garage-visit-date').fill('2026-12-12');
  await page.locator('#garage-visit-reading').fill('42180');
  const tire = page.locator('.garage-visit-tasks label').filter({ hasText: 'Tire rotation' }).locator('input');
  if (await tire.count()) await tire.check();
  await page.locator('form [data-edit-commit]').click();
  await page.waitForTimeout(900);
  await waitSettled();
  if (await page.getByRole('button', { name: 'Save anyway' }).count()) {
    await page.getByRole('button', { name: 'Save anyway' }).click();
    await page.waitForTimeout(900);
    await waitSettled();
  }
  await page.getByRole('link', { name: 'Overview' }).click();
  await waitSettled();
  const latest = page.locator('.garage-help').filter({ hasText: 'Latest visit' });
  await latest.scrollIntoViewIfNeeded();
  report.rows.latestVisit = await latest.innerText();
  await shot('strict-d-latest-visit-line-1280');

  await page.getByRole('link', { name: 'History' }).click();
  await waitSettled();
  await page.getByRole('button', { name: 'Undo last visit' }).click();
  await page.waitForTimeout(900);
  await waitSettled();
  await page.getByRole('link', { name: 'Schedule' }).click();
  await waitSettled();
  report.rows.afterUndo = await page.locator('.garage-schedule').innerText();
  report.rows.hatchWritable = await page.getByRole('button', { name: 'Update reading' }).count();
  await shot('strict-d-end-hatch-1280');

  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await waitSettled();
  report.rows.endRegister = await page.locator('main.garage').innerText();
  await shot('strict-d-end-register-1280');
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-d-g03-run3.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-d-g03-run3.json`);
}
