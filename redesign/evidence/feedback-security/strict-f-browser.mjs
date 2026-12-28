import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const UI = 'http://127.0.0.1:4210';
const API = 'http://127.0.0.1:8000';
const PASSPHRASE = 'Synthetic finance test passphrase';
const OUT = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-security';
const notes = [];
const log = (line) => {
  notes.push(line);
  console.log(line);
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: UI, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: UI, httpOnly: false, sameSite: 'Lax' },
]);
const page = await context.newPage();
const creds = [];
page.on('response', async (res) => {
  const url = res.url();
  if (url.includes('/api/auth/passwordless/credentials')) {
    let body = '';
    try { body = await res.text(); } catch { body = ''; }
    creds.push({ url, status: res.status(), body });
  }
});

async function storageDump() {
  return page.evaluate(async () => {
    const local = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      local[key] = localStorage.getItem(key);
    }
    const cookies = document.cookie;
    let dek = null;
    try {
      dek = await new Promise((resolve, reject) => {
        const req = indexedDB.open('finance-vault');
        req.onerror = () => resolve({ error: String(req.error) });
        req.onsuccess = () => {
          const db = req.result;
          if (![...db.objectStoreNames].includes('keys')) {
            db.close();
            resolve({ missingStore: true, stores: [...db.objectStoreNames] });
            return;
          }
          const tx = db.transaction('keys', 'readonly');
          const get = tx.objectStore('keys').get('dek');
          get.onsuccess = () => {
            const row = get.result;
            db.close();
            resolve(row ? { present: true, userId: row.userId ?? row.owner ?? null, keys: Object.keys(row) } : { present: false });
          };
          get.onerror = () => { db.close(); resolve({ error: String(get.error) }); };
        };
      });
    } catch (error) {
      dek = { error: String(error) };
    }
    return { href: location.href, title: document.title, local, cookies, dek, text: document.body?.innerText?.slice(0, 2500) ?? '' };
  });
}

try {
  await page.goto(`${UI}/hub`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.screenshot({ path: `${OUT}/strict-f-hub-before-unlock.png`, fullPage: true });
  const before = await storageDump();
  log(`HUB_BEFORE href=${before.href} title=${before.title}`);
  log(`HUB_BEFORE cookies=${before.cookies}`);
  log(`HUB_BEFORE vaultPresent=${before.local['finance-vault-present'] ?? '(absent)'}`);
  log(`HUB_BEFORE dek=${JSON.stringify(before.dek)}`);
  log(`HUB_BEFORE lockedCopy=${/Finance is locked|Unlock to see net worth|Unlock your vault/.test(before.text)}`);

  const unlockLink = page.getByRole('link', { name: /Unlock/i }).first();
  if (await unlockLink.count()) {
    await unlockLink.click();
  } else {
    await page.goto(`${UI}/finance/vault/unlock?next=%2Fgarage`, { waitUntil: 'networkidle', timeout: 30000 });
  }
  await page.waitForSelector('#vault-passphrase', { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/strict-f-unlock.png`, fullPage: true });
  const unlockCopy = await page.locator('body').innerText();
  log(`UNLOCK_COPY sessionStillOpen=${unlockCopy.includes('This session is still open')}`);
  log(`UNLOCK_COPY noNewSession=${unlockCopy.includes('It does not start a new session')}`);
  await page.fill('#vault-passphrase', PASSPHRASE);
  await page.getByRole('button', { name: /^Unlock$/ }).click();
  await page.waitForTimeout(2500);
  await page.waitForLoadState('networkidle').catch(() => undefined);
  const afterUnlock = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-after-unlock.png`, fullPage: true });
  log(`AFTER_UNLOCK href=${afterUnlock.href} title=${afterUnlock.title}`);
  log(`AFTER_UNLOCK vaultPresent=${afterUnlock.local['finance-vault-present'] ?? '(absent)'}`);
  log(`AFTER_UNLOCK dek=${JSON.stringify(afterUnlock.dek)}`);
  log(`AFTER_UNLOCK toast=${/Couldn't finish a security upgrade/.test(afterUnlock.text)}`);
  log(`CREDS ${JSON.stringify(creds)}`);

  await page.goto(`${UI}/garage`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);
  const garage = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-garage.png`, fullPage: true });
  const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
  log(`GARAGE href=${garage.href} title=${garage.title}`);
  log(`GARAGE hrefs=${JSON.stringify(hrefs.filter((h) => h && h.includes('garage')))}`);
  log(`GARAGE textHasVin=${/VIN|plate|Synthetic wagon|SYNTH/i.test(garage.text)}`);
  log(`GARAGE emptyOrReady=${garage.text.slice(0, 500).replace(/\s+/g, ' ')}`);

  await page.goto(`${UI}/garage?v=BlueHatch`, { waitUntil: 'networkidle', timeout: 30000 });
  const bad = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-garage-bad-id.png`, fullPage: true });
  log(`GARAGE_BAD href=${bad.href} title=${bad.title}`);
  log(`GARAGE_BAD unavailable=${/unavailable|not here|Entry unavailable/i.test(bad.text)}`);
  log(`GARAGE_BAD secrets=${/VIN|plate|Synthetic wagon|SYNTHVIN|SYN-E-PLATE/i.test(bad.text)}`);

  await page.goto(`${UI}/garage?vin=SYNTHVIN000000001`, { waitUntil: 'networkidle', timeout: 30000 });
  const vinq = await storageDump();
  log(`GARAGE_VINQ href=${vinq.href} title=${vinq.title} unavailable=${/unavailable/i.test(vinq.text)} secrets=${/SYNTHVIN000000001/.test(vinq.text)}`);

  await page.goto(`${UI}/finance`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);
  const finance = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-finance-unlocked.png`, fullPage: true });
  log(`FINANCE href=${finance.href} title=${finance.title}`);
  log(`FINANCE locked=${/Finance is locked/.test(finance.text)}`);
  log(`FINANCE snippet=${finance.text.slice(0, 400).replace(/\s+/g, ' ')}`);

  const find = page.getByRole('button', { name: /Find|Search/i }).first();
  if (await find.count()) {
    await find.click();
    await page.waitForTimeout(400);
    const box = page.locator('input[type="search"], input[aria-label*="Search" i], input[placeholder*="Search" i]').first();
    if (await box.count()) {
      await box.fill('Synthetic journey');
      await page.waitForTimeout(800);
      const searchText = await page.locator('body').innerText();
      log(`SEARCH_OPEN journey=${/Synthetic journey/.test(searchText)} otherOwner=${/OTHER OWNER MARKER/.test(searchText)}`);
      await page.screenshot({ path: `${OUT}/strict-f-search-unlocked.png`, fullPage: true });
    } else {
      log('SEARCH_OPEN no input');
    }
    await page.keyboard.press('Escape');
  } else {
    log('SEARCH_OPEN no find button');
  }

  const lockBtn = page.getByRole('button', { name: /^Lock$/ }).first();
  if (await lockBtn.count()) {
    await lockBtn.click();
  } else {
    const menu = page.getByRole('button', { name: /Account|Menu|You|Synthetic/i }).first();
    if (await menu.count()) await menu.click();
    const lock2 = page.getByRole('button', { name: /Lock/i }).first();
    if (await lock2.count()) await lock2.click();
    else log('LOCK button not found');
  }
  await page.waitForTimeout(1500);
  const locked = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-after-lock.png`, fullPage: true });
  log(`AFTER_LOCK href=${locked.href} title=${locked.title}`);
  log(`AFTER_LOCK vaultPresent=${locked.local['finance-vault-present'] ?? '(absent)'}`);
  log(`AFTER_LOCK dek=${JSON.stringify(locked.dek)}`);
  log(`AFTER_LOCK cookies=${locked.cookies}`);
  log(`AFTER_LOCK localKeys=${JSON.stringify(Object.keys(locked.local))}`);
  log(`AFTER_LOCK financePlain=${/net worth|Synthetic journey|transaction/i.test(locked.text)}`);
  log(`AFTER_LOCK snippet=${locked.text.slice(0, 500).replace(/\s+/g, ' ')}`);

  await page.goto(`${UI}/garage`, { waitUntil: 'networkidle', timeout: 30000 });
  const garageLocked = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-garage-locked.png`, fullPage: true });
  log(`GARAGE_LOCKED href=${garageLocked.href} title=${garageLocked.title}`);
  log(`GARAGE_LOCKED lockedCopy=${/Vault locked|Unlock to open Garage|Finance is locked/.test(garageLocked.text)}`);
  log(`GARAGE_LOCKED secrets=${/VIN|plate|Synthetic wagon|SYNTH/i.test(garageLocked.text)}`);

  await page.goto(`${UI}/town/clinic`, { waitUntil: 'networkidle', timeout: 30000 });
  const clinic = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-clinic-locked.png`, fullPage: true });
  log(`CLINIC_LOCKED href=${clinic.href} lockedCopy=${/locked|Unlock/.test(clinic.text)}`);
  log(`CLINIC_LOCKED snippet=${clinic.text.slice(0, 400).replace(/\s+/g, ' ')}`);

  await page.goto(`${UI}/hub`, { waitUntil: 'networkidle', timeout: 30000 });
  const hubLocked = await storageDump();
  await page.screenshot({ path: `${OUT}/strict-f-hub-locked.png`, fullPage: true });
  log(`HUB_LOCKED href=${hubLocked.href} lockedCopy=${/Finance is locked|Unlock to see net worth/.test(hubLocked.text)}`);
  log(`HUB_LOCKED vaultPresent=${hubLocked.local['finance-vault-present'] ?? '(absent)'}`);

  const cookieMeta = await context.cookies();
  log(`COOKIES ${JSON.stringify(cookieMeta.map((c) => ({ name: c.name, httpOnly: c.httpOnly, value: c.name === 'finance_session' ? '(session)' : c.value })))}`);

  const csp8000 = await context.request.get(`${API}/garage`);
  log(`CSP8000 ${csp8000.headers()['content-security-policy'] || '(none)'}`);
  const csp4210 = await context.request.get(`${UI}/garage`);
  log(`CSP4210 ${csp4210.headers()['content-security-policy'] || '(none)'}`);
} catch (error) {
  log(`ERROR ${error && error.stack ? error.stack : error}`);
  await page.screenshot({ path: `${OUT}/strict-f-error.png`, fullPage: true }).catch(() => undefined);
} finally {
  writeFileSync(`${OUT}/strict-f-browser.txt`, notes.join('\n') + '\n');
  await browser.close();
}
