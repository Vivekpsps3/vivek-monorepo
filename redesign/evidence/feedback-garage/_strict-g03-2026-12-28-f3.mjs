import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';

const require = createRequire('/home/vivek/Deployments/vivek-visual-redesign/package.json');
const { chromium } = require('playwright');

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const wagonName = 'Strict F wagon';
const hatchName = 'Strict F hatch';

const report = { startedAt: new Date().toISOString(), rows: {}, defects: [], dialogs: [] };
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.setDefaultTimeout(15000);
page.on('dialog', async (dialog) => {
  report.dialogs.push({ type: dialog.type(), message: dialog.message() });
  await dialog.accept();
});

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
  if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled();
  }
}

async function shot(name) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
}

async function openNamed(name) {
  await unlockIfNeeded();
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count() && (await heading.innerText()).trim() === name) return;
  const link = page.locator('a.garage-list__link', { hasText: name }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled();
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
}

try {
  await page.goto(`${base}/garage?v=gar_MVpt5u_7wenwP7ADmob31w`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded();
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  report.rows.hatchDirect = {
    url: page.url(),
    heading: (await page.locator('#garage-vehicle-name').innerText()).trim(),
    odometer: await page.locator('.garage-odometer').innerText(),
    facts: await page.locator('.garage-facts').innerText(),
    title: await page.title(),
  };
  await shot('strict-f-end-hatch-recapture-1280');

  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded();
  await openNamed(wagonName);
  await page.getByRole('button', { name: 'Record meter replacement' }).click();
  await page.locator('#garage-replace-opening').waitFor();
  await page.locator('#garage-replace-date').fill('2026-12-20');
  await page.locator('#garage-replace-opening').fill('10');
  await page.locator('form [data-edit-commit]').filter({ hasText: 'Save replacement' }).click();
  await page.waitForTimeout(900);
  await waitSettled();
  await page.getByRole('button', { name: 'Archive vehicle' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Confirm archive' }).click();
  await page.waitForTimeout(900);
  await waitSettled();
  await page.locator('.garage-odometer').scrollIntoViewIfNeeded();
  report.rows.archivedGap = {
    odometer: await page.locator('.garage-odometer').innerText(),
    addClosing: await page.getByRole('button', { name: 'Add closing reading' }).count(),
    reverse: await page.getByRole('button', { name: 'Reverse replacement' }).count(),
    update: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
    log: await page.getByRole('button', { name: 'Log service' }).count(),
    replace: await page.getByRole('button', { name: 'Record meter replacement' }).count(),
    edit: await page.getByRole('button', { name: 'Edit' }).count(),
    body: (await page.locator('main.garage').innerText()).slice(0, 2500),
  };
  await shot('strict-f-archived-gap-actions-1280');

  if (report.rows.archivedGap.reverse) {
    await page.getByRole('button', { name: 'Reverse replacement' }).click();
    await page.waitForTimeout(900);
    await waitSettled();
    report.rows.archivedReverseAttempt = {
      odometer: await page.locator('.garage-odometer').innerText(),
      stillGap: /Meter replaced/.test(await page.locator('.garage-odometer').innerText()),
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
    };
    await shot('strict-f-archived-reverse-attempt-1280');
  }

  if (report.rows.archivedGap.addClosing && report.rows.archivedReverseAttempt?.stillGap !== false) {
    const addClosing = page.getByRole('button', { name: 'Add closing reading' });
    if (await addClosing.count()) {
      await addClosing.click();
      await page.waitForTimeout(300);
      report.rows.archivedClosingEditor = {
        editor: await page.locator('#garage-reading-value').count(),
        formText: await page.locator('form[data-editing="reading"]').innerText().catch(() => ''),
      };
      await shot('strict-f-archived-closing-editor-1280');
      const cancel = page.locator('form [data-edit-cancel]').first();
      if (await cancel.count()) await cancel.click();
      await page.waitForTimeout(300);
    }
  }

  const restore = page.getByRole('button', { name: 'Restore vehicle' });
  if (await restore.count()) {
    await restore.click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled();
  }
  const reverse = page.getByRole('button', { name: 'Reverse replacement' });
  if (await reverse.count()) {
    await reverse.click();
    await page.waitForTimeout(900);
    await waitSettled();
  }
  report.rows.wagonRestored = {
    heading: (await page.locator('#garage-vehicle-name').innerText()).trim(),
    odometer: await page.locator('.garage-odometer').innerText(),
    archivedNotice: await page.locator('.garage-notice').allInnerTexts(),
  };
  await shot('strict-f-wagon-after-gap-cleanup-1280');

  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded();
  report.rows.endRegister = {
    body: await page.locator('main.garage').innerText(),
    links: await page.locator('a.garage-list__link').evaluateAll((els) =>
      els.map((el) => ({
        href: el.getAttribute('href'),
        name: (el.querySelector('.garage-list__name')?.textContent || '').trim(),
        meta: (el.querySelector('.garage-list__meta')?.textContent || '').trim(),
      })),
    ),
  };
  await shot('strict-f-final-cleanup-1280');
} catch (error) {
  report.crash = { message: error.message, stack: error.stack };
} finally {
  report.endedAt = new Date().toISOString();
  await writeFile(`${out}/strict-f-g03-run3.json`, JSON.stringify(report, null, 2));
  await browser.close();
}

console.log(JSON.stringify(report, null, 2));
if (report.crash) process.exitCode = 1;
