import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'G02 proof wagon';
const vin = 'SYNTHVIN000000002';
const plate = 'SYNTH02';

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
  if (state === 'locked') {
    await page.locator('a.garage-gate__action', { hasText: 'Unlock' }).click();
    await page.waitForURL((url) => url.pathname === '/finance/vault/unlock', { timeout: 20000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await settled();
  }
  if (state !== 'ready' && state !== 'empty') throw new Error(`Unexpected Garage state ${state}`);

  await page.getByRole('button', { name: 'Add vehicle' }).click();
  await page.locator('#garage-name').waitFor({ timeout: 10000 });
  await page.locator('#garage-name').fill(vehicleName);
  await page.getByRole('button', { name: 'Vehicle details' }).click();
  await page.locator('#garage-vin').fill(vin);
  await page.locator('#garage-plate').fill(plate);
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForFunction(() => /^gar_[A-Za-z0-9_-]{22}$/.test(new URL(location.href).searchParams.get('v') || ''), null, { timeout: 30000 });
  state = await settled();
  const vehicleId = new URL(page.url()).searchParams.get('v');
  let body = await page.locator('main.garage').innerText();
  if ((await page.title()) !== 'Garage') throw new Error('Title changed');
  if (page.url().includes(vehicleName) || page.url().includes(vin) || page.url().includes(plate)) {
    throw new Error('URL leaked private fields');
  }
  if (!body.includes(vehicleName) || body.includes(vin) || body.includes(plate) || !body.includes('Hidden')) {
    throw new Error('Saved vehicle privacy check failed');
  }
  if (!body.includes('No odometer reading yet')) throw new Error('Expected a vehicle with no reading');

  await page.reload({ waitUntil: 'networkidle' });
  state = await settled();
  if (state === 'locked') {
    await page.locator('a.garage-gate__action', { hasText: 'Unlock' }).click();
    await page.waitForURL((url) => url.pathname === '/finance/vault/unlock', { timeout: 20000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await settled();
  }
  body = await page.locator('main.garage').innerText();
  if (!page.url().includes(vehicleId) || !body.includes(vehicleName) || (await page.title()) !== 'Garage') {
    throw new Error(`Refresh failed ${page.url()} ${state}`);
  }
  if (body.includes(vin) || body.includes(plate) || !body.includes('Hidden')) {
    throw new Error('Refresh revealed VIN or plate');
  }

  await page.screenshot({ path: `${out}/garage-vehicle-1280.png`, fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/garage-vehicle-390.png`, fullPage: false });
  console.log(JSON.stringify({ pass: true, url: page.url(), vehicleId, title: await page.title(), state }));
} catch (error) {
  console.error(String(error && error.stack ? error.stack : error));
  console.error(page.url());
  console.error(await page.locator('body').innerText().catch(() => ''));
  process.exitCode = 1;
} finally {
  await browser.close();
}
