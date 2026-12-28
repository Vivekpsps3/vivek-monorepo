import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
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
await page.goto(base + '/hub', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const cut = await page.locator('.week-day.today .soundings-cut').evaluate((node) => {
  const box = node.getBoundingClientRect();
  const style = getComputedStyle(node);
  return { width: box.width, height: box.height, top: box.top, bottom: box.bottom, display: style.display };
});
await page.screenshot({ path: 'redesign/evidence/coord-hub-390.png' });
writeFileSync('redesign/evidence/coord-hub-cut-390.json', JSON.stringify(cut, null, 2));
console.log(JSON.stringify(cut, null, 2));
await browser.close();
