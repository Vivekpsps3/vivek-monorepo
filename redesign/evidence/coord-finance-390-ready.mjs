import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/finance', { waitUntil: 'networkidle' });
if (await page.locator('#vault-passphrase').count()) {
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
}
await page.getByText(/balance sheet/i).waitFor({ timeout: 25000 });
await page.getByRole('link', { name: /Net worth/i }).waitFor({ timeout: 25000 });
await page.waitForTimeout(500);
const report = await page.evaluate(() => {
  const dock = document.querySelector('.phone-dock');
  const worth = [...document.querySelectorAll('main *')].find((node) => /\$[0-9]/.test(node.textContent || '') && node.children.length === 0);
  return {
    h1: document.querySelector('h1')?.textContent?.trim() ?? '',
    worth: worth?.textContent?.trim() ?? '',
    dockTop: dock?.getBoundingClientRect().top ?? null,
    body: document.querySelector('main')?.innerText?.slice(0, 400) ?? '',
  };
});
await page.screenshot({ path: 'redesign/evidence/coord-finance-390.png' });
writeFileSync('redesign/evidence/coord-finance-390-ready.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
