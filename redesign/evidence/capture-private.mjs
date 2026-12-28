import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.env.CAPTURE_BASE || 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
const shots = [
  ['hub-1280', '/hub/'],
  ['garage-1280', '/garage'],
  ['town-1280', '/town'],
  ['pixels-1280', '/pixels'],
  ['settings-1280', '/settings'],
  ['finance-1280', '/finance'],
  ['login-1280', '/auth/login'],
];
for (const [name, path] of shots) {
  const response = await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  console.log(name, response?.status(), page.url(), await page.title());
}
await page.setViewportSize({ width: 390, height: 844 });
for (const [name, path] of [['hub-390', '/hub/'], ['town-390', '/town'], ['garage-390', '/garage']]) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  console.log(name, page.url(), await page.title());
}
await browser.close();
