import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('dialog', d => d.accept());

async function unlock() {
  if (await page.getByRole('link', { name: 'Unlock' }).count()) {
    await page.getByRole('link', { name: 'Unlock' }).first().click();
    await page.locator('#vault-passphrase').waitFor({ timeout: 15000 });
  }
  if (await page.locator('#vault-passphrase').count()) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    await page.waitForURL(url => !url.pathname.includes('/finance/vault/'), { timeout: 20000 });
  }
}

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await unlock();
if (!page.url().includes('/garage')) await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await page.getByRole('heading', { name: 'Garage' }).waitFor({ timeout: 15000 });
await page.getByText('Synthetic wagon').waitFor({ timeout: 20000 });
await page.locator('.garage-list__link', { hasText: 'Synthetic wagon' }).click();
await page.locator('.garage-tabs__link', { hasText: 'History' }).waitFor({ timeout: 15000 });
await page.locator('.garage-tabs__link', { hasText: 'History' }).click();
await page.getByRole('heading', { name: 'History' }).waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(400);
const historyText = await page.locator('main').innerText();
await page.locator('.garage-tabs__link', { hasText: 'Schedule' }).click();
await page.waitForTimeout(400);
const scheduleText = await page.locator('main').innerText();

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'Add vehicle' }).waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'Add vehicle' }).click();
await page.locator('#garage-name').fill('Delete proof wagon');
await page.getByRole('button', { name: 'Save vehicle' }).click();
await page.getByRole('heading', { name: 'Delete proof wagon' }).waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'Archive vehicle' }).click();
await page.locator('#garage-archive-on').waitFor({ timeout: 10000 });
await page.getByRole('button', { name: 'Confirm archive' }).click();
await page.getByRole('button', { name: 'Remove permanently' }).waitFor({ timeout: 15000 });
const archivedText = await page.locator('main').innerText();
await page.locator('#garage-delete-phrase').fill('Delete proof wagon');
await page.getByRole('button', { name: 'Remove permanently' }).click();
await page.waitForTimeout(800);
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
const afterDelete = await page.locator('main').innerText();
const iso = [...historyText.matchAll(/\d{4}-\d{2}-\d{2}/g), ...scheduleText.matchAll(/\d{4}-\d{2}-\d{2}/g), ...archivedText.matchAll(/\d{4}-\d{2}-\d{2}/g)].map(match => match[0]);
console.log(JSON.stringify({
  historyIso: historyText.match(/\d{4}-\d{2}-\d{2}/g) || [],
  scheduleIso: scheduleText.match(/\d{4}-\d{2}-\d{2}/g) || [],
  archivedIso: archivedText.match(/\d{4}-\d{2}-\d{2}/g) || [],
  historySample: historyText.slice(0, 500),
  scheduleSample: scheduleText.slice(0, 500),
  archivedHasRemove: archivedText.includes('Remove permanently'),
  deletedGone: !afterDelete.includes('Delete proof wagon'),
  wagonStillThere: afterDelete.includes('Synthetic wagon'),
  iso,
}, null, 2));
await page.screenshot({ path: 'redesign/evidence/coord-g07-delete-1280.png' });
await browser.close();
