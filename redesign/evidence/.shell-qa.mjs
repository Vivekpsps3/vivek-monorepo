import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const outDir = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence';

function overlaps(a, b) {
  if (!a || !b) return false;
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function unlockIfNeeded(page, path) {
  await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
  const unlock = page.getByRole('link', { name: 'Unlock' });
  if (await unlock.count() && await unlock.first().isVisible().catch(() => false)) {
    await unlock.first().click();
    await page.locator('#vault-passphrase').click();
    await page.locator('#vault-passphrase').pressSequentially(passphrase, { delay: 12 });
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForTimeout(9000);
    await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
  }
}

async function lastRow(page, path) {
  await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);
  return page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const workspace = document.querySelector('#workspace-content');
    const dock = document.querySelector('.phone-dock');
    const dockBox = dock.getBoundingClientRect();
    const nodes = [...(workspace || document).querySelectorAll('a, button, input, li, tr, p')];
    const visibleLast = nodes.map(el => ({ el, box: el.getBoundingClientRect() }))
      .filter(x => x.box.height >= 8 && x.box.width >= 8 && x.box.bottom > 0 && x.box.top < innerHeight)
      .sort((a, b) => b.box.bottom - a.box.bottom)[0];
    return {
      path: location.pathname,
      pad: workspace ? getComputedStyle(workspace).paddingBottom : null,
      dockTop: Math.round(dockBox.top),
      last: visibleLast ? { text: (visibleLast.el.textContent || '').trim().slice(0, 48), bottom: Math.round(visibleLast.box.bottom) } : null,
      clear: visibleLast ? visibleLast.box.bottom <= dockBox.top + 1 : null,
    };
  });
}

async function toastMeasure(page, labels) {
  const toast = page.locator('.toast').filter({ hasText: 'Saved' }).first();
  const shown = await toast.count();
  const box = shown ? await toast.boundingBox() : null;
  const overlapping = [];
  const actions = [];
  for (const label of labels) {
    const loc = page.getByRole('button', { name: label, exact: true }).or(page.getByRole('link', { name: label, exact: true }));
    const count = await loc.count();
    for (let i = 0; i < count; i += 1) {
      const item = loc.nth(i);
      if (!(await item.isVisible().catch(() => false))) continue;
      const actionBox = await item.boundingBox();
      actions.push({ label, box: actionBox });
      if (overlaps(box, actionBox)) overlapping.push(label);
    }
  }
  return { shown: shown > 0, toast: box, overlapping, actions };
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const report = {};

try {
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
    await context.addCookies([
      { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
      { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
    ]);
    const page = await context.newPage();
    await unlockIfNeeded(page, '/garage');
    await page.goto(base + '/settings/account', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Save name' }).click();
    await page.locator('.toast').filter({ hasText: 'Saved' }).waitFor({ timeout: 8000 });
    report.desktopAccount = await toastMeasure(page, ['Save name', 'Back to Hub', 'Save']);
    await page.screenshot({ path: `${outDir}/shell-toast-1280.png` });
    await page.getByRole('link', { name: 'Garage' }).first().click();
    await page.waitForTimeout(600);
    report.desktopGarage = await toastMeasure(page, ['Add vehicle', 'Update reading']);
    await page.getByRole('link', { name: 'Finance' }).first().click();
    await page.waitForTimeout(800);
    report.desktopFinance = await toastMeasure(page, ['Unlock', 'Close month', 'Add transaction']);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles' });
    await context.addCookies([
      { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
      { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
    ]);
    const page = await context.newPage();
    await unlockIfNeeded(page, '/garage');
    await unlockIfNeeded(page, '/finance');
    await page.goto(base + '/settings/account', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Save name' }).click();
    await page.locator('.toast').filter({ hasText: 'Saved' }).waitFor({ timeout: 8000 });
    report.phoneAccount = await toastMeasure(page, ['Save name', 'Back to Hub', '← Settings', 'Save']);
    await page.locator('.phone-dock').getByRole('button', { name: 'Apps', exact: true }).click();
    await page.getByRole('link', { name: 'Garage' }).first().click();
    await page.waitForTimeout(700);
    report.phoneGarage = await toastMeasure(page, ['Add vehicle', 'Update reading', 'Unlock']);
    await page.locator('.phone-dock').getByRole('button', { name: 'Apps', exact: true }).click();
    await page.getByRole('link', { name: 'Finance' }).first().click();
    await page.waitForTimeout(900);
    report.phoneFinance = await toastMeasure(page, ['Unlock', 'Close month', 'Add transaction']);

    report.lastRows = {};
    for (const [name, path] of [['hub', '/hub'], ['settings', '/settings'], ['town', '/town'], ['pixels', '/pixels'], ['finance', '/finance'], ['garage', '/garage']]) {
      report.lastRows[name] = await lastRow(page, path);
    }

    await page.goto(base + '/garage', { waitUntil: 'networkidle' });
    let state = await page.locator('[data-garage-state]').getAttribute('data-garage-state').catch(() => null);
    report.garageState = state;
    if (state === 'locked') {
      await unlockIfNeeded(page, '/garage');
      state = await page.locator('[data-garage-state]').getAttribute('data-garage-state').catch(() => null);
      report.garageState = state;
    }
    const wagon = page.locator('.garage-list__link').first();
    await wagon.waitFor({ timeout: 15000 });
    await wagon.click();
    const readingBtn = page.getByRole('button', { name: 'Update reading' }).or(page.getByRole('button', { name: 'Add reading' }));
    await readingBtn.first().waitFor({ timeout: 15000 });
    await readingBtn.first().click();
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(400);
    report.dock = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock');
      const commit = document.querySelector('.garage-commit');
      const field = document.querySelector('#garage-reading-value');
      const buttons = [...(dock?.querySelectorAll('button') || [])].map(b => {
        const box = b.getBoundingClientRect();
        return { text: b.textContent.trim(), w: Math.round(box.width), h: Math.round(box.height), y: Math.round(box.y) };
      });
      return {
        aria: dock?.getAttribute('aria-label'),
        editing: document.querySelectorAll('.phone-dock.is-editing').length,
        buttons,
        fieldMounted: !!field,
        fieldVisible: field ? field.getBoundingClientRect().height > 0 : false,
        commitPos: commit ? getComputedStyle(commit).position : null,
        formButtonsVisible: [...document.querySelectorAll('.garage-commit button')].some(b => {
          const box = b.getBoundingClientRect();
          return box.width > 8 && box.height > 8 && getComputedStyle(b).visibility !== 'hidden';
        }),
      };
    });
    await page.screenshot({ path: `${outDir}/shell-edit-dock-390.png` });

    // ui-button add-vehicle form, if present
    await page.goto(base + '/garage', { waitUntil: 'networkidle' });
    const add = page.getByRole('button', { name: 'Add vehicle' }).first();
    if (await add.count() && await add.isVisible().catch(() => false)) {
      await add.click();
      const name = page.locator('#garage-vehicle-name, input[aria-label*="Name" i], form input').first();
      if (await name.count()) {
        await name.click();
        await page.waitForTimeout(400);
        report.addVehicleDock = await page.evaluate(() => ({
          aria: document.querySelector('.phone-dock')?.getAttribute('aria-label'),
          labels: [...document.querySelectorAll('.phone-dock button')].map(b => b.textContent.trim()),
          uiButtons: document.querySelectorAll('form ui-button').length,
        }));
      }
    }
    await context.close();
  }
} catch (error) {
  report.fail = String(error && error.stack ? error.stack : error);
} finally {
  await writeFile(`${outDir}/.shell-qa.json`, JSON.stringify(report, null, 2));
  await browser.close();
}

console.log(JSON.stringify(report, null, 2));
if (report.fail) process.exit(1);
