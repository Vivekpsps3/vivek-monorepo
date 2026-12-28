import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString(), display: process.env.DISPLAY || '', steps: [] };
function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/Los_Angeles',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
await context.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
const page = await context.newPage();
page.setDefaultTimeout(20000);

async function waitSettled() {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function unlockIfNeeded() {
  let state = await waitSettled();
  note('state', { state, url: page.url(), title: await page.title() });
  if (state === 'absent') {
    await page.getByRole('link', { name: 'Set up vault' }).click();
    await page.getByRole('heading', { name: 'Create your vault' }).waitFor({ timeout: 20000 });
    await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await waitSettled();
  } else if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').waitFor({ timeout: 10000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await waitSettled();
  }
  await page.locator('a.garage-list__link, #garage-vehicle-name, [data-garage-add]').first().waitFor({ timeout: 20000 }).catch(() => {});
  return state;
}

try {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  const state = await unlockIfNeeded();
  await page.waitForTimeout(400);
  const body = (await page.locator('main.garage').innerText()).replace(/\n{3,}/g, '\n\n');
  const links = await page.locator('a.garage-list__link').evaluateAll((els) =>
    els.map((el) => ({
      href: el.getAttribute('href'),
      name: (el.querySelector('.garage-list__name')?.textContent || '').trim(),
      meta: (el.querySelector('.garage-list__meta')?.textContent || '').trim(),
    })),
  );
  report.inventory = {
    state,
    url: page.url(),
    title: await page.title(),
    heading: await page.locator('#garage-vehicle-name').innerText().catch(() => null),
    links,
    viewArchived: await page.getByRole('button', { name: 'View archived' }).count(),
    addVehicle: await page.getByRole('button', { name: 'Add vehicle' }).count(),
    body: body.slice(0, 6000),
    iso: [...new Set((body.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || []))],
    facts: await page.locator('.garage-facts').innerText().catch(() => null),
  };
  await page.screenshot({ path: `${out}/strict-e-start-1280.png`, fullPage: false });
  note('inventory', report.inventory);

  if (report.inventory.viewArchived) {
    await page.getByRole('button', { name: 'View archived' }).first().click();
    await page.waitForTimeout(300);
    report.archivedLinks = await page.locator('a.garage-list__link').evaluateAll((els) =>
      els.map((el) => ({
        href: el.getAttribute('href'),
        name: (el.querySelector('.garage-list__name')?.textContent || '').trim(),
        meta: (el.querySelector('.garage-list__meta')?.textContent || '').trim(),
      })),
    );
    await page.screenshot({ path: `${out}/strict-e-start-archived-1280.png`, fullPage: false });
    note('archived', { links: report.archivedLinks });
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
  await page.screenshot({ path: `${out}/strict-e-inventory-crash.png`, fullPage: false }).catch(() => {});
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-e-inventory.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-e-inventory.json`);
}
