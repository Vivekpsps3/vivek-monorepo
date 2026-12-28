import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const prefix = 'strict-c-';
await mkdir(out, { recursive: true });

const notes = {
  capturedAt: new Date().toISOString(),
  unlock: null,
  financeWait: null,
  fixture: {},
  screens: [],
};

const browser = await chromium.launch({ executablePath: chrome, headless: true });

function roundBox(r) {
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
    const rgb = (c) => (c || '').replace(/\s+/g, '');
    const isFilled = (el) => {
      const s = getComputedStyle(el);
      const bg = rgb(s.backgroundColor);
      if (!bg || bg === 'transparent' || bg === 'rgba(0,0,0,0)') return false;
      const m = bg.match(/rgba?\((\d+),(\d+),(\d+)(?:,([0-9.]+))?/);
      if (!m) return false;
      const a = m[4] == null ? 1 : Number(m[4]);
      if (a < 0.4) return false;
      const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      // filled action: saturated blue/vermilion/ink fill, not pale ground
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      return sat > 40 && lum < 210;
    };
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? dockEl.r.top : null;
    const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
      const r = el.getBoundingClientRect();
      const parent = el.parentElement;
      const prev = el.previousElementSibling;
      const next = el.nextElementSibling;
      return {
        cls: String(el.className || ''),
        text: (el.textContent || '').trim().slice(0, 40),
        box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) },
        parent: parent ? { tag: parent.tagName.toLowerCase(), cls: String(parent.className || '').slice(0, 80), text: (parent.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
        prev: prev ? { tag: prev.tagName.toLowerCase(), cls: String(prev.className || '').slice(0, 60), text: (prev.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
        next: next ? { tag: next.tagName.toLowerCase(), cls: String(next.className || '').slice(0, 60), text: (next.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
      };
    });
    const shoreline = document.querySelector('.shoreline, img.shoreline, [class*="shoreline"]');
    const shorelineInfo = shoreline
      ? {
          tag: shoreline.tagName.toLowerCase(),
          cls: String(shoreline.className || ''),
          src: shoreline.getAttribute('src') || shoreline.currentSrc || null,
          box: (() => {
            const r = shoreline.getBoundingClientRect();
            return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
          })(),
          objectFit: getComputedStyle(shoreline).objectFit,
        }
      : null;
    const headings = [...document.querySelectorAll('h1, h2, h3')].slice(0, 16).map((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        cls: String(el.className || '').slice(0, 80),
        font: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        line: s.lineHeight,
        display: s.display,
        visibility: s.visibility,
        clip: s.clip,
        clipPath: s.clipPath,
        box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) },
        visuallyHidden: r.width <= 2 || r.height <= 2 || s.clip === 'rect(0px, 0px, 0px, 0px)' || (s.clipPath && s.clipPath !== 'none' && r.width <= 2),
      };
    });
    const h1 = document.querySelector('h1');
    const h1Style = h1 ? getComputedStyle(h1) : null;
    const h1Box = h1 ? h1.getBoundingClientRect() : null;
    const qty = [...document.querySelectorAll('[class*="quantity"], .net-worth, [data-net-worth], .home-tile__value, [class*="net-worth"]')]
      .slice(0, 8)
      .map((el) => ({
        text: (el.textContent || '').trim().slice(0, 40),
        font: getComputedStyle(el).fontFamily,
        size: getComputedStyle(el).fontSize,
        weight: getComputedStyle(el).fontWeight,
      }));
    const buttons = [...document.querySelectorAll('button, a[role="button"], input[type="submit"]')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 80);
        return {
          text,
          tag: el.tagName.toLowerCase(),
          type: el.getAttribute('type'),
          cls: String(el.className || '').slice(0, 80),
          filled: isFilled(el),
          bg: s.backgroundColor,
          color: s.color,
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          left: Math.round(r.left),
          right: Math.round(r.right),
          inView: r.width > 0 && r.height > 0 && r.top < vh && r.bottom > 0,
        };
      })
      .filter((b) => b.w > 0 && b.h > 0);
    const filledInView = buttons.filter((b) => b.filled && b.inView && b.top < (dockTop ?? vh) && !['Hub', 'Apps', 'Add', 'Find', 'Sections'].includes(b.text));
    const actions = [...document.querySelectorAll('button, a, input, select, textarea, [role="button"], [role="link"]')]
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
          left: Math.round(r.left),
          right: Math.round(r.right),
        };
      })
      .filter((b) => b.w > 0 && b.h > 0 && b.top < vh && b.bottom > 0);
    const dockCovered = dockTop == null
      ? []
      : actions.filter((b) => b.bottom > dockTop + 2 && b.top < vh && !['Hub', 'Apps', 'Add', 'Find', 'Sections'].includes(b.text));
    const clippedFrame = actions.filter((b) => b.bottom > vh + 1 && b.top < vh - 4 && b.top >= 0);
    const clippedX = actions.filter((b) => (b.right > vw + 1 && b.left < vw - 4) || (b.left < -1 && b.right > 4));
    const rows = [...document.querySelectorAll('a, li, tr, article, .trip-card, .trip-postcard, [class*="row"], [class*="card"]')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90);
        return { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 60), text, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) };
      })
      .filter((b) => b.w > 20 && b.h > 12 && b.top < vh && b.bottom > 0);
    const clippedRows = rows.filter((b) => {
      const limit = dockTop != null ? dockTop : vh;
      return b.top < limit - 4 && b.bottom > limit + 2;
    });
    const selected = [...document.querySelectorAll('[aria-selected="true"], [aria-current="true"], [aria-current="page"], [aria-current="date"], .is-selected, .selected, [class*="selected"]')]
      .slice(0, 12)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 70), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), box: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) } };
      });
    const navLabels = [...document.querySelectorAll('nav a, [role="tab"], .section-nav a, .finance-nav a, .app-sections a')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), clippedRight: r.right > vw + 1, offscreen: r.left >= vw || r.right <= 0 };
      })
      .filter((b) => b.w > 0);
    const masthead = document.querySelector('header, .masthead, [class*="masthead"]');
    const mastheadText = masthead ? (masthead.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 240) : null;
    const lockToggle = document.querySelector('.lock-toggle, [aria-label*="Lock" i], button[aria-label*="lock" i]');
    const lockInfo = lockToggle
      ? { display: getComputedStyle(lockToggle).display, visibility: getComputedStyle(lockToggle).visibility, text: (lockToggle.getAttribute('aria-label') || lockToggle.textContent || '').trim().slice(0, 40), box: (() => { const r = lockToggle.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }; })() }
      : null;
    const yearGrid = document.querySelector('.year-grid, [class*="year-grid"]');
    const yearGridBox = yearGrid ? (() => { const r = yearGrid.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; })() : null;
    const monthGrid = document.querySelector('.month-grid, [class*="month-grid"], [class*="month"]');
    const townMap = document.querySelector('svg.town-map, .town-map, [class*="town-map"], canvas, svg');
    const townMapBox = townMap ? (() => { const r = townMap.getBoundingClientRect(); return { tag: townMap.tagName.toLowerCase(), cls: String(townMap.className || '').slice(0, 60), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; })() : null;
    const routePrints = document.querySelectorAll('.route-print, [class*="route-print"], svg.route').length;
    const tripCards = [...document.querySelectorAll('a.trip-card, .trip-card, .trip-postcard')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
    });
    const pixelCells = [...document.querySelectorAll('.year-grid [class*="cell"], .year-grid button, .year-grid a, [class*="pixel"]')].slice(0, 4).map((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      cls: String(el.className || '').slice(0, 50),
    }));
    const covers = [...document.querySelectorAll('img, .cover, [class*="cover"]')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 40 && r.height > 40 && r.top < vh && r.bottom > 0;
    }).slice(0, 8).map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 50), w: Math.round(r.width), h: Math.round(r.height), src: el.getAttribute('src') };
    });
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
            clip: h1Style.clip,
            box: h1Box ? { w: Math.round(h1Box.width), h: Math.round(h1Box.height), top: Math.round(h1Box.top) } : null,
          }
        : null,
      headings,
      cutCount: cuts.length,
      cuts,
      shoreline: shorelineInfo,
      dock: dockEl
        ? { label: dockEl.el.getAttribute('aria-label') || String(dockEl.el.className).slice(0, 60), box: { top: Math.round(dockEl.r.top), bottom: Math.round(dockEl.r.bottom), h: Math.round(dockEl.r.height) } }
        : null,
      filledInView: filledInView.map((b) => ({ text: b.text, bg: b.bg, top: b.top, bottom: b.bottom, w: b.w, h: b.h })),
      filledCount: filledInView.length,
      buttonsInView: buttons.filter((b) => b.inView).map((b) => ({ text: b.text, filled: b.filled, bg: b.bg, top: b.top, bottom: b.bottom, h: b.h })),
      dockCovered: dockCovered.slice(0, 24),
      clippedFrame: clippedFrame.slice(0, 24),
      clippedX: clippedX.slice(0, 16),
      clippedRows: clippedRows.slice(0, 16),
      selected,
      navLabels: navLabels.slice(0, 24),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      scroll: { y: Math.round(scrollY), h: document.documentElement.scrollHeight },
      qty,
      mastheadText,
      lockInfo,
      yearGridBox,
      townMapBox,
      routePrints,
      tripCards,
      pixelCells,
      covers,
      textHead: document.body.innerText.slice(0, 2400),
      inner: { w: vw, h: vh },
    };
  });
}

async function shot(page, name) {
  await page.waitForTimeout(400);
  const info = await inspect(page);
  await page.screenshot({ path: `${out}${prefix}${name}.png`, fullPage: false });
  await writeFile(`${out}${prefix}${name}.json`, JSON.stringify(info, null, 2));
  notes.screens.push({
    name: prefix + name,
    url: info.url,
    h1: info.h1,
    h1Size: info.fonts?.size,
    h1Hidden: info.fonts?.box && (info.fonts.box.w <= 2 || info.fonts.box.h <= 2),
    cutCount: info.cutCount,
    filledCount: info.filledCount,
    filled: info.filledInView.map((b) => b.text),
    dock: info.dock,
    overflowX: info.overflowX,
    dockCovered: info.dockCovered.map((b) => b.text),
    clippedFrame: info.clippedFrame.map((b) => b.text),
    clippedRows: info.clippedRows.map((b) => b.text.slice(0, 60)),
    clippedX: info.clippedX.map((b) => b.text),
    textHead: info.textHead.slice(0, 360),
  });
  console.log(
    'SHOT',
    name,
    JSON.stringify({
      url: info.url,
      h1: info.h1,
      h1Size: info.fonts?.size,
      cut: info.cutCount,
      filled: info.filledInView.map((b) => b.text),
      dockCovered: info.dockCovered.map((b) => b.text).slice(0, 8),
      clippedRows: info.clippedRows.map((b) => b.text.slice(0, 40)).slice(0, 6),
      overflowX: info.overflowX,
    }),
  );
  return info;
}

async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
}

async function unlockIfNeeded(page) {
  await goto(page, '/finance');
  await page.waitForTimeout(800);
  const heading = await page.locator('h1, h2').allTextContents();
  const url = page.url();
  const body = await page.locator('body').innerText();
  if (url.includes('/vault/setup') || /Create your vault|Vault setup/i.test(body)) {
    notes.unlock = { state: 'setup', url };
    await page.locator('#vault-passphrase').waitFor({ timeout: 20000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    await page.getByRole('button', { name: /Create vault/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
    notes.unlock.after = page.url();
    return 'setup';
  }
  if (url.includes('/vault/unlock') || /Unlock your vault/i.test(body) || (await page.locator('#vault-passphrase').count())) {
    notes.unlock = { state: 'unlock', url, heading };
    await shot(page, 'vault-unlock-1280');
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').click();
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
      if (/Synthetic wagon|No vehicles|Add vehicle|vehicle/i.test(text) && !/Unlock your vault/.test(text)) return text;
    } else if (kind === 'pixels') {
      if (/Active days|Year|2026/.test(text) && /2026/.test(text)) return text;
    } else if (kind === 'travel') {
      if (/Trips/.test(text) && /Plan a trip|Past|No upcoming/.test(text)) return text;
    } else if (kind === 'media-now') {
      if (/In progress|Nothing in progress|Now/.test(text)) return text;
    } else if (kind === 'media-library') {
      if (/Library|Synthetic book|All items/.test(text)) return text;
    } else if (kind === 'media-detail') {
      if (/Synthetic book|Save|Progress/.test(text)) return text;
    } else if (kind === 'settings') {
      if (/Appearance/.test(text) && /Account/.test(text)) return text;
    } else if (kind === 'login') {
      if (/Sign in|Username|Passphrase/.test(text)) return text;
    } else {
      return text;
    }
    await page.waitForTimeout(400);
  }
  return page.locator('body').innerText();
}

async function captureSet(page, viewportLabel) {
  const screens = [
    ['hub-' + viewportLabel, '/hub/', 'hub'],
    ['finance-' + viewportLabel, '/finance', 'finance'],
    ['travel-' + viewportLabel, '/travel', 'travel'],
    ['media-now-' + viewportLabel, '/media', 'media-now'],
    ['media-library-' + viewportLabel, '/media/library', 'media-library'],
    ['media-detail-' + viewportLabel, '/media/item/180', 'media-detail'],
    ['town-' + viewportLabel, '/town', 'town'],
    ['clinic-' + viewportLabel, '/town/clinic', 'clinic'],
    ['pixels-' + viewportLabel, '/pixels', 'pixels'],
    ['garage-' + viewportLabel, '/garage', 'garage'],
    ['settings-' + viewportLabel, '/settings', 'settings'],
  ];
  for (const [name, path, kind] of screens) {
    await goto(page, path);
    if (kind === 'finance') {
      await waitNetWorth(page);
    } else {
      await waitSettled(page, kind);
    }
    await shot(page, name);
  }
}

// Login without session cookies
{
  const loginCtx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    timezoneId: 'America/New_York',
  });
  const loginPage = await loginCtx.newPage();
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await shot(loginPage, 'login-1280');
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await shot(loginPage, 'login-390');
  await loginCtx.close();
}

const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/New_York',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));

try {
  const town = await page.request.get('http://127.0.0.1:8000/api/town/summary', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.town = await town.json();
} catch (e) {
  notes.fixture.townError = String(e);
}
try {
  const travel = await page.request.get('http://127.0.0.1:8000/travel/api/summary', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.travel = await travel.json();
} catch (e) {
  notes.fixture.travelError = String(e);
}
try {
  const media = await page.request.get('http://127.0.0.1:8000/media/api/summary', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.media = await media.json();
} catch (e) {
  notes.fixture.mediaError = String(e);
}

const unlockState = await unlockIfNeeded(page);
console.log('UNLOCK', unlockState, page.url());
await waitNetWorth(page);

await captureSet(page, '1280');

await page.setViewportSize({ width: 390, height: 844 });
await captureSet(page, '390');

// Garage vehicle open if index is shown
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/garage');
await waitSettled(page, 'garage');
const garageText = await page.locator('body').innerText();
notes.garageIndexText = garageText.slice(0, 500);
const vehicleLink = page.getByRole('link', { name: /Synthetic wagon|Strict G03|vehicle/i }).first();
const vehicleBtn = page.getByRole('button', { name: /Synthetic wagon|Open|Overview/i }).first();
if (await vehicleLink.count()) {
  await vehicleLink.click();
  await page.waitForTimeout(800);
  await shot(page, 'garage-vehicle-1280');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, 'garage-vehicle-390');
} else if (await page.getByText('Synthetic wagon').count()) {
  await page.getByText('Synthetic wagon').first().click();
  await page.waitForTimeout(800);
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot(page, 'garage-vehicle-1280');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, 'garage-vehicle-390');
}

await writeFile(`${out}${prefix}capture-notes.json`, JSON.stringify(notes, null, 2));
await browser.close();
console.log('DONE', notes.screens.length, 'screens', 'financeWait', notes.financeWait);
