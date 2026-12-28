import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const name = 'G02 proof coupe';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
  return !!state && state !== 'loading';
});
if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  });
}
await page.getByRole('button', { name: 'Add vehicle' }).click();
await page.locator('#garage-name').fill(name);
await page.getByRole('button', { name: 'Save vehicle' }).click();
await page.waitForFunction(() => /^gar_[A-Za-z0-9_-]{22}$/.test(new URL(location.href).searchParams.get('v') || ''), null, { timeout: 30000 });
const url = page.url();
const title = await page.title();
const body = await page.locator('main.garage').innerText();
console.log(JSON.stringify({ url, title, hasName: body.includes(name), titleOk: title === 'Garage' && !title.includes(name) }));
if (!url.includes('?v=gar_') || title !== 'Garage' || url.includes(name) || !body.includes(name)) process.exit(1);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
  return !!state && state !== 'loading';
});
console.log(JSON.stringify({ refreshUrl: page.url(), refreshState: await page.locator('[data-garage-state]').getAttribute('data-garage-state'), refreshHasName: (await page.locator('main.garage').innerText()).includes(name) }));
await browser.close();
