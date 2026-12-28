import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});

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

function overlap(box, dockTop) {
  if (!box || dockTop == null) return null;
  return box.y < dockTop && box.y + box.height > dockTop;
}

async function dockTop(page) {
  return page.locator('.phone-dock').evaluate((node) => node.getBoundingClientRect().top).catch(() => null);
}

const report = {};

{
  const { context, page } = await open({ width: 390, height: 844 });
  await unlock(page);
  await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /Garage|Synthetic wagon|Vehicles/ }).first().waitFor({ timeout: 15000 }).catch(() => {});
  const wagon = page.getByRole('link', { name: /Synthetic wagon/ });
  if (await wagon.count()) await wagon.first().click();
  await page.getByRole('heading', { name: 'Readings' }).waitFor({ timeout: 10000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await dockTop(page);
  const rows = await page.locator('.garage-readings .garage-reading').evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return { text: node.textContent.replace(/\s+/g, ' ').trim(), y: r.y, bottom: r.y + r.height };
    }),
  );
  const showAll = await page.getByRole('button', { name: /Show all/ }).count();
  const last = rows.at(-1) ?? null;
  report.garage390 = { dock, rows, showAll, lastClear: last ? last.bottom <= dock : null };
  await page.screenshot({ path: 'redesign/evidence/coord-garage-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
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
  const id = payload.items?.[0]?.id;
  if (id) await page.goto(base + '/media/item/' + id, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = await dockTop(page);
  const radios = await page.getByRole('radio').evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return { name: node.getAttribute('aria-label') || node.textContent.trim(), y: r.y, bottom: r.y + r.height };
    }),
  );
  const sheared = radios.filter((row) => overlap({ y: row.y, height: row.bottom - row.y }, dock));
  report.media390 = {
    id,
    radios: radios.length,
    last: radios.at(-1) ?? null,
    sheared,
    dock,
    heading: await page.locator('h1').first().textContent().catch(() => ''),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-media-detail-390.png' });
  await page.goto(base + '/media/library', { waitUntil: 'networkidle' });
  report.library390 = {
    heading: await page.locator('h1').first().evaluate((node) => {
      const style = getComputedStyle(node);
      return { text: node.textContent.trim(), clip: style.clip, width: node.getBoundingClientRect().width };
    }).catch(() => null),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-media-library-390.png' });
  await page.goto(base + '/media', { waitUntil: 'networkidle' });
  report.now390 = {
    heading: await page.locator('h1').first().evaluate((node) => {
      const style = getComputedStyle(node);
      return { text: node.textContent.trim(), clip: style.clip, width: node.getBoundingClientRect().width };
    }).catch(() => null),
  };
  await page.screenshot({ path: 'redesign/evidence/coord-media-now-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/travel/trips/new', { waitUntil: 'networkidle' });
  const start = page.getByLabel('Departure date');
  const end = page.getByLabel('Return date');
  if (await start.count()) await start.fill('2026-10-29');
  if (await end.count()) await end.fill('2026-11-02');
  await page.waitForTimeout(300);
  const dock = await dockTop(page);
  const endBox = await end.boundingBox();
  report.plan390 = {
    startHint: await page.locator('ui-field').filter({ hasText: 'Departure date' }).innerText().catch(() => ''),
    endHint: await page.locator('ui-field').filter({ hasText: 'Return date' }).innerText().catch(() => ''),
    summary: await page.locator('[role=status]').first().textContent().catch(() => ''),
    rangeDup: await page.locator('.muted').filter({ hasText: /Oct 29/ }).count(),
    endBox,
    dock,
    endClear: endBox && dock ? endBox.y + endBox.height <= dock : null,
  };
  await page.screenshot({ path: 'redesign/evidence/coord-travel-plan-390.png' });
  await context.close();
}

{
  const { context, page } = await open({ width: 390, height: 844 });
  await unlock(page);
  for (const [key, path] of [
    ['town390', '/town'],
    ['clinic390', '/town/clinic'],
    ['settings390', '/settings'],
    ['finance390', '/finance'],
    ['pixels390', '/pixels'],
    ['travel390', '/travel'],
  ]) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    if (key === 'finance390') await page.getByText(/balance sheet/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 0));
    const dock = await dockTop(page);
    const last = await page.evaluate((dockTop) => {
      const nodes = [...document.querySelectorAll('a, button, li, .trip-card, .garage-reading')];
      const visible = nodes
        .map((node) => {
          const r = node.getBoundingClientRect();
          return { text: (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), y: r.y, bottom: r.y + r.height, h: r.height };
        })
        .filter((row) => row.h > 8 && row.y < 844 && row.bottom > 0);
      const sheared = visible.filter((row) => dockTop != null && row.y < dockTop && row.bottom > dockTop);
      return { sheared: sheared.slice(0, 8), dockTop };
    }, dock);
    report[key] = last;
    await page.screenshot({ path: `redesign/evidence/coord-${key.replace('390', '')}-390.png` });
  }
  await context.close();
}

writeFileSync('redesign/evidence/coord-dock-recheck.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
