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
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
if (await page.getByText('Unlock to open Garage.').count()) {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.waitForURL(/\/garage/, { timeout: 20000 });
}
const hatch = page.getByRole('link', { name: /Strict G03 hatch/i }).first();
if (await hatch.count()) await hatch.click();
await page.waitForTimeout(500);
const readings = await page.locator('.garage-readings .garage-reading').evaluateAll((nodes) =>
  nodes.map((node) => ({
    text: node.innerText.replace(/\s+/g, ' ').trim(),
    bottom: node.getBoundingClientRect().bottom,
  })),
);
const dock = await page.locator('.phone-dock').boundingBox();
const showAll = await page.getByRole('button', { name: /Show all .* readings/ }).count();
await page.screenshot({ path: 'redesign/evidence/coord-g03-four-readings-390.png' });

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
const wagon = page.getByRole('link', { name: /wagon/i }).first();
if (await wagon.count()) await wagon.click();
await page.getByRole('button', { name: 'Archive vehicle' }).click();
const archiveDate = page.locator('#garage-archive-on');
await archiveDate.waitFor({ timeout: 5000 });
const archiveValue = await archiveDate.inputValue();
await page.getByRole('button', { name: 'Keep active' }).click();

const report = {
  readingCount: readings.length,
  readings,
  dockTop: dock?.y ?? null,
  lastBottom: readings.at(-1)?.bottom ?? null,
  showAll,
  archiveValue,
};
writeFileSync('redesign/evidence/coord-g07-archive-date.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
