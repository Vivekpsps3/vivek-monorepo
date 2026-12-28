import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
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
page.on('dialog', d => d.accept());

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
if (await page.getByText('Unlock to open Garage.').count()) {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('button[type=submit]').filter({ hasText: /^Unlock$/ }).click();
  await page.waitForURL(/\/garage/, { timeout: 20000 });
}
const vehicle = page.getByRole('link', { name: /wagon/i }).first();
if (await vehicle.count()) await vehicle.click();
await page.getByRole('link', { name: 'Overview' }).click();
await page.waitForTimeout(500);
await page.evaluate(() => window.scrollTo(0, 0));

const report = await page.evaluate(() => {
  const dock = document.querySelector('.phone-dock, nav[aria-label="Phone"]');
  const dockTop = dock?.getBoundingClientRect().top ?? null;
  const rows = [...document.querySelectorAll('.garage-readings .garage-reading')].map(row => {
    const box = row.getBoundingClientRect();
    const edit = [...row.querySelectorAll('button')].find(btn => (btn.textContent || '').includes('Edit'));
    const remove = [...row.querySelectorAll('button')].find(btn => (btn.textContent || '').includes('Remove'));
    const editBox = edit?.getBoundingClientRect();
    const removeBox = remove?.getBoundingClientRect();
    const editHit = editBox ? document.elementFromPoint(editBox.left + 4, editBox.top + 4) : null;
    return {
      value: row.querySelector('.garage-reading__value')?.textContent?.trim() ?? '',
      top: box.top,
      bottom: box.bottom,
      editTop: editBox?.top ?? null,
      editBottom: editBox?.bottom ?? null,
      removeBottom: removeBox?.bottom ?? null,
      editHit: editHit ? (editHit.textContent || editHit.tagName).trim().slice(0, 40) : null,
      clearsDock: dockTop != null && box.bottom <= dockTop && (editBox?.bottom ?? 0) <= dockTop,
    };
  });
  return {
    scrollY: window.scrollY,
    dockTop,
    lastClears: rows.length ? rows[rows.length - 1].clearsDock : false,
    rows,
    overlay: document.querySelector('.vite-error-overlay')?.textContent?.slice(0, 200) ?? null,
  };
});

await page.screenshot({ path: 'redesign/evidence/coord-g03-firstpaint-390-after-g04.png', fullPage: false });
writeFileSync('redesign/evidence/coord-g03-phone-remeasure.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
