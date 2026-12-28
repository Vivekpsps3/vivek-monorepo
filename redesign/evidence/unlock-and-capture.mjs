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
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/Los_Angeles',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (error) => console.error('pageerror', error.message));

async function shot(name) {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  console.log('shot', name, page.url(), await page.title());
}

async function unlockIfNeeded() {
  await page.goto(base + '/finance', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/setup')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByLabel('Confirm passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((url) => !url.pathname.includes('/vault/'), { timeout: 90000 });
  } else if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => !url.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

await unlockIfNeeded();
await page.goto(base + '/finance', { waitUntil: 'networkidle' });
await page.locator('app-dashboard, .dashboard, h1').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(2000);
console.log('finance-text', (await page.locator('main, .page, body').first().innerText()).slice(0, 500));
await shot('finance-1280');
await page.goto(base + '/finance?close=1', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await shot('finance-close-1280');

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const garageState = await page.locator('[data-garage-state]').getAttribute('data-garage-state');
console.log('garage-state', garageState, (await page.locator('main').innerText()).slice(0, 400));
await shot('garage-1280');
if (garageState === 'empty' || garageState === 'ready') {
  const add = page.getByRole('button', { name: 'Add vehicle' }).first();
  if (await add.count()) {
    await add.click();
    await page.getByLabel('Vehicle name').waitFor({ timeout: 10000 });
    await shot('garage-add-1280');
    if (garageState === 'empty') {
      await page.getByLabel('Vehicle name').fill('Harbor wagon');
      await page.getByRole('button', { name: 'Save vehicle' }).click();
      await page.waitForTimeout(2500);
      await shot('garage-saved-1280');
    } else {
      await page.getByRole('button', { name: 'Cancel' }).click();
    }
  }
}
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('garage-refresh', await page.locator('[data-garage-state]').getAttribute('data-garage-state'), (await page.locator('main').innerText()).slice(0, 300));
await shot('garage-refresh-1280');

await page.goto(base + '/town/clinic', { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
console.log('clinic', page.url(), await page.title(), (await page.locator('body').innerText()).slice(0, 300));
await shot('health-1280');

await page.goto(base + '/hub/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await shot('hub-unlocked-1280');

await page.setViewportSize({ width: 390, height: 844 });
for (const [name, path] of [
  ['finance-390', '/finance'],
  ['garage-390', '/garage'],
  ['health-390', '/town/clinic'],
  ['hub-390', '/hub/'],
]) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  console.log(name, page.url(), await page.title(), 'overflow', overflow);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
}

await browser.close();
