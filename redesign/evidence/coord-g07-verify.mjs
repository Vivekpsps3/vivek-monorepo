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
const report = { errors: [] };
page.on('pageerror', err => report.errors.push(String(err)));

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
if (await page.getByText('Unlock to open Garage.').count()) {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.waitForURL(/\/garage/, { timeout: 20000 });
}
const vehicle = page.getByRole('link', { name: /wagon/i }).first();
if (await vehicle.count()) await vehicle.click();
await page.waitForTimeout(500);

report.before = await page.locator('.garage-vehicle').innerText();
if (await page.getByRole('button', { name: 'Archive vehicle' }).count()) {
  await page.getByRole('button', { name: 'Archive vehicle' }).click();
  await page.waitForTimeout(300);
  report.preview = await page.locator('.garage-archive').innerText();
  await page.getByRole('button', { name: 'Confirm archive' }).click();
  await page.waitForTimeout(800);
}
report.afterArchive = await page.locator('.garage-vehicle, .garage-index, main').first().innerText();
report.archivedNotice = await page.getByText(/Archived on/).count();
report.updateHidden = await page.getByRole('button', { name: /Update reading|Add reading/ }).count();

if (await page.getByRole('button', { name: 'Restore vehicle' }).count()) {
  await page.getByRole('button', { name: 'Restore vehicle' }).click();
  await page.waitForTimeout(300);
  report.restorePreview = await page.locator('.garage-archive').innerText();
  report.archivedEditCount = await page.getByRole('button', { name: 'Edit' }).count();
  if (await page.getByRole('button', { name: 'Confirm restore' }).count()) {
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(800);
  }
}
report.afterRestore = {
  update: await page.getByRole('button', { name: /Update reading/ }).count(),
  archived: await page.getByText(/Archived on/).count(),
  text: (await page.locator('.garage-odometer').innerText().catch(() => '')).slice(0, 400),
};

await page.getByRole('link', { name: 'History' }).click();
await page.waitForTimeout(400);
report.history = (await page.locator('.garage-history').innerText().catch(() => '')).slice(0, 800);

writeFileSync('redesign/evidence/coord-g07-verify.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
