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

await page.goto(`${base}/garage?v=${vehicleId}`, { waitUntil: 'networkidle', timeout: 60000 });
await settled();
if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  await settled();
}
const body = await page.locator('main.garage').innerText();
const title = await page.title();
console.log(JSON.stringify({ url: page.url(), title, hasWagon: body.includes('Synthetic wagon'), hidden: body.includes('Hidden') }));
if (title !== 'Garage' || !page.url().includes(vehicleId) || !body.includes('Synthetic wagon')) process.exit(1);
await page.screenshot({ path: `${out}/garage-vehicle-1280.png`, fullPage: false });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/garage-vehicle-390.png`, fullPage: false });
await browser.close();
