import { chromium } from 'playwright';
const base = 'http://127.0.0.1:4210';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/garage?v=gar_vIvxg0C-LpFRdDp-1zPFAw', { waitUntil: 'networkidle' });
if (await page.getByText('Unlock to open Garage.').count()) {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.getByLabel(/Vault passphrase/i).fill('Synthetic finance test passphrase');
  await page.getByRole('button', { name: /^Unlock$/ }).click();
  await page.waitForTimeout(1500);
  await page.goto(base + '/garage?v=gar_vIvxg0C-LpFRdDp-1zPFAw', { waitUntil: 'networkidle' });
}
await page.waitForTimeout(800);
const result = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.garage-reading')];
  const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
  return {
    scrollY: window.scrollY,
    rows: rows.map(row => {
      const edit = [...row.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Edit');
      const remove = [...row.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Remove');
      const er = edit?.getBoundingClientRect();
      const rr = remove?.getBoundingClientRect();
      const ehit = er ? document.elementFromPoint(er.left + er.width/2, er.top + er.height/2) : null;
      return {
        value: row.querySelector('.garage-reading__value')?.textContent?.trim(),
        editTop: er?.top, editBottom: er?.bottom,
        removeBottom: rr?.bottom,
        dockTop: dock?.top,
        editHit: ehit?.closest('button')?.textContent?.trim() || ehit?.textContent?.trim()?.slice(0, 20),
        fullyAboveDock: !!(er && dock && er.bottom <= dock.top && rr && rr.bottom <= dock.top),
      };
    }),
  };
});
console.log(JSON.stringify(result, null, 2));
await browser.close();
