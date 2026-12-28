import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/Los_Angeles',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
page.on('requestfailed', (r) => console.error('requestfailed', r.url(), r.failure()?.errorText));

async function unlockIfNeeded() {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1000);
  const body = await page.locator('body').innerText();
  if (page.url().includes('/vault/setup') || /Create your vault/.test(body)) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    await page.getByRole('button', { name: /Create vault/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  } else if (page.url().includes('/vault/unlock') || /Unlock your vault/.test(body)) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function waitText(pred, ms, label) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < ms) {
    last = await page.locator('body').innerText();
    if (pred(last)) {
      console.log('READY', label, Date.now() - start, last.replace(/\s+/g, ' ').slice(0, 220));
      return last;
    }
    await page.waitForTimeout(400);
  }
  console.log('TIMEOUT', label, last.replace(/\s+/g, ' ').slice(0, 300));
  return last;
}

async function shot(name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  const text = await page.locator('body').innerText();
  await writeFile(`${out}${name}.json`, JSON.stringify({
    url: page.url(),
    title: await page.title(),
    h1: await page.locator('h1').first().textContent().catch(() => null),
    textHead: text.slice(0, 1800),
    recapturedAt: new Date().toISOString(),
  }, null, 2));
  console.log('SHOT', name, page.url());
}

await unlockIfNeeded();
await waitText((t) => /Net worth/.test(t) && /\$/.test(t) && /0\.00/.test(t), 30000, 'finance-desktop');

await page.goto(base + '/hub/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitText(
  (t) => /Synthetic habit/.test(t) && /Check in|Undo/.test(t) && !/Checking dates/.test(t),
  45000,
  'hub-desktop',
);
await shot('rereview-hub-1280');

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/hub/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitText(
  (t) => /Synthetic habit/.test(t) && /Check in|Undo/.test(t) && !/Checking dates/.test(t),
  45000,
  'hub-phone',
);
await shot('rereview-hub-390');

await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitText((t) => /Net worth/.test(t) && /\$/.test(t), 45000, 'finance-phone');
await shot('rereview-finance-390');

await browser.close();
