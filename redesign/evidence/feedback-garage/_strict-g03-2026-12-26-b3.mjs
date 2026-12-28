import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString(), steps: [], rows: {}, dialogs: [] };
function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });

async function newPage(viewport) {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    isMobile: viewport.width <= 430,
    hasTouch: viewport.width <= 430,
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  const page = await context.newPage();
  page.on('dialog', async (dialog) => {
    report.dialogs.push({ type: dialog.type(), message: dialog.message() });
    note('dialog', { message: dialog.message() });
    await dialog.accept();
  });
  return { context, page };
}

async function waitSettled(page) {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
}

async function unlockIfNeeded(page) {
  await waitSettled(page);
  const state = await page.locator('[data-garage-state]').getAttribute('data-garage-state');
  if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled(page);
  }
}

async function openNamed(page, name) {
  await unlockIfNeeded(page);
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count() && (await heading.innerText()).trim() === name) return;
  const link = page.locator('.garage-list__link', { hasText: name }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
    return;
  }
  if (await page.getByRole('button', { name: 'View archived' }).count()) {
    await page.getByRole('button', { name: 'View archived' }).click();
    await page.waitForTimeout(200);
    await page.locator('.garage-list__link', { hasText: name }).first().click();
    await waitSettled(page);
  }
}

async function shot(page, name) {
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url() });
}

try {
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);

    await page.getByRole('button', { name: 'Add reminder' }).click();
    await page.locator('#garage-reminder-name').fill('Oil change');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('37000');
    await page.waitForTimeout(300);
    await page.locator('form[data-editing="reminder"] .garage-notice').scrollIntoViewIfNeeded();
    report.rows.reminderPreviewVisible = await page.locator('form[data-editing="reminder"]').innerText();
    await shot(page, 'strict-b-reminder-preview-visible-1280');
    await page.locator('form[data-editing="reminder"] [data-edit-cancel]').click();
    await page.waitForTimeout(300);

    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('42180');
    await page.locator('.garage-visit-tasks input[type="checkbox"]').first().check();
    await page.waitForTimeout(300);
    await page.locator('form[data-editing="visit"] .garage-notice').scrollIntoViewIfNeeded();
    report.rows.visitPreviewVisible = await page.locator('form[data-editing="visit"]').innerText();
    await shot(page, 'strict-b-visit-preview-visible-1280');
    await page.locator('form[data-editing="visit"] [data-edit-cancel]').click();
    await page.waitForTimeout(300);

    // Archive hatch from overview, then restore from archived details, capture top of page.
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(200);
    report.rows.archivePreviewNoDate = {
      text: await page.locator('.garage-archive').innerText(),
      dateInputs: await page.locator('.garage-archive input').count(),
    };
    await shot(page, 'strict-b-archive-nodate-1280');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    report.rows.archivedTop = await page.locator('main.garage').innerText();
    await shot(page, 'strict-b-archived-top-1280');

    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    report.rows.restoredTop = {
      url: page.url(),
      body: await page.locator('main.garage').innerText(),
      unreadableClaim: (await page.locator('main.garage').innerText()).includes('Unreadable books were kept'),
      vehicleIndex: await page.locator('.garage-index').innerText().catch(() => ''),
      listCount: await page.locator('.garage-list__link').count(),
    };
    await shot(page, 'strict-b-restored-top-1280');
    note('restoredTop', report.rows.restoredTop);

    // Last active vehicle: archive wagon and hatch, inspect empty active register.
    await page.goto(`${base}/garage?v=${new URL(page.url()).searchParams.get('v') || ''}`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    await openNamed(page, wagonName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(800);
    await openNamed(page, hatchName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    if (await page.getByRole('button', { name: 'Archive vehicle' }).count()) {
      await page.getByRole('button', { name: 'Archive vehicle' }).click();
      await page.getByRole('button', { name: 'Confirm archive' }).click();
      await page.waitForTimeout(800);
    }
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    report.rows.lastActiveEmpty = {
      body: await page.locator('main.garage').innerText(),
      viewArchived: await page.getByRole('button', { name: 'View archived' }).count(),
      addVehicle: await page.getByRole('button', { name: 'Add vehicle' }).count(),
    };
    await shot(page, 'strict-b-no-active-1280');
    note('lastActiveEmpty', report.rows.lastActiveEmpty);

    // Restore both vehicles so the fixture is usable.
    if (await page.getByRole('button', { name: 'View archived' }).count()) {
      await page.getByRole('button', { name: 'View archived' }).click();
    }
    await openNamed(page, wagonName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    if (await page.getByRole('button', { name: 'Restore vehicle' }).count()) {
      await page.getByRole('button', { name: 'Restore vehicle' }).click();
      await page.getByRole('button', { name: 'Confirm restore' }).click();
      await page.waitForTimeout(800);
    }
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    await openNamed(page, hatchName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    if (await page.getByRole('button', { name: 'Restore vehicle' }).count()) {
      await page.getByRole('button', { name: 'Restore vehicle' }).click();
      await page.getByRole('button', { name: 'Confirm restore' }).click();
      await page.waitForTimeout(800);
    }
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.fixtureAfterRestore = await page.locator('main.garage').innerText();
    await shot(page, 'strict-b-fixture-restored-1280');
    await context.close();
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-b-g03-run3.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE run3');
}
