import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'Synthetic wagon';
const vin = 'SYNTHVIN000000001';
const plate = 'SYNTH01';
const report = { steps: [], fail: null };

await mkdir(out, { recursive: true });

function note(step, extra = {}) {
  report.steps.push({ step, ...extra, at: new Date().toISOString() });
  console.log(JSON.stringify({ step, ...extra }));
}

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

async function garageState() {
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function waitSettled(timeout = 30000) {
  await page.locator('[data-garage-state]').waitFor({ timeout });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout });
  return garageState();
}

async function shot(name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url(), title: await page.title() });
}

async function unlockGarage() {
  const state = await garageState();
  if (state === 'absent') {
    await page.getByRole('link', { name: 'Set up vault' }).click();
    await page.getByRole('heading', { name: 'Create your vault' }).waitFor({ timeout: 20000 });
    await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
  } else if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').waitFor({ timeout: 10000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  } else {
    return state;
  }
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  const next = await waitSettled();
  note('vault-returned', { state: next, url: page.url(), title: await page.title() });
  return next;
}

function assertPrivate(url, title, secrets) {
  if (title !== 'Garage') throw new Error(`Title was ${title}`);
  for (const secret of secrets) {
    if (title.includes(secret) || url.includes(secret)) throw new Error(`Private field leaked: ${secret} in ${title} ${url}`);
  }
  const parsed = new URL(url);
  if (parsed.pathname !== '/garage') throw new Error(`Unexpected path ${url}`);
  if ([...parsed.searchParams.keys()].some((key) => key !== 'v' && key !== 'tab')) {
    throw new Error(`Unexpected URL keys: ${url}`);
  }
  const vehicleId = parsed.searchParams.get('v');
  if (vehicleId && !/^gar_[A-Za-z0-9_-]{22}$/.test(vehicleId)) {
    throw new Error(`Non-opaque vehicle id: ${url}`);
  }
  return vehicleId;
}

try {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  let state = await waitSettled();
  note('open-garage', { state, url: page.url(), title: await page.title() });
  if (state === 'absent' || state === 'locked') state = await unlockGarage();
  if ((await page.title()) !== 'Garage') throw new Error(`Title ${await page.title()}`);

  const bodyNow = await page.locator('main.garage').innerText();
  const alreadyHasFirst = bodyNow.includes(vehicleName);

  if (state === 'empty') {
    await shot('garage-empty-1280');
    await page.locator('[data-garage-add]').click();
    await page.locator('#garage-name').waitFor({ timeout: 10000 });
    if (await page.locator('#garage-vin').count()) throw new Error('VIN visible before details');
    await shot('garage-add-1280');
    await page.locator('#garage-name').fill(vehicleName);
    note('defaults', {
      unit: await page.locator('#garage-unit').inputValue(),
      currency: await page.locator('#garage-currency').inputValue(),
      zone: await page.locator('#garage-zone').inputValue(),
    });
    await page.getByRole('button', { name: 'Vehicle details' }).click();
    await page.locator('#garage-vin').waitFor({ timeout: 5000 });
    if ((await page.locator('#garage-vin').getAttribute('type')) !== 'password') throw new Error('VIN not concealed');
    if ((await page.locator('#garage-plate').getAttribute('type')) !== 'password') throw new Error('Plate not concealed');
    await page.locator('#garage-vin').fill(vin);
    await page.locator('#garage-plate').fill(plate);
    await page.getByRole('button', { name: 'Save vehicle' }).click();
  } else if ((state === 'ready' || state === 'incomplete') && alreadyHasFirst) {
    note('reuse-existing-first-vehicle', { state, url: page.url() });
    const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
    if (await link.count()) {
      await link.click();
      await waitSettled();
    }
  } else {
    throw new Error(`Unexpected Garage state ${state}: ${bodyNow.slice(0, 300)}`);
  }

  await page.waitForFunction(() => {
    const url = new URL(location.href);
    return url.pathname === '/garage' && /^gar_[A-Za-z0-9_-]{22}$/.test(url.searchParams.get('v') || '');
  }, null, { timeout: 30000 });
  await waitSettled();

  const savedUrl = page.url();
  const savedTitle = await page.title();
  const body = await page.locator('main.garage').innerText();
  const vehicleId = assertPrivate(savedUrl, savedTitle, [vehicleName, vin, plate, 'Synthetic hatch', 'Synthetic coupe']);
  if (!vehicleId) throw new Error(`Missing opaque id in ${savedUrl}`);
  if (!body.includes(vehicleName)) throw new Error('Saved vehicle name not shown');
  if (body.includes(vin) || body.includes(plate)) throw new Error('VIN/plate visible before reveal');
  if (body.includes('Hidden') === false && (body.includes('VIN') || body.includes('Plate'))) {
    throw new Error('Identifiers were not concealed on the vehicle page');
  }
  note('saved', { url: savedUrl, title: savedTitle, vehicleId, concealed: body.includes('Hidden'), body: body.slice(0, 500) });
  await shot('garage-vehicle-1280');

  await page.reload({ waitUntil: 'networkidle' });
  let after = await waitSettled();
  note('after-refresh', { state: after, url: page.url(), title: await page.title() });
  if (after === 'locked' || after === 'absent') after = await unlockGarage();
  if (after !== 'ready' && after !== 'incomplete') {
    throw new Error(`Refresh did not reopen Garage, state=${after} url=${page.url()}`);
  }
  if (!page.url().includes(vehicleId)) {
    const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
    if (await link.count()) await link.click();
    await waitSettled();
  }
  const refreshUrl = page.url();
  const refreshBody = await page.locator('main.garage').innerText();
  assertPrivate(refreshUrl, await page.title(), [vehicleName, vin, plate]);
  if (!refreshUrl.includes(vehicleId)) throw new Error(`Refresh lost vehicle id: ${refreshUrl}`);
  if (!refreshBody.includes(vehicleName)) throw new Error('Refresh did not show the same vehicle');
  note('refresh-ok', { url: refreshUrl, vehicleId, body: refreshBody.slice(0, 400) });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await shot('garage-vehicle-390');

  report.pass = true;
  report.vehicleId = vehicleId;
  report.refreshUrl = refreshUrl;
} catch (error) {
  report.pass = false;
  report.fail = String(error && error.stack ? error.stack : error);
  report.url = page.url();
  report.title = await page.title().catch(() => '');
  report.state = await garageState().catch(() => null);
  report.body = await page.locator('body').innerText().catch(() => '');
  await page.screenshot({ path: `${out}/garage-g02-fail.png`, fullPage: true }).catch(() => {});
  console.error(report.fail);
} finally {
  await writeFile('/tmp/garage-g02-proof.json', JSON.stringify(report, null, 2));
  await browser.close();
}

if (!report.pass) process.exit(1);
