import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';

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
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

try {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  let state = await settled();
  console.log(JSON.stringify({ step: 'open', state, url: page.url(), title: await page.title() }));
  if (state === 'locked') {
    await page.locator('a.garage-gate__action', { hasText: 'Unlock' }).click();
    await page.waitForURL((url) => url.pathname === '/finance/vault/unlock', { timeout: 20000 });
    await page.locator('#vault-passphrase').waitFor({ timeout: 20000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await settled();
    console.log(JSON.stringify({ step: 'after-unlock', state, url: page.url() }));
  }
  if (state !== 'ready') throw new Error(`Expected ready Garage, got ${state}`);
  const vehicleId = new URL(page.url()).searchParams.get('v');
  if (!vehicleId) {
    await page.locator('.garage-list__link').first().click();
    await page.waitForURL((url) => /^gar_[A-Za-z0-9_-]{22}$/.test(url.searchParams.get('v') || ''), { timeout: 15000 });
    state = await settled();
  }
  const body = await page.locator('main.garage').innerText();
  const title = await page.title();
  const url = page.url();
  if (title !== 'Garage') throw new Error(`Title ${title}`);
  if (!/v=gar_[A-Za-z0-9_-]{22}/.test(url)) throw new Error(`URL ${url}`);
  if (url.includes('Synthetic') || url.includes('SYNTH')) throw new Error('URL leaked private fields');
  if (!body.includes('Synthetic wagon') || !body.includes('Hidden')) throw new Error('Vehicle privacy check failed');
  if (body.includes('SYNTHVIN000000001') || body.includes('SYNTH01')) throw new Error('VIN or plate visible');
  await page.screenshot({ path: `${out}/garage-vehicle-1280.png`, fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/garage-vehicle-390.png`, fullPage: false });
  console.log(JSON.stringify({ pass: true, url, title, state }));
} catch (error) {
  console.error(String(error && error.stack ? error.stack : error));
  console.error(page.url());
  console.error(await page.locator('body').innerText().catch(() => ''));
  process.exitCode = 1;
} finally {
  await browser.close();
}
