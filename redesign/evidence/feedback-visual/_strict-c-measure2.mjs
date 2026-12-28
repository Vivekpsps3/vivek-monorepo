import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/New_York' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();

await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
if (page.url().includes('/vault/') || (await page.locator('#vault-passphrase').count())) {
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
}

async function extras(name) {
  return page.evaluate((name) => {
    const vh = innerHeight;
    const vw = innerWidth;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
        overflow: getComputedStyle(el).overflow,
        font: getComputedStyle(el).fontFamily,
        size: getComputedStyle(el).fontSize,
      };
    };
    const dock = [...document.querySelectorAll('[aria-label="Phone"], nav.phone-dock, .phone-dock')]
      .map((el) => el.getBoundingClientRect())
      .find((r) => r.height >= 44 && r.bottom >= vh - 8);
    const dockTop = dock ? Math.round(dock.top) : vh;
    const qty = [...document.querySelectorAll('*')]
      .filter((el) => (el.childNodes.length === 1 || el.children.length === 0) && /\$\s*0\.00/.test(el.textContent || '') && el.getBoundingClientRect().height > 20)
      .slice(0, 4)
      .map((el) => ({ text: el.textContent.trim(), size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight, font: getComputedStyle(el).fontFamily }));
    const shoreline = document.querySelector('.shoreline, img[class*="shoreline"], [class*="shoreline"]');
    const pixelCells = [...document.querySelectorAll('.l0, .l1, .l2, .l3, .l4, [class*="pixel"]')]
      .filter((el) => el.getBoundingClientRect().width > 4 && el.getBoundingClientRect().width < 40)
      .slice(0, 12)
      .map((el) => ({ cls: String(el.className), bg: getComputedStyle(el).backgroundColor, w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }));
    const tokens = {
      pixel2: getComputedStyle(document.documentElement).getPropertyValue('--pixel-2').trim(),
      pixel3: getComputedStyle(document.documentElement).getPropertyValue('--pixel-3').trim(),
      pixel1: getComputedStyle(document.documentElement).getPropertyValue('--pixel-1').trim(),
      pixel4: getComputedStyle(document.documentElement).getPropertyValue('--pixel-4').trim(),
    };
    const libraryRows = [...document.querySelectorAll('a, li, article')]
      .filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().height > 30 && el.getBoundingClientRect().height < 160)
      .map(box);
    const covers = [...document.querySelectorAll('[class*="cover"], [class*="spine"], [class*="artwork"], img')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 24 && r.height > 24 && r.top < vh && r.bottom > 0;
      })
      .slice(0, 8)
      .map((el) => ({
        ...box(el),
        scrollH: el.scrollHeight,
        clientH: el.clientHeight,
        overflowY: getComputedStyle(el).overflow,
        whiteSpace: getComputedStyle(el).whiteSpace,
      }));
    const garageReadings = [...document.querySelectorAll('.garage-readings li, .garage-readings article, [class*="reading"]')]
      .map(box)
      .filter((b) => b && b.h > 20 && b.h < 120);
    const garageVehicles = [...document.querySelectorAll('a, button, li')]
      .filter((el) => /Synthetic wagon|Strict G03|hatch|vehicle/i.test(el.textContent || '') && el.getBoundingClientRect().height > 20 && el.getBoundingClientRect().height < 140)
      .slice(0, 8)
      .map(box);
    const comingUp = [...document.querySelectorAll('*')]
      .filter((el) => /Coming up|Tire rotation/.test(el.textContent || '') && el.children.length < 8 && el.getBoundingClientRect().height > 10 && el.getBoundingClientRect().height < 200)
      .slice(0, 10)
      .map(box);
    const buildings = [...document.querySelectorAll('.building-picker a, .building-picker button, .building-picker li')]
      .map(box)
      .filter((b) => b && b.h > 20);
    const trips = [...document.querySelectorAll('a.trip-card, .trip-card, article')]
      .map(box)
      .filter((b) => b && /Open this trip|No destination/.test(b.text) && b.h > 40);
    const financeDays = [...document.querySelectorAll('.month-plot__day, [class*="month-plot"]')]
      .slice(0, 8)
      .map(box);
    const lastUseful = [...document.querySelectorAll('a, button, li, article')]
      .map(box)
      .filter((b) => b && b.h > 16 && b.w > 16 && b.top < vh && b.bottom > 0)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 6);
    const shearedUseful = lastUseful.filter((b) => b.top < dockTop - 2 && b.bottom > dockTop + 1);
    return {
      name,
      url: location.href,
      vw,
      vh,
      dockTop: dock ? Math.round(dock.top) : null,
      qty,
      shoreline: shoreline ? box(shoreline) : null,
      pixelCells,
      tokens,
      libraryRows: libraryRows.slice(0, 8),
      covers,
      garageReadings: garageReadings.slice(0, 8),
      garageVehicles,
      comingUp,
      buildings: buildings.slice(0, 16),
      trips: trips.slice(0, 8),
      financeDays,
      lastUseful,
      shearedUseful,
      text: document.body.innerText.slice(0, 900),
    };
  }, name);
}

const outRows = [];
for (const vp of [
  { w: 1280, h: 800, tag: '1280' },
  { w: 390, h: 844, tag: '390' },
]) {
  await page.setViewportSize({ width: vp.w, height: vp.h });
  for (const [name, path] of [
    ['hub', '/hub/'],
    ['finance', '/finance'],
    ['travel', '/travel'],
    ['media-library', '/media/library'],
    ['media-detail', '/media/item/180'],
    ['town', '/town'],
    ['clinic', '/town/clinic'],
    ['pixels', '/pixels'],
    ['garage', '/garage'],
    ['settings', '/settings'],
  ]) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1100);
    if (name === 'hub') {
      const start = Date.now();
      while (Date.now() - start < 10000) {
        const t = await page.locator('body').innerText();
        if (/Synthetic habit/.test(t) && !/Checking dates/.test(t)) break;
        await page.waitForTimeout(250);
      }
    }
    const row = await extras(`${name}-${vp.tag}`);
    outRows.push(row);
    console.log(
      row.name,
      JSON.stringify({
        dockTop: row.dockTop,
        qty: row.qty,
        shoreline: row.shoreline,
        tokens: row.tokens,
        pixelCells: row.pixelCells.slice(0, 4),
        libraryLast: row.libraryRows.slice(-2),
        covers: row.covers.slice(0, 3),
        garageReadings: row.garageReadings,
        garageVehicles: row.garageVehicles.map((v) => v.text),
        comingUp: row.comingUp.slice(0, 4),
        buildingsLast: row.buildings.slice(-4),
        tripsLast: row.trips.slice(-2),
        lastUseful: row.lastUseful.slice(0, 3),
        shearedUseful: row.shearedUseful,
      }),
    );
  }
}

await writeFile(`${out}strict-c-measure2.json`, JSON.stringify(outRows, null, 2));
await browser.close();
console.log('DONE2', outRows.length);
