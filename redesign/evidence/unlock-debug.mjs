import { chromium } from 'playwright';
const base = 'http://127.0.0.1:4210';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/garage', { waitUntil: 'networkidle' });
console.log('url', page.url());
console.log('title', await page.title());
console.log((await page.locator('body').innerText()).slice(0, 1500));
await page.screenshot({ path: '/tmp/garage-unlock-debug.png' });
if (await page.getByText('Unlock to open Garage.').count()) {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.waitForTimeout(1000);
  console.log('after unlock click', page.url());
  console.log((await page.locator('body').innerText()).slice(0, 1500));
  const labels = await page.locator('label, button, a, input').evaluateAll(nodes => nodes.slice(0, 40).map(n => ({
    tag: n.tagName, type: n.getAttribute('type'), name: n.getAttribute('name'), id: n.id, text: (n.textContent||'').trim().slice(0,80), aria: n.getAttribute('aria-label')
  })));
  console.log(JSON.stringify(labels, null, 2));
  await page.screenshot({ path: '/tmp/vault-unlock-debug.png' });
}
await browser.close();
