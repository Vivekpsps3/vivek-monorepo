import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.env.CAPTURE_BASE || 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (error) => console.error('pageerror', error.message));

async function shot(name) {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  console.log('shot', name, page.url(), await page.title());
}

await page.goto(base + '/finance/vault/setup?next=/finance', { waitUntil: 'networkidle' });
await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 20000 });
await shot('vault-setup-1280');

const heading = await page.getByRole('heading', { level: 1 }).innerText();
if (/Create your vault/i.test(heading)) {
  await page.getByLabel('Vault passphrase').fill(passphrase);
  await page.getByLabel('Confirm passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Create vault' }).click();
  await page.waitForURL(/\/finance/, { timeout: 60000 });
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 30000 });
} else if (/Unlock/i.test(heading)) {
  await page.getByLabel('Vault passphrase').fill(passphrase);
  await page.getByRole('button', { name: /Unlock/ }).click();
  await page.waitForTimeout(4000);
}

await page.goto(base + '/finance', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await shot('finance-1280');

const shots = [
  ['hub-1280', '/hub/'],
  ['garage-1280', '/garage'],
  ['town-1280', '/town'],
  ['pixels-1280', '/pixels'],
  ['settings-1280', '/settings'],
  ['health-1280', '/town/health'],
  ['travel-1280', '/travel'],
  ['media-1280', '/media'],
];
for (const [name, path] of shots) {
  const response = await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  console.log(name, response?.status(), page.url(), await page.title());
}

await page.setViewportSize({ width: 390, height: 844 });
for (const [name, path] of [
  ['hub-390', '/hub/'],
  ['finance-390', '/finance'],
  ['garage-390', '/garage'],
  ['town-390', '/town'],
  ['settings-390', '/settings'],
]) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  console.log(name, page.url(), await page.title());
}

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const add = page.locator('[data-garage-add]');
if (await add.count()) {
  await add.click();
  await page.getByLabel('Vehicle name').waitFor({ timeout: 10000 });
  await shot('garage-add-1280');
  await page.getByLabel('Vehicle name').fill('Synthetic wagon');
  await page.getByRole('button', { name: /Save|Add vehicle|Create/ }).last().click();
  await page.waitForTimeout(2500);
  await shot('garage-saved-1280');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await shot('garage-refresh-1280');
}

await browser.close();
