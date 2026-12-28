import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
await mkdir(out, { recursive: true });

const notes = {
  capturedAt: new Date().toISOString(),
  unlock: null,
  financeWait: null,
  screens: [],
};

const browser = await chromium.launch({ executablePath: chrome, headless: true });

function boxOf(r) {
  return {
    x: Math.round(r.x),
    y: Math.round(r.y),
    w: Math.round(r.width),
    h: Math.round(r.height),
    top: Math.round(r.top),
    bottom: Math.round(r.bottom),
    left: Math.round(r.left),
    right: Math.round(r.right),
  };
}

async function inspect(page) {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? dockEl.r.top : null;
    const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().slice(0, 40), box: { x: r.x, y: r.y, w: r.width, h: r.height } };
    });
    const shoreline = document.querySelector('.shoreline, img.shoreline, [class*="shoreline"]');
    const shorelineInfo = shoreline
      ? {
          tag: shoreline.tagName.toLowerCase(),
          cls: String(shoreline.className || ''),
          src: shoreline.getAttribute('src') || shoreline.currentSrc || null,
          box: (() => {
            const r = shoreline.getBoundingClientRect();
            return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom };
          })(),
          objectFit: getComputedStyle(shoreline).objectFit,
        }
      : null;
    const h1 = document.querySelector('h1');
    const h1Style = h1 ? getComputedStyle(h1) : null;
    const qty = [...document.querySelectorAll('[class*="quantity"], .net-worth, [data-net-worth], .home-tile__value')]
      .slice(0, 6)
      .map((el) => ({
        text: (el.textContent || '').trim().slice(0, 40),
        font: getComputedStyle(el).fontFamily,
        size: getComputedStyle(el).fontSize,
        weight: getComputedStyle(el).fontWeight,
      }));
    const toasts = [...document.querySelectorAll('[role="status"], [role="alert"], .toast, ui-toast, .notice, .banner')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 180),
          box: { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom },
        };
      })
      .filter((t) => t.box.w > 8 && t.box.h > 8 && t.box.bottom > 0 && t.box.top < vh);
    const actions = [...document.querySelectorAll('button, a, input, select, textarea, [role="button"]')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 80);
        return {
          text,
          tag: el.tagName.toLowerCase(),
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
        };
      })
      .filter((b) => b.w > 0 && b.h > 0 && b.top < vh && b.bottom > 0);
    const dockCovered = dockTop == null
      ? []
      : actions.filter((b) => b.bottom > dockTop + 2 && b.top < vh && !['Hub', 'Apps', 'Add', 'Find', 'Sections'].includes(b.text));
    const clipped = actions.filter((b) => b.bottom > vh + 1 && b.top < vh - 4 && b.top >= 0);
    const toastCovered = [];
    for (const toast of toasts) {
      for (const action of actions) {
        const overlap =
          action.x < toast.box.x + toast.box.w &&
          action.x + action.w > toast.box.x &&
          action.y < toast.box.y + toast.box.h &&
          action.y + action.h > toast.box.y;
        if (overlap && toast.text && !toast.text.includes(action.text.slice(0, 20))) {
          toastCovered.push({ toast: toast.text.slice(0, 80), action: action.text, actionBox: action });
        }
      }
    }
    const vermilionHits = [];
    for (const el of document.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      const colors = [s.color, s.backgroundColor, s.fill, s.stroke, s.borderColor];
      if (colors.some((c) => /163,\s*66,\s*33|255,\s*155,\s*113|#a34221|#ff9b71/i.test(c))) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top < vh && r.bottom > 0) {
          vermilionHits.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className || '').slice(0, 60),
            text: (el.textContent || '').trim().slice(0, 40),
          });
        }
      }
      if (vermilionHits.length > 20) break;
    }
    const serifNodes = [...document.querySelectorAll('h1, h2, h3, time, .trip-title, [class*="title"]')]
      .slice(0, 12)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || '').trim().slice(0, 50),
        font: getComputedStyle(el).fontFamily,
        size: getComputedStyle(el).fontSize,
        weight: getComputedStyle(el).fontWeight,
        line: getComputedStyle(el).lineHeight,
      }));
    return {
      url: location.href,
      title: document.title,
      h1: h1?.textContent?.trim() || null,
      fonts: h1Style
        ? {
            family: h1Style.fontFamily,
            size: h1Style.fontSize,
            weight: h1Style.fontWeight,
            line: h1Style.lineHeight,
            text: h1.textContent.trim(),
          }
        : null,
      cutCount: cuts.length,
      cuts,
      shoreline: shorelineInfo,
      dock: dockEl
        ? { label: dockEl.el.getAttribute('aria-label') || dockEl.el.className, box: { top: dockEl.r.top, bottom: dockEl.r.bottom, h: dockEl.r.height } }
        : null,
      toasts,
      dockCovered: dockCovered.slice(0, 20),
      toastCovered: toastCovered.slice(0, 20),
      clipped: clipped.slice(0, 20),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      vermilion: vermilionHits.length,
      vermilionHits,
      qty,
      serifNodes,
      textHead: document.body.innerText.slice(0, 1800),
      inner: { w: vw, h: vh },
    };
  });
}

async function shot(page, name) {
  await page.waitForTimeout(500);
  const info = await inspect(page);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  await writeFile(`${out}${name}.json`, JSON.stringify(info, null, 2));
  notes.screens.push({
    name,
    url: info.url,
    h1: info.h1,
    cutCount: info.cutCount,
    shoreline: info.shoreline,
    dock: info.dock,
    overflowX: info.overflowX,
    dockCovered: info.dockCovered.map((b) => b.text),
    clipped: info.clipped.map((b) => b.text),
    toastCovered: info.toastCovered.map((t) => `${t.toast} -> ${t.action}`),
    vermilion: info.vermilion,
    textHead: info.textHead.slice(0, 400),
  });
  console.log(
    'SHOT',
    name,
    JSON.stringify({
      url: info.url,
      h1: info.h1,
      cut: info.cutCount,
      dockCovered: info.dockCovered.map((b) => b.text).slice(0, 8),
      clipped: info.clipped.map((b) => b.text).slice(0, 8),
      overflowX: info.overflowX,
    }),
  );
  return info;
}

async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(900);
}

async function unlockIfNeeded(page) {
  await goto(page, '/finance');
  await page.waitForTimeout(800);
  const heading = await page.locator('h1, h2').allTextContents();
  const url = page.url();
  const body = await page.locator('body').innerText();
  if (url.includes('/vault/setup') || /Create your vault|Vault setup/i.test(body)) {
    notes.unlock = { state: 'setup', url };
    await shot(page, 'rereview-vault-setup-1280');
    await page.getByLabel('Vault passphrase').waitFor({ timeout: 20000 });
    await page.getByLabel('Vault passphrase').fill(passphrase);
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    await page.getByRole('button', { name: /Create vault/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
    notes.unlock.after = page.url();
    return 'setup';
  }
  if (url.includes('/vault/unlock') || /Unlock your vault/i.test(body)) {
    notes.unlock = { state: 'unlock', url, heading };
    await shot(page, 'rereview-vault-unlock-1280');
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
    notes.unlock.after = page.url();
    return 'unlock';
  }
  notes.unlock = { state: 'already-open', url, heading };
  return 'already-open';
}

async function waitNetWorth(page) {
  await goto(page, '/finance');
  const start = Date.now();
  let reloaded = false;
  while (Date.now() - start < 45000) {
    if (page.url().includes('/vault/')) {
      await unlockIfNeeded(page);
      await goto(page, '/finance');
    }
    const text = await page.locator('body').innerText();
    const readyMoney = /Net worth/i.test(text) && /\$[\s\u2060\u00a0]*[0-9,]+\.\d{2}/.test(text);
    if (readyMoney && !/Unlock your vault|Create your vault/.test(text)) {
      notes.financeWait = {
        ok: true,
        ms: Date.now() - start,
        snippet: text.match(/Net worth[\s\S]{0,120}/)?.[0] || text.slice(0, 200),
      };
      console.log('FINANCE_HOME_READY', notes.financeWait.snippet.replace(/\s+/g, ' '));
      return text;
    }
    if (!reloaded && Date.now() - start > 20000) {
      console.log('NET_WORTH_RELOAD', text.replace(/\s+/g, ' ').slice(0, 220));
      await page.reload({ waitUntil: 'domcontentloaded' });
      reloaded = true;
    }
    await page.waitForTimeout(500);
  }
  const text = await page.locator('body').innerText();
  notes.financeWait = { ok: false, ms: Date.now() - start, snippet: text.slice(0, 500) };
  console.log('FINANCE_HOME_TIMEOUT', text.replace(/\s+/g, ' ').slice(0, 300));
  return text;
}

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

const unlockState = await unlockIfNeeded(page);
console.log('UNLOCK', unlockState, page.url());
await waitNetWorth(page);
await shot(page, 'rereview-finance-unlock-ready-1280');

async function waitSettled(page, kind) {
  const start = Date.now();
  while (Date.now() - start < 20000) {
    const text = await page.locator('body').innerText();
    if (kind === 'hub') {
      if (/Today.?s habits/i.test(text) && /Synthetic habit/.test(text) && /Check in|Undo/.test(text) && !/Checking dates/.test(text)) {
        return text;
      }
    } else if (kind === 'town') {
      if (/Terraria-on-Sea/.test(text) && /Today/.test(text) && /habit/i.test(text)) return text;
    } else if (kind === 'clinic') {
      if (/Add weight/.test(text) && /Last observation/.test(text)) return text;
    } else if (kind === 'garage') {
      if (/Synthetic wagon|No vehicles|Add vehicle/.test(text) && !/Unlock your vault/.test(text)) return text;
    } else if (kind === 'pixels') {
      if (/Active days|Year/.test(text) && /2026/.test(text)) return text;
    } else if (kind === 'travel') {
      if (/Trips/.test(text) && /Plan a trip|Past|No upcoming/.test(text)) return text;
    } else if (kind === 'media') {
      if (/In progress|Nothing in progress|Now/.test(text)) return text;
    } else if (kind === 'settings') {
      if (/Appearance/.test(text) && /Account/.test(text)) return text;
    } else {
      return text;
    }
    await page.waitForTimeout(400);
  }
  return page.locator('body').innerText();
}

const desktop = [
  ['rereview-hub-1280', '/hub/'],
  ['rereview-finance-1280', '/finance'],
  ['rereview-garage-1280', '/garage'],
  ['rereview-town-1280', '/town'],
  ['rereview-clinic-1280', '/town/clinic'],
  ['rereview-pixels-1280', '/pixels'],
  ['rereview-travel-1280', '/travel'],
  ['rereview-media-1280', '/media'],
  ['rereview-settings-1280', '/settings'],
];
for (const [name, path] of desktop) {
  await goto(page, path);
  if (name.includes('finance')) {
    await waitNetWorth(page);
  } else if (name.includes('hub')) {
    await waitSettled(page, 'hub');
  } else if (name.includes('garage')) {
    await waitSettled(page, 'garage');
  } else if (name.includes('clinic')) {
    await waitSettled(page, 'clinic');
  } else if (name.includes('town')) {
    await waitSettled(page, 'town');
  } else if (name.includes('pixels')) {
    await waitSettled(page, 'pixels');
  } else if (name.includes('travel')) {
    await waitSettled(page, 'travel');
  } else if (name.includes('media')) {
    await waitSettled(page, 'media');
  } else if (name.includes('settings')) {
    await waitSettled(page, 'settings');
  }
  await shot(page, name);
}

await page.setViewportSize({ width: 390, height: 844 });
const phone = [
  ['rereview-hub-390', '/hub/'],
  ['rereview-finance-390', '/finance'],
  ['rereview-garage-390', '/garage'],
  ['rereview-town-390', '/town'],
  ['rereview-clinic-390', '/town/clinic'],
  ['rereview-pixels-390', '/pixels'],
  ['rereview-travel-390', '/travel'],
  ['rereview-media-390', '/media'],
  ['rereview-settings-390', '/settings'],
];
for (const [name, path] of phone) {
  await goto(page, path);
  if (name.includes('finance')) {
    await waitNetWorth(page);
  } else if (name.includes('hub')) {
    await waitSettled(page, 'hub');
  } else if (name.includes('garage')) {
    await waitSettled(page, 'garage');
  } else if (name.includes('clinic')) {
    await waitSettled(page, 'clinic');
  } else if (name.includes('town')) {
    await waitSettled(page, 'town');
  } else if (name.includes('pixels')) {
    await waitSettled(page, 'pixels');
  } else if (name.includes('travel')) {
    await waitSettled(page, 'travel');
  } else if (name.includes('media')) {
    await waitSettled(page, 'media');
  } else if (name.includes('settings')) {
    await waitSettled(page, 'settings');
  }
  await shot(page, name);
}

await writeFile(`${out}rereview-capture-notes.json`, JSON.stringify(notes, null, 2));
await browser.close();
console.log('DONE', notes.screens.length, 'screens', 'financeWait', notes.financeWait);
