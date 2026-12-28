import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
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
page.on('pageerror', (error) => console.error('pageerror', error.message));

async function settled() {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function unlockIfNeeded(state) {
  if (state !== 'locked') return state;
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  return settled();
}

try {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  let state = await unlockIfNeeded(await settled());
  if (state !== 'ready') throw new Error(`Expected ready Garage, got ${state}`);
  const vehicleId = new URL(page.url()).searchParams.get('v');
  if (!vehicleId || !/^gar_[A-Za-z0-9_-]{22}$/.test(vehicleId)) {
    const href = await page.locator('.garage-list__link').first().getAttribute('href');
    if (!href) throw new Error('No vehicle link');
    await page.goto(new URL(href, base).toString(), { waitUntil: 'networkidle' });
    state = await unlockIfNeeded(await settled());
  }
  if ((await page.title()) !== 'Garage') throw new Error(`Title ${await page.title()}`);
  await page.locator('[data-garage-add-reading]').click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
  if ((await page.locator('#garage-reading-value').inputValue()) !== '') {
    throw new Error('Last reading was copied into the new observation');
  }
  await page.locator('#garage-reading-value').fill('42180');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await page.getByText('42,180 mi', { exact: true }).first().waitFor({ timeout: 20000 });
  const afterSave = await page.locator('main.garage').innerText();
  if (!afterSave.includes('not a new observation')) throw new Error('Last reading context missing');
  if ((await page.title()) !== 'Garage') throw new Error('Title changed after reading save');
  if (page.url().includes('42180') || page.url().includes('Synthetic')) throw new Error('URL leaked reading or name');

  await page.reload({ waitUntil: 'networkidle' });
  state = await unlockIfNeeded(await settled());
  const refreshed = await page.locator('main.garage').innerText();
  if (!refreshed.includes('42,180 mi') || (await page.title()) !== 'Garage') {
    throw new Error(`Reading did not survive refresh: ${state} ${page.url()}`);
  }

  await page.getByRole('button', { name: 'Record meter replacement' }).click();
  await page.locator('#garage-replace-opening').waitFor({ timeout: 10000 });
  await page.locator('#garage-replace-closing').fill('42200');
  await page.locator('#garage-replace-opening').fill('12');
  await page.getByRole('button', { name: 'Save replacement' }).click();
  await page.getByText('12 mi', { exact: true }).first().waitFor({ timeout: 20000 });
  const afterReplace = await page.locator('main.garage').innerText();
  if (!afterReplace.includes('Comparable distance')) throw new Error('Known replacement did not keep comparable distance');
  if (afterReplace.includes('Continuity stays unknown')) throw new Error('Known closing was treated as a gap');
  if ((await page.title()) !== 'Garage') throw new Error('Title changed after replacement');

  console.log(JSON.stringify({
    pass: true,
    url: page.url(),
    title: await page.title(),
    state,
  }));
} catch (error) {
  console.error(String(error && error.stack ? error.stack : error));
  console.error(await page.locator('body').innerText().catch(() => ''));
  process.exitCode = 1;
} finally {
  await browser.close();
}
