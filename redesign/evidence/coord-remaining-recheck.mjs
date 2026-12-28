import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: chrome, headless: true });

async function open(viewport) {
  const context = await browser.newContext({ viewport, timezoneId: 'America/Los_Angeles' });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  return { context, page: await context.newPage() };
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  const field = page.locator('#vault-passphrase');
  await field.waitFor({ timeout: 8000 }).catch(() => {});
  if (await field.count()) {
    await field.fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: 'Unlock' }).click();
    await field.waitFor({ state: 'detached', timeout: 20000 }).catch(() => {});
  }
}

function sheared(box, limit) {
  if (!box) return false;
  return box.y < limit && box.bottom > limit;
}

async function boxes(page, selector) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return {
        text: (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        y: r.y,
        bottom: r.y + r.height,
        h: r.height,
      };
    }),
  );
}

const report = { at: new Date().toISOString() };

{
  const { context, page } = await open({ width: 1280, height: 800 });
  await page.goto(base + '/travel', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const cards = await boxes(page, 'a.trip-card');
  const toggle = await page.getByRole('button', { name: /Show all/ }).evaluate((node) => {
    const r = node.getBoundingClientRect();
    return { text: node.textContent.trim(), y: r.y, bottom: r.y + r.height };
  }).catch(() => null);
  report.travel1280 = {
    cards,
    toggle,
    sheared: cards.filter((c) => sheared(c, 800)),
    toggleSheared: sheared(toggle, 800),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-travel-1280.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/travel', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
  const cards = await boxes(page, 'a.trip-card');
  report.travel390 = { dock, cards, sheared: cards.filter((c) => sheared(c, dock)) };
  await page.screenshot({ path: 'redesign/evidence/coord-travel-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 1280, height: 800 });
  await unlock(page);
  await page.goto(base + '/hub', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15000 });
  report.hub1280 = {
    h1: await page.locator('h1').first().textContent(),
    titleRole: await page.locator('.ui-page-header--title').count(),
    checkIn: await page.getByRole('button', { name: 'Check in' }).count(),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-hub-1280.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await unlock(page);
  await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
  const wagon = page.getByRole('link', { name: /Synthetic wagon/ });
  if (await wagon.count()) await wagon.first().click();
  await page.getByRole('heading', { name: 'Readings' }).waitFor({ timeout: 12000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
  const rows = await boxes(page, '.garage-readings .garage-reading, .garage-reading');
  report.garage390 = {
    dock,
    rows,
    showAll: await page.getByRole('button', { name: /Show all/ }).count(),
    comingUp: await page.locator('text=Tire rotation').count(),
    lastClear: rows.length ? rows.at(-1).bottom <= dock : null,
  };
  await page.screenshot({ path: 'redesign/evidence/coord-garage-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 1280, height: 800 });
  await unlock(page);
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  await page.getByText(/\$/).first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.finance1280 = {
    net: await page.locator('body').innerText().then((t) => (t.match(/\$[\d,.]+/) || [])[0] || null),
    h1: await page.locator('h1').first().textContent().catch(() => null),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-finance-1280.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await unlock(page);
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  await page.getByText(/\$/).first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
  const calendar = page.getByRole('link', { name: 'Calendar', exact: true });
  const calBox = await calendar.count()
    ? await calendar.evaluate((n) => {
        const r = n.getBoundingClientRect();
        return { y: r.y, bottom: r.bottom, left: r.left, right: r.right, text: n.textContent.trim() };
      })
    : null;
  report.finance390 = { dock, calBox, calendarFullyVisible: calBox ? calBox.right <= 390 && calBox.left >= 0 : false };
  await page.screenshot({ path: 'redesign/evidence/coord-finance-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 1280, height: 800 });
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const today = await boxes(page, '.town-today li, .today-panel li, aside li, .town-inspector li');
  report.town1280 = { today, sheared: today.filter((r) => sheared(r, 800)) };
  await page.screenshot({ path: 'redesign/evidence/coord-town-1280.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
  const map = await page.locator('svg').first().evaluate((n) => {
    const r = n.getBoundingClientRect();
    return { w: r.width, h: r.height, y: r.y, bottom: r.y + r.height };
  }).catch(() => null);
  const buildings = await boxes(page, 'a, button').then((rows) =>
    rows.filter((r) => /Library|Hall|Clinic|Gym|Music|Arcade|Theater|Inn|Terminal/.test(r.text)),
  );
  report.town390 = { dock, map, buildings, sheared: buildings.filter((r) => sheared(r, dock)) };
  await page.screenshot({ path: 'redesign/evidence/coord-town-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/pixels', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
  const year = await page.locator('.year-grid, .pixels-year, [class*="year"]').first().evaluate((n) => {
    const r = n.getBoundingClientRect();
    return { w: r.width, h: r.height, y: r.y };
  }).catch(() => null);
  report.pixels390 = {
    dock,
    year,
    h1: await page.locator('h1').first().textContent().catch(() => null),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-pixels-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 1280, height: 800 });
  await page.goto(base + '/pixels', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const actions = await boxes(page, 'a, button');
  report.pixels1280 = {
    sheared: actions.filter((r) => sheared(r, 800) && r.y > 0),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-pixels-1280.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await unlock(page);
  await page.goto(base + '/town/health', { waitUntil: 'networkidle' }).catch(() => {});
  if (!page.url().includes('health') && !page.url().includes('clinic')) {
    await page.goto(base + '/health', { waitUntil: 'networkidle' }).catch(() => {});
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top).catch(() => null);
  const h1 = await page.locator('h1').first().evaluate((n) => {
    const s = getComputedStyle(n);
    return { text: n.textContent.trim(), size: s.fontSize, line: s.lineHeight };
  }).catch(() => null);
  const actions = await boxes(page, 'a, button');
  report.clinic390 = {
    url: page.url(),
    dock,
    h1,
    sheared: actions.filter((r) => dock && sheared(r, dock) && r.y > 40),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-clinic-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/settings', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
  const rows = await boxes(page, 'a');
  report.settings390 = {
    dock,
    masthead: await page.locator('header').innerText().catch(() => ''),
    sheared: rows.filter((r) => sheared(r, dock)),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-settings-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 1280, height: 800 });
  await unlock(page);
  let library = await page.request.get(base + '/media/api/library?kind=book');
  let payload = await library.json().catch(() => ({}));
  if (!payload.items?.length) {
    await page.request.post(base + '/media/api/library', {
      headers: { 'X-CSRF-Token': 'synthetic-csrf', 'Content-Type': 'application/json' },
      data: { kind: 'book', title: 'Coord proof book', status: 'in_progress' },
    });
    library = await page.request.get(base + '/media/api/library?kind=book');
    payload = await library.json().catch(() => ({}));
  }
  await page.goto(base + '/media', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  report.mediaNow1280 = {
    h1: await page.locator('h1').first().textContent().catch(() => null),
    cut: await page.locator('.soundings-cut.now-cut').count(),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-media-now-1280.png' });
  await page.goto(base + '/media/library', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const items = await boxes(page, 'a, article, li');
  report.mediaLibrary1280 = {
    h1: await page.locator('h1').first().textContent().catch(() => null),
    sheared: items.filter((r) => sheared(r, 800) && r.h > 20 && r.y > 80),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-media-1280.png' });
  const id = payload.items?.[0]?.id;
  if (id) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/media/item/' + id, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, 0));
    const dock = await page.locator('.phone-dock').evaluate((n) => n.getBoundingClientRect().top);
    const radios = await boxes(page, '[role=radio], input[type=radio]');
    report.mediaDetail390 = {
      dock,
      radios: radios.length,
      sheared: radios.filter((r) => sheared(r, dock)),
      save: await page.getByRole('button', { name: /Save/ }).count(),
    };
    await page.screenshot({ path: 'redesign/evidence/coord-media-detail-390.png' });
  }
  await context.close();
}

writeFileSync('redesign/evidence/coord-remaining-recheck.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  travel1280Sheared: report.travel1280.sheared,
  travel1280Last: report.travel1280.cards.at(-1),
  travel1280Toggle: report.travel1280.toggle,
  travel390Sheared: report.travel390.sheared,
  hub1280: report.hub1280,
  garage390: { lastClear: report.garage390.lastClear, showAll: report.garage390.showAll, comingUp: report.garage390.comingUp, rows: report.garage390.rows.length },
  finance1280: report.finance1280,
  finance390: report.finance390,
  town1280Sheared: report.town1280.sheared,
  town390: { map: report.town390.map, sheared: report.town390.sheared },
  pixels390: report.pixels390,
  pixels1280Sheared: report.pixels1280.sheared.slice(0, 8),
  clinic390: { url: report.clinic390.url, h1: report.clinic390.h1, sheared: report.clinic390.sheared.slice(0, 8) },
  settings390Sheared: report.settings390.sheared,
  mediaNow1280: report.mediaNow1280,
  mediaLibrary1280: { h1: report.mediaLibrary1280.h1, sheared: report.mediaLibrary1280.sheared.slice(0, 6) },
  mediaDetail390: report.mediaDetail390,
}, null, 2));
await browser.close();
