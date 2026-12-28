import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const routes = [
  ['hub', '/hub'],
  ['finance', '/finance'],
  ['garage', '/garage'],
  ['town', '/town'],
  ['clinic', '/town/clinic'],
  ['pixels', '/pixels'],
  ['travel', '/travel'],
  ['media', '/media'],
  ['settings', '/settings'],
];
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/finance/vault/unlock', { waitUntil: 'networkidle' });
if (await page.locator('#vault-passphrase').count()) {
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.waitForTimeout(1000);
}

const report = {};
for (const [name, path] of routes) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  if (name === 'finance') {
    await page.getByText(/Net worth|Today’s balance sheet|Unlock/).first().waitFor({ timeout: 15000 }).catch(() => {});
    if (await page.locator('#vault-passphrase').count()) {
      await page.locator('#vault-passphrase').fill(passphrase);
      await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
    }
    await page.getByText('Today’s balance sheet').waitFor({ timeout: 25000 }).catch(() => {});
  }
  await page.waitForTimeout(name === 'finance' ? 800 : 900);
  await page.evaluate(() => window.scrollTo(0, 0));
  const metrics = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock, nav[aria-label="Phone"]');
    const dockTop = dock?.getBoundingClientRect().top ?? null;
    const main = document.querySelector('main') ?? document.body;
    const candidates = [...main.querySelectorAll('a, button, [data-date], .month-day, td, li, .habit')];
    const clipped = candidates.filter(node => {
      const box = node.getBoundingClientRect();
      return box.height > 8 && box.top < 844 && box.bottom > (dockTop ?? 844) && box.top < (dockTop ?? 844);
    }).slice(0, 8).map(node => ({
      text: (node.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      top: Math.round(node.getBoundingClientRect().top),
      bottom: Math.round(node.getBoundingClientRect().bottom),
    }));
    return {
      title: document.title,
      h1: document.querySelector('h1')?.textContent?.trim() ?? '',
      dockTop,
      cut: document.querySelectorAll('.soundings-cut, [data-cut]').length,
      clipped,
      overlay: document.querySelector('.vite-error-overlay')?.textContent?.slice(0, 160) ?? null,
    };
  });
  await page.screenshot({ path: `redesign/evidence/coord-${name}-390.png`, fullPage: false });
  report[name] = metrics;
}
writeFileSync('redesign/evidence/coord-screens-390.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
