import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const UI = 'http://127.0.0.1:4210';
const PASSPHRASE = 'Synthetic finance test passphrase';
const OUT = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-security';
const notes = [];
const log = (line) => { notes.push(line); console.log(line); };

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: UI, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: UI, httpOnly: false, sameSite: 'Lax' },
]);
const page = await context.newPage();

async function bodyText() {
  return page.locator('body').innerText();
}

try {
  await page.goto(`${UI}/finance/vault/unlock?next=%2Fgarage%3Fv%3Dgar_RU0WdWgaCBDZ49VT1JPaIw`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#vault-passphrase', { timeout: 15000 });
  await page.fill('#vault-passphrase', PASSPHRASE);
  await page.getByRole('button', { name: /^Unlock$/ }).click();
  await page.waitForTimeout(2500);
  await page.goto(`${UI}/garage?v=gar_RU0WdWgaCBDZ49VT1JPaIw`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(800);
  const unlocked = await bodyText();
  await page.screenshot({ path: `${OUT}/strict-f-garage-vehicle.png`, fullPage: true });
  log(`VEHICLE href=${page.url()} title=${await page.title()}`);
  log(`VEHICLE name=${unlocked.includes('Strict F wagon')}`);
  log(`VEHICLE hiddenPlate=${/\bHidden\b/.test(unlocked)}`);
  log(`VEHICLE vinLabel=${/\bVIN\b/.test(unlocked)}`);
  log(`VEHICLE plateLabel=${/\bPlate\b|\bplate\b/.test(unlocked)}`);
  const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
  log(`VEHICLE garageHrefs=${JSON.stringify(hrefs.filter((h) => (h || '').includes('garage') || (h || '').includes('gar_')))}`);
  log(`VEHICLE urlHasName=${page.url().includes('wagon') || page.url().includes('Strict')}`);

  const revealPlate = page.getByRole('button', { name: /Reveal plate/i });
  const revealVin = page.getByRole('button', { name: /Reveal VIN/i });
  log(`VEHICLE revealPlateCount=${await revealPlate.count()} revealVinCount=${await revealVin.count()}`);
  if (await revealPlate.count()) {
    await revealPlate.first().click();
    await page.waitForTimeout(200);
  }
  if (await revealVin.count()) {
    await revealVin.first().click();
    await page.waitForTimeout(200);
  }
  const revealed = await bodyText();
  await page.screenshot({ path: `${OUT}/strict-f-garage-revealed.png`, fullPage: true });
  log(`REVEAL href=${page.url()} title=${await page.title()}`);
  log(`REVEAL snippet=${revealed.slice(0, 900).replace(/\s+/g, ' ')}`);

  const find = page.getByRole('button', { name: /Find|Search/i }).first();
  if (await find.count()) {
    await find.click();
    await page.waitForTimeout(300);
    const box = page.locator('input[type="search"], input[aria-label*="Search" i], [role="combobox"]').first();
    if (await box.count()) {
      await box.fill('Strict F wagon');
      await page.waitForTimeout(900);
      const searchText = await bodyText();
      await page.screenshot({ path: `${OUT}/strict-f-search-wagon.png`, fullPage: true });
      log(`FIND wagonVisible=${searchText.includes('Strict F wagon')} noMatch=${/No matches/.test(searchText)}`);
      await box.fill('OTHER OWNER MARKER');
      await page.waitForTimeout(900);
      const otherText = await bodyText();
      log(`FIND otherOwner=${otherText.includes('OTHER OWNER MARKER')}`);
    }
    await page.keyboard.press('Escape');
  }

  await page.getByRole('button', { name: /^Lock$/ }).click();
  await page.waitForTimeout(1200);
  const afterLock = await page.evaluate(() => ({
    href: location.href,
    title: document.title,
    text: document.body.innerText,
    present: localStorage.getItem('finance-vault-present'),
    local: Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])),
  }));
  await page.screenshot({ path: `${OUT}/strict-f-lock-after-reveal.png`, fullPage: true });
  log(`LOCK href=${afterLock.href} title=${afterLock.title} present=${afterLock.present}`);
  log(`LOCK nameGone=${!afterLock.text.includes('Strict F wagon')}`);
  log(`LOCK mileageGone=${!afterLock.text.includes('42,180')}`);
  log(`LOCK local=${JSON.stringify(afterLock.local)}`);
  const localBlob = JSON.stringify(afterLock.local);
  log(`LOCK localHasWagon=${/wagon|42,180|VIN|plate/i.test(localBlob)}`);

  await page.goto(`${UI}/garage?v=gar_RU0WdWgaCBDZ49VT1JPaIw`, { waitUntil: 'networkidle', timeout: 30000 });
  const lockedVehicle = await bodyText();
  await page.screenshot({ path: `${OUT}/strict-f-garage-vehicle-locked.png`, fullPage: true });
  log(`LOCKED_VEHICLE href=${page.url()} title=${await page.title()}`);
  log(`LOCKED_VEHICLE copy=${/Vault locked|Unlock to open Garage/.test(lockedVehicle)}`);
  log(`LOCKED_VEHICLE name=${lockedVehicle.includes('Strict F wagon')} mileage=${lockedVehicle.includes('42,180')}`);
  log(`LOCKED_VEHICLE text=${lockedVehicle.slice(0, 500).replace(/\s+/g, ' ')}`);
} catch (error) {
  log(`ERROR ${error && error.stack ? error.stack : error}`);
  await page.screenshot({ path: `${OUT}/strict-f-garage-lock-error.png`, fullPage: true }).catch(() => undefined);
} finally {
  writeFileSync(`${OUT}/strict-f-garage-lock.txt`, notes.join('\n') + '\n');
  await browser.close();
}
