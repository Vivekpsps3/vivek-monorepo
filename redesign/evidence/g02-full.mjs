import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'Synthetic wagon';
const vin = 'SYNTHVIN000000001';
const plate = 'SYNTH01';
const report = { steps: [], pass: false };

await mkdir(out, { recursive: true });
function note(step, extra = {}) {
  report.steps.push({ step, ...extra });
  console.log(JSON.stringify({ step, ...extra }));
}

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
page.on('pageerror', (error) => console.error('pageerror', error.message));

async function settled() {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function dismissToast() {
  const close = page.locator('.toast button').first();
  if (await close.count()) await close.click().catch(() => {});
}

try {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  let state = await settled();
  note('open', { state, url: page.url(), title: await page.title() });
  if (state === 'absent') {
    await page.getByRole('link', { name: 'Set up vault' }).click();
    await page.getByRole('heading', { name: 'Create your vault' }).waitFor({ timeout: 20000 });
    await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await settled();
    note('after-setup', { state, url: page.url() });
  } else if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await settled();
    note('after-unlock', { state, url: page.url() });
  }
  if (state !== 'empty') throw new Error(`Expected empty Garage, got ${state}`);
  if ((await page.title()) !== 'Garage') throw new Error(`Title ${await page.title()}`);
  await dismissToast();
  await page.screenshot({ path: `${out}/garage-empty-1280.png`, fullPage: false });

  await page.locator('[data-garage-add]').click();
  await page.locator('#garage-name').waitFor({ timeout: 10000 });
  if (await page.locator('#garage-vin').count()) throw new Error('VIN visible before details');
  if (await page.locator('#garage-plate').count()) throw new Error('Plate visible before details');
  await dismissToast();
  await page.screenshot({ path: `${out}/garage-add-1280.png`, fullPage: false });
  note('add-form', {
    unit: await page.locator('#garage-unit').inputValue(),
    currency: await page.locator('#garage-currency').inputValue(),
    zone: await page.locator('#garage-zone').inputValue(),
  });

  await page.locator('#garage-name').fill(vehicleName);
  await page.getByRole('button', { name: 'Vehicle details' }).click();
  await page.locator('#garage-vin').waitFor({ timeout: 5000 });
  if ((await page.locator('#garage-vin').getAttribute('type')) !== 'password') throw new Error('VIN not concealed');
  if ((await page.locator('#garage-plate').getAttribute('type')) !== 'password') throw new Error('Plate not concealed');
  await page.locator('#garage-vin').fill(vin);
  await page.locator('#garage-plate').fill(plate);
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForFunction(() => /^gar_[A-Za-z0-9_-]{22}$/.test(new URL(location.href).searchParams.get('v') || ''), null, { timeout: 30000 });
  state = await settled();
  const savedUrl = page.url();
  const vehicleId = new URL(savedUrl).searchParams.get('v');
  const body = await page.locator('main.garage').innerText();
  note('saved', { state, url: savedUrl, title: await page.title(), hidden: body.includes('Hidden') });
  if ((await page.title()) !== 'Garage') throw new Error('Title changed');
  if (savedUrl.includes(vehicleName) || savedUrl.includes(vin) || savedUrl.includes(plate)) throw new Error('URL leaked private fields');
  if (!body.includes(vehicleName) || body.includes(vin) || body.includes(plate) || !body.includes('Hidden')) {
    throw new Error('Vehicle page privacy check failed');
  }
  await dismissToast();
  await page.screenshot({ path: `${out}/garage-vehicle-1280.png`, fullPage: false });

  await page.reload({ waitUntil: 'networkidle' });
  state = await settled();
  note('refresh', { state, url: page.url(), title: await page.title() });
  if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await settled();
  }
  const refreshBody = await page.locator('main.garage').innerText();
  if (!page.url().includes(vehicleId) || !refreshBody.includes(vehicleName) || (await page.title()) !== 'Garage') {
    throw new Error(`Refresh failed: ${page.url()} ${state}`);
  }
  note('refresh-ok', { url: page.url(), vehicleId });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await dismissToast();
  await page.screenshot({ path: `${out}/garage-vehicle-390.png`, fullPage: false });
  report.pass = true;
  report.vehicleId = vehicleId;
} catch (error) {
  report.pass = false;
  report.fail = String(error && error.stack ? error.stack : error);
  report.url = page.url();
  report.body = await page.locator('body').innerText().catch(() => '');
  await page.screenshot({ path: `${out}/garage-g02-fail.png`, fullPage: true }).catch(() => {});
  console.error(report.fail);
} finally {
  await writeFile('/tmp/garage-g02-full.json', JSON.stringify(report, null, 2));
  await browser.close();
}
if (!report.pass) process.exit(1);
