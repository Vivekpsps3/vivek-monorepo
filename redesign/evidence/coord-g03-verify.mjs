import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('dialog', d => d.accept());

async function unlockIfNeeded() {
  if (await page.getByText('Unlock to open Garage.').count()) {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.getByLabel(/Vault passphrase/i).fill(passphrase);
    await page.getByRole('button', { name: /^Unlock$/ }).click();
    await page.waitForURL(/\/garage/, { timeout: 20000 });
    await page.getByText('Unlock to open Garage.').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  }
}

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await unlockIfNeeded();
await page.waitForTimeout(800);
const vehicle = page.getByRole('link', { name: /wagon/i }).first();
if (await vehicle.count()) await vehicle.click();
await page.waitForTimeout(800);

await page.setViewportSize({ width: 1280, height: 800 });
await page.getByRole('button', { name: 'Update reading' }).click();
await page.locator('#garage-reading-date').focus();
const desktopFocus = [];
for (let i = 0; i < 18; i++) {
  await page.keyboard.press('Tab');
  desktopFocus.push(await page.evaluate(() => {
    const el = document.activeElement;
    return (el?.getAttribute('aria-label') || el?.textContent || el?.id || el?.tagName || '').trim().slice(0, 40);
  }));
}
const formCancel = page.locator('form.garage-form--reading').getByRole('button', { name: 'Cancel' });
const formSave = page.locator('form.garage-form--reading').getByRole('button', { name: 'Save reading' });
const desktopConceal = {
  cancelTab: await formCancel.evaluate(el => el.tabIndex),
  saveTab: await formSave.evaluate(el => el.tabIndex),
  cancelHidden: await formCancel.getAttribute('aria-hidden'),
  saveHidden: await formSave.getAttribute('aria-hidden'),
};
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(page.url().split('?')[0] + (page.url().includes('?') ? '?' + page.url().split('?')[1] : ''), { waitUntil: 'networkidle' });
await unlockIfNeeded();
if (!(await page.locator('.garage-reading').count())) {
  const again = page.getByRole('link', { name: /wagon/i }).first();
  if (await again.count()) await again.click();
}
await page.waitForTimeout(800);
const first = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.garage-reading')];
  const newest = rows[0];
  const edit = newest?.querySelector('button');
  const dock = document.querySelector('.phone-dock');
  const er = edit?.getBoundingClientRect();
  const dr = dock?.getBoundingClientRect();
  const hit = er ? document.elementFromPoint(er.left + er.width / 2, er.top + er.height / 2) : null;
  return {
    url: location.href,
    scrollY: window.scrollY,
    readingCount: rows.length,
    firstValue: newest?.querySelector('.garage-reading__value')?.textContent?.trim() || null,
    values: rows.map(r => r.querySelector('.garage-reading__value')?.textContent?.trim()),
    editTop: er?.top ?? null,
    editBottom: er?.bottom ?? null,
    dockTop: dr?.top ?? null,
    hit: hit ? (hit.closest('button,a')?.textContent || hit.textContent || hit.tagName).trim().slice(0, 40) : null,
    headerButtons: [...document.querySelectorAll('.suite-header__end button')].map(n => ({
      text: (n.textContent || n.getAttribute('aria-label') || '').trim(),
      cls: n.className,
    })),
  };
});

console.log(JSON.stringify({ desktopFocus, desktopConceal, first }, null, 2));
await browser.close();
