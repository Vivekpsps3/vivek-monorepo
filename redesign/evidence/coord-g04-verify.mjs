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

async function unlockIfNeeded() {
  if (await page.getByText('Unlock to open Garage.').count()) {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    await page.waitForURL(/\/garage/, { timeout: 20000 });
    await page.getByText('Unlock to open Garage.').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  }
}

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await unlockIfNeeded();
await page.waitForTimeout(800);
if (await page.getByRole('button', { name: 'Add vehicle' }).count() && !(await page.getByText(/wagon/i).count())) {
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  await page.locator('#garage-name').fill('Synthetic wagon');
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForTimeout(800);
}
const vehicle = page.getByRole('link', { name: /wagon/i }).first();
if (await vehicle.count()) await vehicle.click();
await page.waitForTimeout(800);

if (await page.getByRole('button', { name: /Add reading|Update reading/ }).count()) {
  const last = await page.locator('.garage-odometer__last').textContent().catch(() => '');
  if (!last || !/\d/.test(last)) {
    await page.getByRole('button', { name: /Add reading|Update reading/ }).click();
    await page.locator('#garage-reading-date').fill('2026-08-31');
    await page.locator('#garage-reading-value').fill('37000');
    await page.getByRole('button', { name: 'Save reading' }).click();
    await page.waitForTimeout(800);
  }
}

await page.getByRole('link', { name: 'Schedule' }).click();
await page.waitForTimeout(400);
report.scheduleTab = page.url();
if (await page.getByRole('button', { name: 'Add reminder' }).count()) {
  await page.getByRole('button', { name: 'Add reminder' }).click();
  await page.locator('#garage-reminder-name').fill('Tire rotation');
  await page.locator('#garage-reminder-months').fill('6');
  await page.locator('#garage-reminder-distance').fill('5000');
  await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
  await page.locator('#garage-reminder-baseline-value').fill('37000');
  await page.waitForTimeout(200);
  report.preview = await page.locator('.garage-notice').allTextContents();
  await page.getByRole('button', { name: 'Save reminder' }).click();
  await page.waitForTimeout(800);
}
report.scheduleText = await page.locator('.garage-schedule').innerText();

await page.getByRole('button', { name: 'Log service' }).click();
await page.locator('#garage-visit-date').fill('2026-12-25');
const lastGauge = ((await page.locator('.garage-odometer__last').textContent()) || '').replace(/[^\d.]/g, '');
const nextGauge = String(Math.max(Number(lastGauge) || 0, 12453) + 10);
await page.locator('#garage-visit-reading').fill(nextGauge);
const taskBox = page.getByRole('checkbox', { name: 'Tire rotation' }).first();
if (await taskBox.count()) await taskBox.check();
await page.waitForTimeout(200);
report.visitPreview = await page.locator('form[data-editing=visit] .garage-notice, form[data-editing=visit] .garage-error').allTextContents();
await page.getByRole('button', { name: 'Save visit' }).click();
await page.waitForTimeout(1000);
report.visitError = await page.locator('form[data-editing=visit] .garage-error, .garage-error').allTextContents().catch(() => []);
report.afterVisit = await page.locator('.garage-schedule').innerText().catch(() => '');
await page.getByRole('link', { name: 'History' }).click();
await page.waitForTimeout(400);
report.history = await page.locator('.garage-history').innerText().catch(() => '');
if (await page.getByRole('button', { name: 'Undo last visit' }).count()) {
  await page.getByRole('button', { name: 'Undo last visit' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('link', { name: 'Schedule' }).click();
  await page.waitForTimeout(400);
  report.afterUndo = await page.locator('.garage-schedule').innerText();
}

await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole('link', { name: 'Overview' }).click();
await page.waitForTimeout(400);
await page.evaluate(() => window.scrollTo(0, 0));
report.phone = await page.evaluate(() => {
  const dock = document.querySelector('.phone-dock, nav[aria-label="Phone"]');
  const rows = [...document.querySelectorAll('.garage-reading')].slice(0, 3).map(row => {
    const box = row.getBoundingClientRect();
    const edit = [...row.querySelectorAll('button')].find(btn => btn.textContent?.includes('Edit'));
    return { top: box.top, bottom: box.bottom, edit: edit?.textContent?.trim() ?? null };
  });
  return {
    scrollY: window.scrollY,
    dockTop: dock?.getBoundingClientRect().top ?? null,
    rows,
    overlay: document.querySelector('.vite-error-overlay, ng-component')?.textContent?.slice(0, 200) ?? null,
  };
});
await page.screenshot({ path: 'redesign/evidence/coord-g04-390.png', fullPage: false });
await page.setViewportSize({ width: 1280, height: 800 });
await page.screenshot({ path: 'redesign/evidence/coord-g04-1280.png', fullPage: false });
writeFileSync('redesign/evidence/coord-g04-verify.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
