import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';
const vehicleId = 'gar_4_JoFGYlVK8eThHK2Jaqag';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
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

async function settled() {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
}

async function unlockIfNeeded() {
  await settled();
  if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await settled();
  }
}

async function dismissToast() {
  const close = page.locator('.toast button, .toast [aria-label="Dismiss"], .toast [aria-label="Close"]').first();
  if (await close.count()) await close.click().catch(() => {});
  await page.waitForTimeout(300);
}

await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
await unlockIfNeeded();
await dismissToast();
await page.getByRole('button', { name: 'Add vehicle' }).click();
await page.locator('#garage-name').waitFor({ timeout: 10000 });
await dismissToast();
await page.screenshot({ path: `${out}/garage-add-1280.png`, fullPage: false });
console.log('add', page.url(), await page.title(), await page.locator('#garage-vin').count());
await page.getByRole('button', { name: 'Cancel' }).click();

await page.goto(`${base}/garage?v=${vehicleId}`, { waitUntil: 'networkidle' });
await unlockIfNeeded();
await dismissToast();
const body = await page.locator('main.garage').innerText();
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
  wagon: body.includes('Synthetic wagon'),
  hidden: body.includes('Hidden'),
  odometer: body.includes('Odometer'),
}));
await page.screenshot({ path: `${out}/garage-vehicle-1280.png`, fullPage: false });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/garage-vehicle-390.png`, fullPage: false });
await browser.close();
