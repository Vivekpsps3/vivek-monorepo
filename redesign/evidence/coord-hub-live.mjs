import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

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
await page.goto(base + '/hub', { waitUntil: 'networkidle' });
if (await page.getByText(/Unlock/).count() && await page.locator('#vault-passphrase').count()) {
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.waitForTimeout(800);
}
if (page.url().includes('/finance/vault/unlock')) {
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.goto(base + '/hub', { waitUntil: 'networkidle' });
}
await page.waitForTimeout(2500);
const report = {
  url: page.url(),
  title: await page.title(),
  h1: await page.locator('h1').first().textContent().catch(() => ''),
  checking: await page.getByText('Checking dates').count(),
  checkIn: await page.getByRole('button', { name: /Check in/ }).count(),
  habits: await page.locator('[data-check], .habit, app-hub').first().innerText().catch(() => ''),
  body: (await page.locator('main').innerText().catch(() => '')).slice(0, 1200),
};
await page.screenshot({ path: 'redesign/evidence/coord-hub-live-1280.png', fullPage: false });
writeFileSync('redesign/evidence/coord-hub-live.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
