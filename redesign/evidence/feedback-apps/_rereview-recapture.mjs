import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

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
const notes = {};

async function dismissOverlay() {
  const overlay = page.locator('vite-error-overlay, ng-component, .overlay, [class*="error-overlay"]');
  const text = await page.locator('body').innerText().catch(() => '');
  notes.lastOverlay = /saveClinicWeight|does not exist on type/.test(text);
  if (notes.lastOverlay) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
}

async function inspect() {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const dock = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dock ? dock.r.top : vh;
    const nativeBtnVisible = [...document.querySelectorAll('.btn')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        cls: String(el.className).slice(0, 80),
        visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh,
        y: Math.round(r.y),
      };
    }).filter((b) => b.visible);
    const localActionCount = document.querySelectorAll('button.action, a.action').length;
    const overlay = /saveClinicWeight|does not exist on type/.test(document.body.innerText);
    const clippedPrimary = [...document.querySelectorAll('button, a, ui-button, input, select')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70);
        return {
          text,
          y: Math.round(r.y),
          h: Math.round(r.height),
          underDock: dock ? r.bottom > dockTop + 2 && r.top < vh : false,
          clippedY: r.bottom > vh + 1,
        };
      })
      .filter((b) => b.text && b.h > 0 && b.y < vh && (b.underDock || (b.clippedY && b.y < vh - 8)));
    return {
      url: location.href,
      h1: document.querySelector('h1')?.textContent?.trim() || null,
      text: document.body.innerText.slice(0, 2400),
      nativeBtnVisible,
      localActionCount,
      overlay,
      dock: dock ? { y: Math.round(dock.r.y), h: Math.round(dock.r.height) } : null,
      clippedPrimary: clippedPrimary.slice(0, 20),
      leafletTiles: document.querySelectorAll('.leaflet-tile').length,
      uiButtons: document.querySelectorAll('ui-button').length,
    };
  });
}

async function shot(name) {
  await page.waitForTimeout(400);
  const info = await inspect();
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  await writeFile(`${out}${name}.json`, JSON.stringify(info, null, 2));
  console.log('SHOT', name, JSON.stringify({
    h1: info.h1,
    overlay: info.overlay,
    native: info.nativeBtnVisible.map((b) => b.text),
    actions: info.localActionCount,
    clipped: info.clippedPrimary.map((b) => b.text).slice(0, 8),
    tiles: info.leafletTiles,
    text: info.text.replace(/\s+/g, ' ').slice(0, 180),
  }));
  return info;
}

async function goto(path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
}

await goto('/finance');
await page.waitForTimeout(1000);
if (page.url().includes('/vault/unlock')) {
  await page.getByLabel('Vault passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
}
const start = Date.now();
while (Date.now() - start < 60000) {
  const text = await page.locator('body').innerText();
  if (/Net worth/.test(text) && /\$[0-9,]+\.\d{2}/.test(text) && !/Unlock your vault/.test(text)) break;
  await page.waitForTimeout(400);
}
notes.financeHome = (await page.locator('body').innerText()).match(/Net worth[\s\S]{0,60}/)?.[0];
console.log('NET', notes.financeHome);

await page.setViewportSize({ width: 1280, height: 800 });
await goto('/town');
await page.waitForTimeout(1500);
await dismissOverlay();
await shot('rereview-town-1280');

await goto('/town/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await dismissOverlay();
await shot('rereview-town-library-1280');

await goto('/town/clinic');
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 30000 }).catch(() => {});
await page.waitForTimeout(800);
await dismissOverlay();
await shot('rereview-health-clinic-1280');

await goto('/town/gym');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await dismissOverlay();
await shot('rereview-health-gym-1280');

await goto('/pixels');
await page.locator('.year-grid, [role="grid"]').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(800);
await dismissOverlay();
await shot('rereview-pixels-year-1280');

await goto('/travel/trips/new');
await page.getByRole('heading', { name: 'Plan a trip' }).waitFor({ timeout: 20000 });
notes.planOpenInputs = await page.locator('input, textarea, select').count();
const manual = page.getByRole('button', { name: 'Manual', exact: true });
notes.manualCount = await manual.count();
if (notes.manualCount) {
  await manual.click();
  await page.waitForTimeout(700);
}
await shot('rereview-travel-plan-manual-1280');
notes.planManualText = (await page.locator('body').innerText()).slice(0, 1400);
notes.planManualInputs = await page.locator('input, textarea, select').evaluateAll((els) => els.map((e) => ({
  tag: e.tagName, type: e.getAttribute('type'), id: e.id,
  label: e.getAttribute('aria-label') || e.labels?.[0]?.textContent?.trim() || '',
  y: Math.round(e.getBoundingClientRect().y),
})));

await goto('/settings/game');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(400);
await shot('rereview-settings-game-theme-1280');
notes.gameTheme = await page.locator('a.btn, ui-button, a').evaluateAll((els) => els
  .filter((e) => /Color theme/i.test(e.textContent || ''))
  .map((e) => ({ tag: e.tagName, cls: e.className, text: e.textContent.trim() })));

await page.setViewportSize({ width: 390, height: 844 });
await goto('/hub/');
const hubStart = Date.now();
while (Date.now() - hubStart < 25000) {
  const text = await page.locator('body').innerText();
  if (/Today’s habits|Today's habits/.test(text) && /Check in|Undo|Synthetic habit/.test(text) && !/Checking dates/.test(text)) break;
  await page.waitForTimeout(400);
}
await page.waitForTimeout(600);
await shot('rereview-hub-390');
notes.hub390 = {
  h1: await page.locator('h1').first().innerText().catch(() => null),
  checkIn: await page.getByRole('button', { name: 'Check in' }).count(),
  text: (await page.locator('body').innerText()).slice(0, 900),
};

await goto('/travel/trips/new');
await page.getByRole('heading', { name: 'Plan a trip' }).waitFor({ timeout: 20000 });
if (await page.getByRole('button', { name: 'Manual', exact: true }).count()) {
  await page.getByRole('button', { name: 'Manual', exact: true }).click();
  await page.waitForTimeout(700);
}
await shot('rereview-travel-plan-manual-390');
notes.planManual390 = await page.locator('input, textarea, select, button, ui-button').evaluateAll((els) => els.map((e) => {
  const r = e.getBoundingClientRect();
  return {
    text: (e.getAttribute('aria-label') || e.textContent || e.id || '').trim().replace(/\s+/g, ' ').slice(0, 50),
    y: Math.round(r.y),
    h: Math.round(r.height),
    inView: r.top >= 0 && r.bottom <= innerHeight,
  };
}).filter((x) => x.h > 0).slice(0, 30));

await goto('/town/clinic');
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 }).catch(() => {});
await dismissOverlay();
await shot('rereview-health-clinic-390');

await goto('/pixels');
await page.locator('.year-grid, [role="grid"]').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(800);
await dismissOverlay();
await shot('rereview-pixels-year-390');

await goto('/town');
await page.waitForTimeout(1000);
await dismissOverlay();
await shot('rereview-town-390');

await writeFile(`${out}rereview-recapture-notes.json`, JSON.stringify(notes, null, 2));
await browser.close();
console.log('NOTES', JSON.stringify(notes, null, 2).slice(0, 5000));
console.log('DONE');
