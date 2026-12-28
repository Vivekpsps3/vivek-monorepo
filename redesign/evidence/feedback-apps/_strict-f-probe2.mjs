import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-apps';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const probe = { capturedAt: new Date().toISOString() };

async function clickInner(locator) {
  const inner = locator.locator('button, a, [role="button"]').first();
  if (await inner.count()) await inner.click();
  else await locator.click();
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC', deviceScaleFactor: 2 });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
if (page.url().includes('/vault/')) {
  await page.locator('#vault-passphrase').fill(passphrase);
  await clickInner(page.locator('form ui-button').first());
  await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
}

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
await page.getByText(/checked|habit/i).first().waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(700);
probe.town390Visibility = await page.evaluate(() => {
  const names = ['Library', 'Theater', 'Music bar', 'Arcade', 'Clinic', 'Gym', 'Discoveries'];
  const dock = [...document.querySelectorAll('nav')].map((el) => el.getBoundingClientRect()).find((r) => r.top > 700 && r.height > 36);
  const dockTop = dock ? Math.round(dock.top) : null;
  const rows = [];
  for (const name of names) {
    const hits = [...document.querySelectorAll('a, button, summary, li, span, div')].filter((el) => {
      const t = (el.textContent || '').trim().replace(/\s+/g, ' ');
      return t === name || t.startsWith(name);
    });
    for (const el of hits.slice(0, 4)) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const parent = el.parentElement;
      const ps = parent ? getComputedStyle(parent) : null;
      const cx = Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2));
      const cy = Math.min(innerHeight - 1, Math.max(0, r.y + Math.min(10, r.height / 2)));
      const topEl = document.elementFromPoint(cx, cy);
      rows.push({
        name,
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width),
        display: s.display, visibility: s.visibility, opacity: s.opacity, overflow: s.overflow,
        parentOverflow: ps?.overflow, parentH: parent ? Math.round(parent.getBoundingClientRect().height) : null,
        hit: topEl ? `${topEl.tagName.toLowerCase()}.${String(topEl.className || '').slice(0, 40)}` : null,
        hitText: topEl ? (topEl.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) : null,
        dockTop,
      });
    }
  }
  return rows;
});

await page.evaluate(() => window.scrollTo(0, 400));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/strict-f-town-390-midscroll.png` });
probe.town390Mid = await page.evaluate(() => {
  const dock = [...document.querySelectorAll('nav')].map((el) => el.getBoundingClientRect()).find((r) => r.top > 700 && r.height > 36);
  const dockTop = dock ? Math.round(dock.top) : null;
  const header = document.querySelector('header, .masthead, [class*="mast"]');
  const discoveries = [...document.querySelectorAll('summary')].find((el) => /^Discoveries/.test((el.textContent || '').trim()));
  const music = [...document.querySelectorAll('a, button, li')].find((el) => /Music bar/.test((el.textContent || '').trim()) && el.getBoundingClientRect().height > 30);
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height) };
  };
  return { scrollY: Math.round(scrollY), dockTop, header: box(header), discoveries: box(discoveries), music: box(music) };
});

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/pixels', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
probe.pixelsLegend = await page.evaluate(() => {
  const vh = innerHeight;
  const items = [...document.querySelectorAll('span, li, p, div, button')].filter((el) => {
    const t = (el.textContent || '').trim();
    return t === 'Less' || t === 'More' || t === 'Trip day' || t === 'Planned trip' || t === 'Future';
  }).map((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const cx = r.x + r.width / 2;
    const cy = Math.min(vh - 1, Math.max(0, r.y + 2));
    const hit = r.y < vh ? document.elementFromPoint(cx, cy) : null;
    return {
      text: (el.textContent || '').trim(),
      y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
      display: s.display, visibility: s.visibility, opacity: s.opacity,
      inFrame: r.top < vh && r.bottom > 0,
      sheared: r.top < vh && r.bottom > vh + 1,
      hit: hit ? (hit.textContent || '').trim().slice(0, 30) : null,
    };
  });
  const octCells = [...document.querySelectorAll('[aria-label*="Oct"], [aria-label*="2026-10"]')].map((el) => {
    const r = el.getBoundingClientRect();
    return { label: el.getAttribute('aria-label'), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height) };
  }).filter((x) => x.h > 8);
  const octBottom = octCells.length ? Math.max(...octCells.map((c) => c.bottom)) : null;
  return { vh, items, octCount: octCells.length, octBottom, octSheared: octBottom != null && octBottom > vh + 1, octSample: octCells.slice(0, 4) };
});
await page.screenshot({ path: `${out}/strict-f-pixels-1280-bottom.png`, clip: { x: 0, y: 740, width: 1280, height: 60 } });

await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
const href = await page.locator('a[href*="/media/item/"]').filter({ hasText: /Synthetic book 179/ }).first().getAttribute('href');
await page.goto(base + href, { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
probe.detailCover = await page.evaluate(() => {
  const frame = document.querySelector('.media-art-frame, .media-art, [data-art-fallback]');
  const fallback = document.querySelector('[data-art-fallback], .art-fallback');
  const title = document.querySelector('.art-title');
  const letter = document.querySelector('.art-letter');
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      cls: String(el.className || '').slice(0, 60),
      text: (el.innerText || el.textContent || '').trim().slice(0, 60),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      fontSize: s.fontSize, color: s.color, clipPath: s.clipPath,
    };
  };
  return { frame: box(frame), fallback: box(fallback), title: box(title), letter: box(letter), h1: document.querySelector('h1')?.textContent?.trim() };
});
if (probe.detailCover.frame && probe.detailCover.frame.w > 8) {
  const c = probe.detailCover.frame;
  await page.screenshot({
    path: `${out}/strict-f-media-detail-cover-only-1280.png`,
    clip: { x: Math.max(0, c.x - 4), y: Math.max(0, c.y - 4), width: c.w + 8, height: c.h + 8 },
  });
}

await writeFile(`${out}/strict-f-probe2.json`, JSON.stringify(probe, null, 2));
console.log(JSON.stringify(probe, null, 2));
await browser.close();
