import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://127.0.0.1:4210/auth/login', { waitUntil: 'networkidle' });
const layout = await page.locator('.auth-layout').evaluate((node) => {
  const style = getComputedStyle(node);
  const box = node.getBoundingClientRect();
  return { width: box.width, columns: style.gridTemplateColumns, display: style.display };
});
await page.screenshot({ path: 'redesign/evidence/login-1280.png' });
console.log(JSON.stringify(layout, null, 2));
await browser.close();
