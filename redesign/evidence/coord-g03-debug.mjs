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
await page.waitForTimeout(1500);
console.log(JSON.stringify({
  url: page.url(),
  title: await page.title(),
  text: (await page.locator('body').innerText()).slice(0, 1500),
  labels: await page.locator('label, input, button, a').evaluateAll(nodes => nodes.slice(0, 40).map(n => ({
    tag: n.tagName, type: n.getAttribute('type'), id: n.id, text: (n.textContent || '').trim().slice(0, 60), aria: n.getAttribute('aria-label'),
  }))),
}, null, 2));
await browser.close();
