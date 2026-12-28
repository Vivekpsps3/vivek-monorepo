import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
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
page.on('pageerror', (e) => console.error('pageerror', e.message));

async function unlock() {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  console.log('UNLOCK_URL', page.url(), (await page.locator('h1').first().innerText().catch(() => '')));
  if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
  const start = Date.now();
  while (Date.now() - start < 45000) {
    const text = await page.locator('body').innerText();
    if (/\$[0-9,]+\.\d{2}/.test(text) || /First steps/.test(text)) {
      console.log('HOME_READY', text.match(/Net worth[\s\S]{0,40}|First steps/)?.[0]);
      return;
    }
    await page.waitForTimeout(400);
  }
  console.log('HOME_TEXT', (await page.locator('body').innerText()).slice(0, 400));
}

await unlock();
await page.screenshot({ path: `${out}finance-home-probe-1280.png` });
const plot = await page.evaluate(() => {
  const t = document.body.innerText;
  const i = t.indexOf('Where did the month');
  return {
    scheduled: /Scheduled/.test(t),
    refresh: /Refresh prices/.test(t),
    snippet: i >= 0 ? t.slice(i, i + 900) : t.slice(0, 400),
  };
});
console.log('PLOT', JSON.stringify(plot));
await page.evaluate(() => window.scrollTo(0, 720));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}finance-home-plot-1280.png` });

await page.goto(base + '/travel/trips/new', { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'Plan a trip' }).waitFor({ timeout: 20000 });
console.log('PLAN_BEFORE_INPUTS', await page.locator('input, textarea, select').count());
await page.getByRole('button', { name: 'Manual' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}travel-plan-manual-1280.png` });
console.log('PLAN_AFTER', (await page.locator('body').innerText()).slice(0, 900));
console.log('PLAN_INPUTS', await page.locator('input, textarea, select').evaluateAll((els) => els.map((e) => ({
  tag: e.tagName, type: e.getAttribute('type'), id: e.id, label: e.getAttribute('aria-label'),
}))));

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/travel/trips/new', { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: 'Manual' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}travel-plan-manual-390.png` });
const savePlan = await page.getByRole('button', { name: /Save|Create|Plan/ }).all();
for (const btn of savePlan) {
  const box = await btn.boundingBox();
  console.log('PLAN_BTN_390', await btn.innerText(), box);
}

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/travel/trips/21', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
console.log('MAP', JSON.stringify(await page.evaluate(() => ({
  leaflet: !!document.querySelector('.leaflet-container'),
  tiles: document.querySelectorAll('.leaflet-tile').length,
  places: document.body.innerText.includes('Places'),
}))));
await page.screenshot({ path: `${out}travel-trip-mapwait-1280.png` });

await page.goto(base + '/media/item/180', { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'Synthetic book 179' }).waitFor({ timeout: 20000 });
console.log('MEDIA_SAVE', await page.getByRole('button', { name: /Save/ }).first().boundingBox().catch(() => null));
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/media/item/180', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(700);
console.log('MEDIA_SAVE_390', await page.getByRole('button', { name: /Save/ }).first().boundingBox().catch(() => null));
await page.screenshot({ path: `${out}media-detail-390-fullcheck.png` });

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/settings/game', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(700);
console.log('GAME_BTN', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.btn')].map((el) => ({
  text: el.textContent.trim(), cls: el.className,
})))));
await page.screenshot({ path: `${out}settings-game-1280.png` });

await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: 'Send dispatch' }).click();
await page.waitForTimeout(500);
console.log('DISPATCH_TEXT', (await page.locator('body').innerText()).match(/Dispatch[\s\S]{0,120}/)?.[0]);
await page.screenshot({ path: `${out}public-home-dispatch-1280.png` });

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: 'Send dispatch' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}public-home-dispatch-390.png` });

await page.setViewportSize({ width: 1280, height: 800 });
for (const path of ['/hub', '/finance', '/finance/have?t=holdings', '/finance/spending', '/travel', '/media', '/town', '/town/clinic', '/pixels', '/settings', '/settings/appearance', '/settings/game', '/']) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => ({
    btn: [...document.querySelectorAll('.btn')].map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)),
    action: document.querySelectorAll('button.action, a.action').length,
    ui: document.querySelectorAll('ui-button').length,
  }));
  console.log('CTRL', path, JSON.stringify(info));
}

await browser.close();
console.log('PROBE_DONE');
