import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const outDir = new URL('.', import.meta.url).pathname;
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});

async function session(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    timezoneId: 'America/Los_Angeles',
    colorScheme: 'light',
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  return { context, page };
}

async function unlock(page, next) {
  const unlockLink = page.getByRole('link', { name: 'Unlock' });
  if (await unlockLink.count()) {
    await unlockLink.first().click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    await page.waitForURL(url => !url.pathname.includes('/finance/vault/'), { timeout: 20000 });
  } else if (await page.locator('#vault-passphrase').count()) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    await page.waitForTimeout(800);
  }
  if (next) await page.goto(base + next, { waitUntil: 'networkidle' });
}

function boxOf(el) {
  if (!el) return null;
  const box = el.getBoundingClientRect();
  return { top: Math.round(box.top), bottom: Math.round(box.bottom), left: Math.round(box.left), right: Math.round(box.right), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) };
}

async function measure(page, selectors) {
  return page.evaluate((sels) => {
    const dock = document.querySelector('.phone-dock, nav[aria-label="Phone"], nav[aria-label="Editing"]');
    const dockTop = dock ? Math.round(dock.getBoundingClientRect().top) : null;
    const cuts = [...document.querySelectorAll('.soundings-cut')].map(node => ({
      parent: (node.parentElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
    }));
    const found = {};
    for (const [name, sel] of Object.entries(sels)) {
      const nodes = [...document.querySelectorAll(sel)];
      found[name] = nodes.slice(0, 8).map(node => {
        const box = node.getBoundingClientRect();
        return { top: Math.round(box.top), bottom: Math.round(box.bottom), text: (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) };
      });
    }
    return {
      dockTop,
      cuts,
      heading: document.querySelector('h1')?.textContent?.trim() ?? null,
      found,
      body: (document.body.innerText || '').slice(0, 400),
    };
  }, selectors);
}

const report = {};

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/hub', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /October 29|Checking dates/ }).waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.hub390 = await measure(page, { plan: 'a, ui-button, button' });
  report.hub390.plan = await page.getByRole('link', { name: 'Plan a trip' }).or(page.getByRole('button', { name: 'Plan a trip' })).evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), text: (node.textContent || '').trim() };
  }));
  await page.screenshot({ path: outDir + 'coord-hub-390.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/hub', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.hub1280 = await measure(page, { town: '.town-bar, .figure-note' });
  report.hub1280.level = await page.locator('.town-bar .figure-note').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), text: (node.textContent || '').trim() };
  }));
  const before = await page.locator('.town-bar').innerText();
  const check = page.getByRole('button', { name: /Check in / }).first();
  if (await check.count()) {
    await check.click();
    await page.waitForTimeout(800);
    const afterCheck = await page.locator('.town-bar').innerText();
    const undo = page.getByRole('button', { name: /Undo / }).first();
    if (await undo.count()) {
      await undo.click();
      await page.waitForTimeout(800);
    }
    report.streak = { before, afterCheck, afterUndo: await page.locator('.town-bar').innerText() };
  }
  await page.screenshot({ path: outDir + 'coord-hub-1280.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/travel', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.travel1280 = await measure(page, { showAll: 'button, a, ui-button' });
  report.travel1280.showAll = await page.getByRole('button', { name: /Show all/ }).evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), text: (node.textContent || '').trim() };
  }));
  report.travel1280.cards = await page.locator('.trip-card, a.trip-postcard').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), text: (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
  }));
  await page.screenshot({ path: outDir + 'coord-travel-1280.png' });
  await page.goto(base + '/travel/trips/new', { waitUntil: 'networkidle' });
  await context.close();
}

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/travel', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  report.travel390 = await measure(page, {});
  report.travel390.cards = await page.locator('.trip-card, a.trip-postcard').evaluateAll(nodes => nodes.map(node => (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70)));
  await page.screenshot({ path: outDir + 'coord-travel-390.png' });
  await page.goto(base + '/travel/trips/new', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  report.plan390 = await measure(page, { end: '[name="end"]', actions: '.button-row, nav[aria-label="Editing"]' });
  report.plan390.returnDate = await page.locator('[name="end"]').evaluate(node => {
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + 8, box.top + 8);
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), hit: hit?.outerHTML?.slice(0, 80) ?? null };
  });
  await page.screenshot({ path: outDir + 'coord-plan-390.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.town1280 = await measure(page, { buildings: '[data-building]' });
  report.town1280.silhouettes = await page.evaluate(() => ({
    seawall: !!document.querySelector('.stepped-seawall, .coast .stepped-seawall'),
    window: !!document.querySelector('.reading-room-window'),
    arms: !!document.querySelector('.signal-arms'),
    sawtooth: !!document.querySelector('.sawtooth-roofs'),
  }));
  await page.screenshot({ path: outDir + 'coord-town-1280.png' });
  await context.close();
}

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.town390 = await measure(page, { buildings: '[data-building]' });
  await page.screenshot({ path: outDir + 'coord-town-390.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/pixels', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.pixels1280 = await measure(page, { day: '.year-day, .day-detail, .open-day, app-pixels-legend' });
  report.pixels1280.pixel2 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pixel-2').trim());
  report.pixels1280.cell = await page.locator('.pixel.l2, .l2.pixel').first().evaluate(node => getComputedStyle(node).backgroundColor).catch(() => null);
  await page.screenshot({ path: outDir + 'coord-pixels-1280.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/finance', { waitUntil: 'networkidle' });
  await unlock(page, '/finance');
  await page.getByText(/\$/).first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  report.finance1280 = await measure(page, { from: '#plot-from-civil', through: '#plot-through-civil' });
  await page.screenshot({ path: outDir + 'coord-finance-1280.png' });
  await page.goto(base + '/garage', { waitUntil: 'networkidle' });
  await unlock(page, '/garage');
  const wagon = page.getByRole('link', { name: /wagon/i }).first();
  if (await wagon.count()) await wagon.click();
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.garage1280 = await measure(page, { readings: '.garage-reading', upcoming: '.garage-upcoming .garage-reading' });
  report.garage1280.iso = await page.evaluate(() => (document.body.innerText.match(/\d{4}-\d{2}-\d{2}/g) || []).slice(0, 12));
  await page.screenshot({ path: outDir + 'coord-garage-1280.png' });
  await context.close();
}

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/garage', { waitUntil: 'networkidle' });
  await unlock(page, '/garage');
  const wagon = page.getByRole('link', { name: /wagon/i }).first();
  if (await wagon.count()) await wagon.click();
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  report.garage390 = await measure(page, { readings: '.garage-reading', upcoming: '.garage-upcoming' });
  await page.screenshot({ path: outDir + 'coord-garage-390.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/media/library', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  report.mediaLibrary = await measure(page, { spine: '.spine-title' });
  await page.screenshot({ path: outDir + 'coord-media-library-1280.png' });
  await page.goto(base + '/media', { waitUntil: 'networkidle' });
  report.mediaNow = await measure(page, {});
  await page.goto(base + '/settings', { waitUntil: 'networkidle' });
  report.settings = await measure(page, {});
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/login', { waitUntil: 'networkidle' });
  report.login = await page.evaluate(() => {
    const layout = document.querySelector('.auth-layout');
    const skip = document.querySelector('.skip-link');
    return {
      layoutWidth: layout ? Math.round(layout.getBoundingClientRect().width) : null,
      skipHref: skip?.getAttribute('href') ?? null,
      cuts: document.querySelectorAll('.soundings-cut').length,
    };
  });
  await page.screenshot({ path: outDir + 'coord-login-1280.png' });
  await context.close();
}

writeFileSync(outDir + 'coord-remaining-2026-12-26.json', JSON.stringify(report, null, 2));
await browser.close();
console.log(JSON.stringify({
  hub390Plan: report.hub390?.plan,
  hub1280Level: report.hub1280?.level,
  streak: report.streak,
  travelShowAll: report.travel1280?.showAll,
  travelCards: report.travel1280?.cards?.map(card => card.text),
  travel390: report.travel390?.cards,
  plan390: report.plan390?.returnDate,
  town1280Last: report.town1280?.found?.buildings?.slice(-2),
  town390Last: report.town390?.found?.buildings?.slice(-2),
  townCuts: report.town1280?.cuts,
  silhouettes: report.town1280?.silhouettes,
  pixels: { pixel2: report.pixels1280?.pixel2, cell: report.pixels1280?.cell, day: report.pixels1280?.found?.day },
  finance: report.finance1280?.found,
  garage1280: report.garage1280?.found?.readings,
  garageIso: report.garage1280?.iso,
  garage390: report.garage390?.found,
  mediaCuts: { library: report.mediaLibrary?.cuts, now: report.mediaNow?.cuts, settings: report.settings?.cuts },
  login: report.login,
}, null, 2));
