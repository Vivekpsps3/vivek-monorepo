import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (msg) => console.log('console', msg.type(), msg.text()));

await page.goto(base + '/garage', { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
  return !!state && state !== 'loading';
});
console.log('initial', await page.locator('[data-garage-state]').getAttribute('data-garage-state'), page.url());
if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
  await page.getByRole('link', { name: 'Unlock' }).click();
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  });
}
console.log('unlocked', await page.locator('[data-garage-state]').getAttribute('data-garage-state'), page.url());
const hrefs = await page.locator('.garage-list__link').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
console.log('hrefs', hrefs);
if (hrefs[0]) {
  await page.locator('.garage-list__link').first().click();
  await page.waitForTimeout(500);
  console.log('after-click', page.url(), await page.locator('[data-garage-state]').getAttribute('data-garage-state'));
}

const scripts = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map((e) => e.name).filter((n) => n.includes('.js'));
  const hits = [];
  for (const url of urls) {
    const text = await fetch(url).then((r) => r.text()).catch(() => '');
    if (text.includes('Could not save this vehicle') || text.includes('garage-name')) {
      hits.push({
        url,
        hasBusyClear: text.includes('busy.set(false)'),
        snippet: text.includes('navigateByUrl') ? 'has navigateByUrl' : 'no navigateByUrl',
        around: (() => {
          const i = text.indexOf('garagePath');
          return i >= 0 ? text.slice(Math.max(0, i - 180), i + 220) : text.slice(text.indexOf('Could not save this vehicle') - 200, text.indexOf('Could not save this vehicle') + 80);
        })(),
      });
    }
  }
  return hits;
});
console.log(JSON.stringify(scripts, null, 2));
await browser.close();
