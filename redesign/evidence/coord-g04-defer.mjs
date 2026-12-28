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
page.on('dialog', d => d.accept());
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
if (await page.getByText('Unlock to open Garage.').count()) {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.waitForURL(/\/garage/, { timeout: 20000 });
}
const vehicle = page.getByRole('link', { name: /wagon/i }).first();
if (await vehicle.count()) await vehicle.click();
await page.getByRole('link', { name: 'Schedule' }).click();
await page.waitForTimeout(400);
const report = {};
await page.getByRole('button', { name: 'Defer' }).first().click();
await page.locator('#garage-defer-on').fill('2026-12-31');
await page.getByRole('button', { name: 'Save deferral' }).click();
await page.waitForTimeout(800);
report.afterDefer = await page.locator('.garage-schedule').innerText();
if (await page.getByRole('button', { name: 'Resume' }).count()) {
  await page.getByRole('button', { name: 'Resume' }).first().click();
  await page.waitForTimeout(800);
}
report.afterResume = await page.locator('.garage-schedule').innerText();
writeFileSync('redesign/evidence/coord-g04-defer.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
