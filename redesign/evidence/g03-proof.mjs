import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'Synthetic wagon';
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
page.on('dialog', async (dialog) => {
  note('dialog', { type: dialog.type(), message: dialog.message() });
  await dialog.accept();
});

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

async function dismissToasts() {
  const close = page.locator('.toast-host button, .toast button').filter({ hasText: /×|Dismiss|Close/i });
  const count = await close.count();
  for (let i = 0; i < count; i += 1) {
    await close.nth(0).click({ timeout: 1000 }).catch(() => {});
  }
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

async function ensureVehicle() {
  let state = await waitSettled();
  if (state === 'absent' || state === 'locked') state = await unlockGarage();
  const body = await page.locator('main.garage').innerText();
  if (state === 'empty' || !body.includes(vehicleName)) {
    if (state !== 'empty') {
      const add = page.locator('[data-garage-add]').first();
      if (await add.count()) await add.click();
    } else {
      await page.locator('[data-garage-add]').click();
    }
    await page.locator('#garage-name').waitFor({ timeout: 10000 });
    await page.locator('#garage-name').fill(vehicleName);
    await page.getByRole('button', { name: 'Save vehicle' }).click();
  } else {
    const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
    if (await link.count()) {
      await link.click();
      await waitSettled();
    }
  }
  await page.waitForFunction(() => {
    const url = new URL(location.href);
    return url.pathname === '/garage' && /^gar_[A-Za-z0-9_-]{22}$/.test(url.searchParams.get('v') || '');
  }, null, { timeout: 30000 });
  await waitSettled();
  return new URL(page.url()).searchParams.get('v');
}

try {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  const vehicleId = await ensureVehicle();
  note('vehicle', { vehicleId, url: page.url() });
  await dismissToasts();

  const reverse = page.getByRole('button', { name: 'Reverse replacement' });
  if (await reverse.count()) {
    await reverse.click();
    await waitSettled();
  }
  const lastText = await page.locator('.garage-odometer__last').innerText().catch(() => '');
  if (!lastText.includes('12,450') && !lastText.includes('12450')) {
    await page.locator('[data-garage-add-reading]').click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    if ((await page.locator('#garage-reading-value').inputValue()) !== '') {
      throw new Error('Add reading draft was prefilled');
    }
    await page.locator('#garage-reading-value').fill('12450');
    await page.getByRole('button', { name: 'Save reading' }).click();
    await page.locator('.garage-odometer__last').filter({ hasText: /12,?450/ }).waitFor({ timeout: 20000 });
  }
  await waitSettled();
  await dismissToasts();
  const afterAdd = await page.locator('main.garage').innerText();
  if (!afterAdd.includes('not a new observation')) throw new Error('Last reading was not marked as context');
  await shot('coord-g03-reading-1280');

  await page.getByRole('button', { name: 'Update reading' }).click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
  if ((await page.locator('#garage-reading-value').inputValue()) !== '') {
    throw new Error('Update reading draft was prefilled');
  }
  const contextText = await page.locator('#garage-last-reading').innerText();
  if (!contextText.includes('Shown as context only')) throw new Error(`Missing context copy: ${contextText}`);
  await page.locator('#garage-reading-value').fill('100');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await page.getByText('lower than').waitFor({ timeout: 10000 });
  await dismissToasts();
  await shot('coord-g03-decrease-1280');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator('#garage-reading-value').waitFor({ state: 'detached', timeout: 10000 });

  await page.getByRole('button', { name: 'Record meter replacement' }).click();
  await page.locator('#garage-replace-opening').waitFor({ timeout: 10000 });
  await page.locator('#garage-replace-closing').fill('12480');
  await page.locator('#garage-replace-opening').fill('12');
  await page.getByRole('button', { name: 'Save replacement' }).click();
  await page.getByRole('button', { name: 'Reverse replacement' }).waitFor({ timeout: 20000 });
  await waitSettled();
  await dismissToasts();
  const afterReplace = await page.locator('main.garage').innerText();
  note('replacement', { body: afterReplace.slice(0, 700) });
  if (!afterReplace.includes('Meter replaced') && !afterReplace.includes('Comparable distance')) {
    throw new Error('Replacement did not publish continuity or gap copy');
  }
  await shot('coord-g03-replacement-1280');

  await page.reload({ waitUntil: 'networkidle' });
  let after = await waitSettled();
  if (after === 'locked' || after === 'absent') after = await unlockGarage();
  if (!page.url().includes(vehicleId)) {
    const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
    if (await link.count()) await link.click();
    await waitSettled();
  }
  const refreshBody = await page.locator('main.garage').innerText();
  if (!refreshBody.includes(vehicleName)) throw new Error('Refresh lost the vehicle');
  if (!(await page.getByRole('button', { name: 'Reverse replacement' }).count())) {
    throw new Error(`Refresh lost replacement state: ${refreshBody.slice(0, 400)}`);
  }
  note('refresh-ok', { url: page.url(), body: refreshBody.slice(0, 500) });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await dismissToasts();
  await shot('coord-g03-vehicle-390');
  await page.getByRole('button', { name: 'Update reading' }).click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
  await shot('coord-g03-form-390');
  const cancel = page.getByRole('button', { name: 'Cancel' });
  const cancelBox = await cancel.boundingBox();
  const saveBox = await page.getByRole('button', { name: 'Save reading' }).boundingBox();
  note('phone-actions', { cancelBox, saveBox });
  if (!cancelBox || cancelBox.height < 44 || !saveBox || saveBox.height < 44) {
    throw new Error('Phone reading actions are smaller than 44px');
  }
  await cancel.click();
  await page.locator('#garage-reading-value').waitFor({ state: 'detached', timeout: 10000 });
  await shot('coord-g03-after-cancel-390');

  report.pass = true;
  report.vehicleId = vehicleId;
} catch (error) {
  report.pass = false;
  report.fail = String(error && error.stack ? error.stack : error);
  report.url = page.url();
  report.title = await page.title().catch(() => '');
  report.state = await garageState().catch(() => null);
  report.body = await page.locator('body').innerText().catch(() => '');
  await page.screenshot({ path: `${out}/coord-g03-fail.png`, fullPage: true }).catch(() => {});
  console.error(report.fail);
} finally {
  await writeFile(`${out}/g03-proof.json`, JSON.stringify(report, null, 2));
  await browser.close();
}

if (!report.pass) process.exit(1);
