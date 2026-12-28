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
await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
const field = page.locator('#vault-passphrase');
await field.waitFor({ timeout: 8000 }).catch(() => {});
if (await field.count()) {
  await field.fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: 'Unlock' }).click();
  await field.waitFor({ state: 'detached', timeout: 20000 }).catch(() => {});
}

const report = {};
await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
await page.getByRole('link', { name: /Synthetic wagon/ }).first().click();
await page.getByRole('button', { name: 'Archive vehicle' }).click();
report.archivePreview = {
  dateField: await page.locator('#garage-archive-on').count(),
  dateValue: await page.locator('#garage-archive-on').inputValue().catch(() => ''),
  pending: await page.locator('.garage-archive li').allTextContents(),
};
await page.screenshot({ path: 'redesign/evidence/coord-g07-archive-date-1280.png' });
await page.getByRole('button', { name: 'Keep active' }).click();

await page.goto(base + '/garage?tab=schedule', { waitUntil: 'domcontentloaded' });
await page.getByRole('link', { name: /Synthetic wagon/ }).first().click().catch(() => {});
await page.locator('.garage-tabs__link', { hasText: 'Schedule' }).click();
await page.waitForTimeout(500);
report.schedule = await page.locator('.garage-schedule li, .garage-reading').evaluateAll((nodes) =>
  nodes.map((node) => node.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean),
);

await page.goto(base + '/travel', { waitUntil: 'networkidle' });
report.travel = {
  heading: await page.locator('h1').first().textContent(),
  cards: await page.locator('a.trip-card').count(),
  prints: await page.locator('.route-print').count(),
  empty: await page.getByText(/No trips yet|No upcoming trips/).allTextContents(),
};
await page.screenshot({ path: 'redesign/evidence/coord-travel-1280.png' });

await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
await page.getByText(/balance sheet/i).first().waitFor({ timeout: 25000 }).catch(() => {});
report.finance = {
  heading: await page.locator('h1').first().textContent(),
  net: await page.getByText(/Net worth/i).count(),
};
await page.screenshot({ path: 'redesign/evidence/coord-finance-1280.png' });

await page.goto(base + '/pixels', { waitUntil: 'networkidle' });
report.pixels = {
  year: await page.locator('.year-grid').count(),
  pixel2: await page.locator('.pixel.l2').first().evaluate((node) => getComputedStyle(node).backgroundColor).catch(() => null),
};
await page.screenshot({ path: 'redesign/evidence/coord-pixels-1280.png' });

await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
report.town = {
  map: await page.locator('.viewport').first().boundingBox(),
};
await page.screenshot({ path: 'redesign/evidence/coord-town-1280.png' });

await page.goto(base + '/media', { waitUntil: 'networkidle' });
report.mediaNow = {
  heading: await page.locator('h1').first().evaluate((node) => ({
    text: node.textContent.trim(),
    clip: getComputedStyle(node).clip,
    width: node.getBoundingClientRect().width,
  })),
};
await page.screenshot({ path: 'redesign/evidence/coord-media-now-1280.png' });

writeFileSync('redesign/evidence/coord-g07-recheck.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
