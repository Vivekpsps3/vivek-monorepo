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
  if (await page.locator('#vault-passphrase').count()) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    await page.waitForTimeout(800);
  } else {
    const unlockLink = page.getByRole('link', { name: 'Unlock' });
    if (await unlockLink.count()) {
      await unlockLink.first().click();
      await page.locator('#vault-passphrase').fill(passphrase);
      await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
      await page.waitForURL(url => !url.pathname.includes('/finance/vault/'), { timeout: 20000 });
    }
  }
  if (next) await page.goto(base + next, { waitUntil: 'networkidle' });
}

function boxes(page, selector) {
  return page.locator(selector).evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return {
      top: Math.round(box.top),
      bottom: Math.round(box.bottom),
      text: (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    };
  }));
}

const report = {};

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/hub', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Thursday, October 29' }).waitFor({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  report.hub390 = {
    heading: await page.locator('h1').innerText(),
    plan: await boxes(page, 'a[href="/travel/trips/new"], ui-button[href="/travel/trips/new"]'),
    dockTop: await page.locator('.phone-dock').evaluate(node => Math.round(node.getBoundingClientRect().top)).catch(() => null),
  };
  await page.screenshot({ path: outDir + 'coord-hub-390.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/finance', { waitUntil: 'networkidle' });
  await unlock(page, '/finance');
  await page.getByText(/\$/).first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.locator('#plot-from-civil').waitFor({ timeout: 20000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  report.finance = {
    from: await boxes(page, '#plot-from-civil'),
    through: await boxes(page, '#plot-through-civil'),
  };
  await page.screenshot({ path: outDir + 'coord-finance-1280.png' });
  await page.goto(base + '/garage', { waitUntil: 'networkidle' });
  await unlock(page, '/garage');
  const wagon = page.getByRole('link', { name: /wagon/i }).first();
  if (await wagon.count()) await wagon.click();
  await page.waitForTimeout(500);
  await context.close();
}

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/garage', { waitUntil: 'networkidle' });
  await unlock(page, '/garage');
  const wagon = page.getByRole('link', { name: /wagon/i }).first();
  if (await wagon.count()) await wagon.click();
  await page.getByRole('heading', { name: 'Coming up' }).waitFor({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  report.garage390 = {
    readings: await boxes(page, '.garage-readings .garage-reading'),
    upcoming: await boxes(page, '.garage-upcoming, .garage-upcoming .garage-reading, .garage-upcoming .garage-list__meta'),
    dockTop: await page.locator('.phone-dock').evaluate(node => Math.round(node.getBoundingClientRect().top)).catch(() => null),
  };
  await page.screenshot({ path: outDir + 'coord-garage-390.png' });
  await context.close();
}

{
  const { context, page } = await session(1280, 800);
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Terraria-on-Sea' }).waitFor({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  report.town1280 = {
    buildings: await boxes(page, '[data-building]'),
    viewport: await page.locator('.viewport').evaluate(node => {
      const box = node.getBoundingClientRect();
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), height: Math.round(box.height) };
    }),
  };
  await page.screenshot({ path: outDir + 'coord-town-1280.png' });
  await context.close();
}

{
  const { context, page } = await session(390, 844);
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Terraria-on-Sea' }).waitFor({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  report.town390 = {
    buildings: await boxes(page, '[data-building]'),
    dockTop: await page.locator('.phone-dock').evaluate(node => Math.round(node.getBoundingClientRect().top)).catch(() => null),
  };
  await page.screenshot({ path: outDir + 'coord-town-390.png' });
  await context.close();
}

writeFileSync(outDir + 'coord-clips-2026-12-26.json', JSON.stringify(report, null, 2));
await browser.close();
console.log(JSON.stringify(report, null, 2));
