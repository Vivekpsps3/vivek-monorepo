import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/New_York',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();

async function unlock() {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(600);
  if (page.url().includes('/vault/') || (await page.locator('#vault-passphrase').count())) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function measure(label) {
  return page.evaluate((label) => {
    const vw = innerWidth;
    const vh = innerHeight;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100),
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 80),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
        display: s.display,
        visibility: s.visibility,
        clip: s.clip,
        font: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        bg: s.backgroundColor,
        color: s.color,
      };
    };
    const dock = [...document.querySelectorAll('nav, .phone-dock, [class*="phone-nav"], [aria-label="Phone"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r, el }) => r.height >= 44 && r.height <= 90 && r.bottom >= vh - 8 && r.width > vw * 0.6);
    const dockTop = dock ? Math.round(dock.r.top) : null;
    const limit = dockTop ?? vh;
    const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
      const b = box(el);
      const parent = el.parentElement;
      return {
        ...b,
        parentText: parent ? (parent.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120) : null,
        parentCls: parent ? String(parent.className || '').slice(0, 80) : null,
        prevText: el.previousElementSibling ? (el.previousElementSibling.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) : null,
        nextText: el.nextElementSibling ? (el.nextElementSibling.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) : null,
      };
    });
    const h1s = [...document.querySelectorAll('h1')].map(box);
    const filled = [...document.querySelectorAll('button, a')]
      .map((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const bg = s.backgroundColor;
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
        let isFill = false;
        if (m) {
          const a = m[4] == null ? 1 : Number(m[4]);
          const rr = +m[1], gg = +m[2], bb = +m[3];
          const sat = Math.max(rr, gg, bb) - Math.min(rr, gg, bb);
          const lum = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
          isFill = a > 0.5 && sat > 40 && lum < 200;
        }
        return {
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60),
          filled: isFill,
          bg,
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          h: Math.round(r.height),
          w: Math.round(r.width),
        };
      })
      .filter((b) => b.filled && b.w > 8 && b.h > 8 && b.top < vh && b.bottom > 0 && (dockTop == null || b.top < dockTop));
    const interesting = [
      ...document.querySelectorAll('a, button, li, article, tr, h2, h3, .trip-card, [class*="habit"], [class*="building"], [class*="reading"]'),
    ]
      .map(box)
      .filter((b) => b && b.w > 16 && b.h > 10 && b.top < vh && b.bottom > 0);
    const sheared = interesting.filter((b) => b.top < limit - 2 && b.bottom > limit + 1);
    const lastVisible = interesting
      .filter((b) => b.bottom <= limit + 1 && b.top >= 0)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 8);
    const selected = [...document.querySelectorAll('[aria-selected="true"], [aria-current], .is-selected, [class*="selected"], [aria-pressed="true"]')]
      .slice(0, 10)
      .map(box);
    const pixel = document.querySelector('.year-grid button, .year-grid [class*="cell"], [class*="year"] button');
    const pixelSample = pixel
      ? { bg: getComputedStyle(pixel).backgroundColor, cls: String(pixel.className || '').slice(0, 60) }
      : null;
    const yearCells = [...document.querySelectorAll('[class*="year"] button, .year-grid button, button[aria-label*="2026"]')]
      .slice(0, 6)
      .map((el) => ({ bg: getComputedStyle(el).backgroundColor, label: (el.getAttribute('aria-label') || '').slice(0, 50) }));
    const lock = document.querySelector('.lock-toggle, a[href*="lock"], button[aria-label*="Lock" i], a[aria-label*="Lock" i]');
    const search = document.querySelector('.search-toggle, button[aria-label*="Search" i], a[aria-label*="Search" i]');
    const tripTitles = [...document.querySelectorAll('.trip-card h2, .trip-card h3, .trip-postcard h2, .trip-postcard h3, a.trip-card, .trip-title')]
      .slice(0, 6)
      .map((el) => ({ text: (el.textContent || '').trim().slice(0, 50), font: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight }));
    const covers = [...document.querySelectorAll('img, .cover, [class*="spine"], [class*="cover"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 20 && r.height > 20 && r.top < vh && r.bottom > 0;
      })
      .slice(0, 6)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 50), w: Math.round(r.width), h: Math.round(r.height), text: (el.innerText || '').trim().slice(0, 40), overflow: getComputedStyle(el).overflow };
      });
    const townSvg = [...document.querySelectorAll('svg, canvas, img')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 60), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), src: el.getAttribute('src') };
      })
      .filter((b) => b.w > 80 && b.h > 40 && b.top < vh);
    return {
      label,
      url: location.href,
      vw,
      vh,
      dock: dock ? { label: dock.el.getAttribute('aria-label') || String(dock.el.className).slice(0, 40), top: dockTop, bottom: Math.round(dock.r.bottom), h: Math.round(dock.r.height) } : null,
      cuts,
      h1s,
      filled,
      sheared: sheared.slice(0, 20),
      lastVisible,
      selected,
      pixelSample,
      yearCells,
      lock: lock ? box(lock) : null,
      search: search ? box(search) : null,
      tripTitles,
      covers,
      townSvg,
      text: document.body.innerText.slice(0, 1600),
    };
  }, label);
}

await unlock();

const results = [];
const routes = [
  ['hub', '/hub/'],
  ['finance', '/finance'],
  ['travel', '/travel'],
  ['media-now', '/media'],
  ['media-library', '/media/library'],
  ['media-detail', '/media/item/180'],
  ['town', '/town'],
  ['clinic', '/town/clinic'],
  ['pixels', '/pixels'],
  ['garage', '/garage'],
  ['settings', '/settings'],
];

for (const vp of [
  { w: 1280, h: 800, tag: '1280' },
  { w: 390, h: 844, tag: '390' },
]) {
  await page.setViewportSize({ width: vp.w, height: vp.h });
  for (const [name, path] of routes) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1200);
    if (name === 'hub') {
      const start = Date.now();
      while (Date.now() - start < 12000) {
        const t = await page.locator('body').innerText();
        if (/Synthetic habit/.test(t) && !/Checking dates/.test(t)) break;
        await page.waitForTimeout(300);
      }
    }
    if (name === 'finance') {
      const start = Date.now();
      while (Date.now() - start < 15000) {
        const t = await page.locator('body').innerText();
        if (/Net worth/.test(t) && /\$/.test(t)) break;
        await page.waitForTimeout(300);
      }
    }
    const m = await measure(`${name}-${vp.tag}`);
    results.push(m);
    console.log(
      m.label,
      JSON.stringify({
        h1: m.h1s.map((h) => `${h.text}|${h.size}|${h.w}x${h.h}`),
        cuts: m.cuts.map((c) => `${c.w}x${c.h}@${c.top} prev=${c.prevText} next=${c.nextText} parent=${c.parentText}`),
        filled: m.filled.map((f) => f.text),
        dock: m.dock,
        sheared: m.sheared.map((s) => `${s.text.slice(0, 40)} ${s.top}-${s.bottom}`),
        lock: m.lock ? `${m.lock.display} ${m.lock.w}x${m.lock.h}` : null,
      }),
    );
  }
}

// login
const loginCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/New_York' });
const loginPage = await loginCtx.newPage();
await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await loginPage.waitForTimeout(800);
const login1280 = await loginPage.evaluate(() => {
  const cut = document.querySelector('.soundings-cut');
  const user = document.querySelector('input[name="username"], #username, input[autocomplete="username"]');
  const h1 = document.querySelector('h1');
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim().slice(0, 40), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), font: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize };
  };
  return { cut: box(cut), user: box(user), h1: box(h1), column: document.querySelector('form') ? Math.round(document.querySelector('form').getBoundingClientRect().width) : null };
});
await loginPage.setViewportSize({ width: 390, height: 844 });
await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await loginPage.waitForTimeout(800);
const login390 = await loginPage.evaluate(() => {
  const cut = document.querySelector('.soundings-cut');
  const user = document.querySelector('input[name="username"], #username, input[autocomplete="username"]');
  const h1 = document.querySelector('h1');
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim().slice(0, 40), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), font: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize };
  };
  return { cut: box(cut), user: box(user), h1: box(h1), facts: document.body.innerText.includes('Recovery') };
});
results.push({ label: 'login-1280', ...login1280 });
results.push({ label: 'login-390', ...login390 });
console.log('LOGIN', JSON.stringify({ login1280, login390 }));

await writeFile(`${out}strict-c-measure.json`, JSON.stringify(results, null, 2));
await browser.close();
console.log('MEASURE_DONE', results.length);
