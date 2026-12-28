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
  const page = await context.newPage();
  return { context, page };
}

async function unlock(page) {
  const unlockLink = page.getByRole('link', { name: 'Unlock', exact: true });
  if (await unlockLink.count()) {
    await unlockLink.first().click();
    await page.waitForURL(/vault\/unlock/, { timeout: 10000 }).catch(() => {});
  }
  if (await page.locator('#vault-passphrase').count()) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    await page.locator('#vault-passphrase').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  }
}

const report = {};
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/hub', { waitUntil: 'domcontentloaded' });
  const early = await page.locator('h1').first().textContent().catch(() => '');
  await page.getByRole('heading', { name: /October 29/ }).first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  const settled = await page.locator('h1').first().textContent();
  await page.goto(base + '/finance', { waitUntil: 'networkidle' });
  await unlock(page);
  await page.goto(base + '/hub', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /October 29/ }).first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('.user-menu-toggle button, .user-menu-toggle').first().click();
  const lockMenu = await page.locator('#user-dropdown').getByRole('button', { name: 'Lock', exact: true }).count();
  await page.screenshot({ path: 'redesign/evidence/coord-hub-390.png' });
  report.hub390 = { early: early?.trim(), settled: settled?.trim(), lockMenu };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/finance', { waitUntil: 'networkidle' });
  await unlock(page);
  await page.getByText(/balance sheet/i).waitFor({ timeout: 25000 }).catch(() => {});
  const calendar = page.getByRole('link', { name: 'Calendar', exact: true });
  const box = await calendar.boundingBox();
  const sheared = box ? box.x + box.width > 390 || box.x < 0 : true;
  await page.screenshot({ path: 'redesign/evidence/coord-finance-390.png' });
  report.finance390 = { calendar: box, sheared, h1: await page.locator('h1').first().textContent() };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/travel', { waitUntil: 'networkidle' });
  const h1 = page.locator('h1').first();
  const titleBox = await h1.boundingBox();
  const concealed = await h1.evaluate((node) => getComputedStyle(node).clip === 'rect(0px, 0px, 0px, 0px)' || node.classList.contains('ui-page-header__title--concealed'));
  const cards = page.locator('a.trip-card.trip-postcard');
  const count = await cards.count();
  const last = count ? await cards.nth(count - 1).boundingBox() : null;
  const dockTop = await page.locator('.phone-dock').evaluate((node) => node.getBoundingClientRect().top);
  await page.screenshot({ path: 'redesign/evidence/coord-travel-390.png' });
  report.travel390 = {
    title: (await h1.textContent())?.trim(),
    titleBox,
    concealed,
    last,
    dockTop,
    lastClear: last ? last.y + last.height <= dockTop : null,
  };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/settings', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  const flight = page.getByRole('link', { name: 'Flight schedules' });
  const box = await flight.boundingBox();
  const dockTop = await page.locator('.phone-dock').evaluate((node) => node.getBoundingClientRect().top);
  const app = await page.locator('.app-switcher__current').textContent();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'redesign/evidence/coord-settings-390.png' });
  report.settings390 = { flight: box, dockTop, clear: box ? box.y + box.height <= dockTop : null, app: app?.trim() };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/pixels', { waitUntil: 'networkidle' });
  const close = page.getByRole('button', { name: 'Close', exact: true });
  if (await close.count()) await close.first().click();
  await page.evaluate(() => window.scrollTo(0, 0));
  const year = await page.locator('.year-frame').boundingBox();
  const monthDays = await page.locator('[data-month-date]').count();
  await page.screenshot({ path: 'redesign/evidence/coord-pixels-390.png' });
  report.pixels390 = { year, monthDays };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/town', { waitUntil: 'networkidle' });
  const map = await page.locator('.viewport').boundingBox();
  await page.screenshot({ path: 'redesign/evidence/coord-town-390.png' });
  report.town390 = { map };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/garage', { waitUntil: 'networkidle' });
  await unlock(page);
  await page.getByText(/vehicle|Unlock|Add vehicle/i).first().waitFor({ timeout: 15000 }).catch(() => {});
  const wagon = page.getByRole('link', { name: /Synthetic wagon/ });
  if (await wagon.count()) await wagon.first().click();
  await page.waitForTimeout(600);
  const date = await page.locator('.garage-odometer__date').textContent().catch(() => '');
  const add = page.getByRole('button', { name: 'Add vehicle' });
  const update = page.getByRole('button', { name: /Update reading|Add reading/ });
  const addVariant = await add.evaluate((node) => node.closest('ui-button')?.getAttribute('variant') ?? node.className).catch(() => '');
  await page.screenshot({ path: 'redesign/evidence/coord-garage-390.png' });
  report.garage390 = { date: date?.trim(), addVariant, update: await update.count() };
  await context.close();
}
{
  const { context, page } = await open({ width: 390, height: 844 });
  await page.goto(base + '/town/clinic', { waitUntil: 'networkidle' });
  await unlock(page);
  await page.getByRole('heading', { name: 'Clinic' }).waitFor({ timeout: 15000 }).catch(() => {});
  const h1 = await page.locator('h1').evaluate((node) => {
    const style = getComputedStyle(node);
    return { text: node.textContent?.trim(), size: style.fontSize, line: style.lineHeight };
  }).catch(() => null);
  await page.screenshot({ path: 'redesign/evidence/coord-clinic-390.png' });
  report.clinic390 = { h1 };
  await context.close();
}
{
  const { context, page } = await open({ width: 1280, height: 800 });
  await page.goto(base + '/town/clinic', { waitUntil: 'networkidle' });
  await unlock(page);
  const room = await page.locator('app-clinic-room').boundingBox().catch(() => null);
  await page.screenshot({ path: 'redesign/evidence/coord-clinic-1280.png' });
  report.clinic1280 = { room };
  await context.close();
}

writeFileSync('redesign/evidence/coord-strict-b-recheck.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
