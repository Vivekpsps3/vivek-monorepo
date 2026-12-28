import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire('/home/vivek/Deployments/vivek-visual-redesign/package.json');
const { chromium } = require('playwright');

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'UTC',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.setDefaultTimeout(20000);

async function overlayState() {
  return page.evaluate(() => {
    const overlay = document.querySelector('vite-error-overlay, .vite-error-overlay');
    const text = overlay ? (overlay.shadowRoot?.textContent || overlay.textContent || '') : '';
    return { present: !!overlay, text: text.replace(/\s+/g, ' ').trim().slice(0, 400) };
  });
}

async function waitSettled(timeout = 30000) {
  const overlay = await overlayState();
  if (overlay.present) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await page.locator('[data-garage-state]').waitFor({ timeout });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
let state = await waitSettled();
const start = {
  state,
  url: page.url(),
  title: await page.title(),
  body: (await page.locator('main.garage').innerText().catch(() => '')).slice(0, 2500),
};

if (state === 'absent') {
  await page.getByRole('link', { name: 'Set up vault' }).click();
  await page.getByRole('heading', { name: 'Create your vault' }).waitFor({ timeout: 20000 });
  await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
  await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
  await page.getByRole('button', { name: 'Create vault' }).click();
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  state = await waitSettled();
} else if (state === 'locked') {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').waitFor({ timeout: 10000 });
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  state = await waitSettled();
}

const after = {
  state,
  url: page.url(),
  title: await page.title(),
  heading: await page.locator('#garage-vehicle-name').innerText().catch(() => null),
  links: await page.locator('a.garage-list__link').evaluateAll((els) =>
    els.map((el) => ({
      href: el.getAttribute('href'),
      name: (el.querySelector('.garage-list__name')?.textContent || '').trim(),
      meta: (el.querySelector('.garage-list__meta')?.textContent || '').trim(),
    })),
  ),
  cuts: await page.locator('.soundings-cut, .garage-cut').count(),
  body: (await page.locator('main.garage').innerText().catch(() => '')).slice(0, 4000),
  three: await page.evaluate(() => ({
    canvas: document.querySelectorAll('canvas').length,
    threeScripts: [...document.querySelectorAll('script')].map((s) => s.src).filter((src) => /three/i.test(src)),
  })),
};

await page.screenshot({ path: `${out}/strict-f-start-1280.png`, fullPage: false });
const inventory = { startedAt: new Date().toISOString(), display: process.env.DISPLAY || '', start, after };
await writeFile(`${out}/strict-f-inventory.json`, JSON.stringify(inventory, null, 2));
console.log(JSON.stringify(inventory, null, 2));
await context.close();
await browser.close();
