import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
});

const shots = [
  ['travel-trips', '/travel'],
  ['travel-trip', '/travel/trips/21'],
  ['travel-calendar', '/travel/calendar'],
  ['travel-pto', '/travel/pto'],
  ['travel-memories', '/travel/memories'],
  ['media-now', '/media'],
  ['media-library', '/media/library'],
  ['media-discover', '/media/discover'],
  ['media-calendar', '/media/calendar'],
  ['media-detail', '/media/item/180'],
];

async function inspect(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  const page = await context.newPage();
  const report = [];
  for (const [name, path] of shots) {
    const response = await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.locator('main').waitFor({ timeout: 20000 });
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => {
      document.querySelectorAll('vite-error-overlay, .vite-error-overlay, #vite-error-overlay').forEach((el) => el.remove());
    }).catch(() => {});
    await page.waitForTimeout(2500);
    if (name === 'travel-trips') {
      await page.locator('.trip-postcard').first().waitFor({ timeout: 15000 }).catch(() => {});
    }
    if (name === 'travel-trip') {
      await page.getByRole('heading', { name: /Synthetic overlap/ }).waitFor({ timeout: 15000 }).catch(() => {});
      if (width < 760) {
        const mapBtn = page.getByRole('button', { name: 'Map', exact: true });
        if (await mapBtn.isVisible()) {
          await mapBtn.click();
          await page.waitForTimeout(1500);
        }
        await page.locator('travel-map').waitFor({ timeout: 10000 }).catch(() => {});
        await page.getByRole('button', { name: 'Move map' }).scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(1500);
      } else {
        const show = page.getByRole('button', { name: 'Show map', exact: true });
        if (await show.isVisible()) await show.click();
        await page.waitForTimeout(800);
      }
    }
    if (name === 'media-library') {
      await page.locator('[data-art-fallback]').first().waitFor({ timeout: 15000 }).catch(() => {});
    }
    const metrics = await page.evaluate(() => {
      const h1 = document.querySelector('main h1');
      const h1Box = h1?.getBoundingClientRect();
      const nativeBtn = [...document.querySelectorAll('main .btn, .travel-page .btn, .media-page .btn')].map((el) => ({
        tag: el.tagName,
        text: (el.textContent || '').trim().slice(0, 80),
        className: el.className,
      }));
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const move = [...document.querySelectorAll('button')].find((el) => (el.textContent || '').trim() === 'Move map');
      const moveBox = move?.getBoundingClientRect();
      const filters = [...document.querySelectorAll('button')].filter((el) => /^Filters/.test((el.textContent || '').trim()));
      const prints = document.querySelectorAll('.route-print').length;
      const fallbacks = document.querySelectorAll('[data-art-fallback]').length;
      const places = document.querySelectorAll('.place-list li').length;
      const tiles = document.querySelectorAll('.leaflet-tile').length;
      const smallTargets = [...document.querySelectorAll('travel-map button, travel-map a, travel-map .ui-btn')]
        .map((el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || r.width === 0) return null;
          if (r.width < 44 || r.height < 44) {
            return {
              text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 60),
              w: Math.round(r.width),
              h: Math.round(r.height),
            };
          }
          return null;
        })
        .filter(Boolean);
      return {
        h1: h1
          ? {
              text: h1.textContent.trim(),
              className: h1.className,
              w: Math.round(h1Box.width),
              h: Math.round(h1Box.height),
              visible: h1Box.width > 2 && h1Box.height > 2,
            }
          : null,
        nativeBtn,
        overflow,
        moveMap: move
          ? { w: Math.round(moveBox.width), h: Math.round(moveBox.height), visible: moveBox.width > 0 && moveBox.height > 0 }
          : null,
        filters: filters.map((el) => ({ className: el.className, text: el.textContent.trim() })),
        prints,
        fallbacks,
        places,
        tiles,
        smallTargets,
      };
    });
    await page.screenshot({ path: `${out}/${name}-${width}.png`, fullPage: false });
    if (name === 'travel-trip') {
      if (width >= 760) {
        await page.locator('travel-map').scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(1200);
      } else {
        await page.locator('.place-list').scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: `${out}/travel-trip-places-${width}.png`, fullPage: false });
    }
    report.push({ name, width, status: response?.status(), ...metrics });
    console.log(JSON.stringify({ name, width, status: response?.status(), ...metrics }));
  }

  await page.goto(base + '/media/item/999999', { waitUntil: 'domcontentloaded' });
  await page.getByText('This item isn’t in your library.').waitFor({ timeout: 15000 }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(800);
  const missing = await page.evaluate(() => {
    const link = [...document.querySelectorAll('a')].find((el) => (el.textContent || '').trim() === 'Open library');
    return link
      ? { href: link.getAttribute('href'), className: link.className, text: link.textContent.trim() }
      : null;
  });
  report.push({ name: 'media-missing', width, missing });
  console.log(JSON.stringify({ name: 'media-missing', width, missing }));

  await context.close();
  return report;
}

const all = [];
all.push(...(await inspect(1280, 800)));
all.push(...(await inspect(390, 844)));
await writeFile(`${out}/travel-media-inspect.json`, JSON.stringify(all, null, 2));
await browser.close();
