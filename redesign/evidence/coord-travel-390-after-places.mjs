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
await page.goto(base + '/travel', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const cards = await page.locator('a.trip-card').evaluateAll((nodes) => nodes.slice(0, 3).map((node) => ({
  text: node.innerText,
  whenCount: node.querySelectorAll('.trip-card-when').length,
  placesCount: node.querySelectorAll('.trip-card-places').length,
  plain: Boolean(node.querySelector('.trip-plain')),
  bottom: node.getBoundingClientRect().bottom,
})));
const dock = await page.locator('.phone-dock').boundingBox();
await page.screenshot({ path: 'redesign/evidence/coord-travel-390.png' });
const report = { cards, dockTop: dock?.y ?? null };
writeFileSync('redesign/evidence/coord-travel-390-after-places.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
