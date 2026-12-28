import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const probeName = 'Strict G03 delete probe';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  display: process.env.DISPLAY || '',
  dialogs: [],
  steps: [],
  rows: {},
  defects: [],
};

function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

function fail(id, detail) {
  report.defects.push({ id, detail });
  note('defect', { id, detail });
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });

function cookies() {
  return [
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ];
}

async function newPage(viewport, theme = 'light') {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    colorScheme: theme === 'dark' ? 'dark' : 'light',
    isMobile: viewport.width <= 430,
    hasTouch: viewport.width <= 430,
  });
  await context.addCookies(cookies());
  await context.addInitScript((choice) => {
    localStorage.setItem('suite-theme', choice);
  }, theme);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => note('pageerror', { message: error.message }));
  page.on('dialog', async (dialog) => {
    const entry = { type: dialog.type(), message: dialog.message() };
    report.dialogs.push(entry);
    note('dialog', entry);
    if (dialog.message() === 'Remove this reading?') {
      await dialog.dismiss();
      return;
    }
    await dialog.accept();
  });
  return { context, page };
}

async function overlayState(page) {
  return page.evaluate(() => {
    const overlay = document.querySelector('vite-error-overlay, .vite-error-overlay');
    const text = overlay ? (overlay.shadowRoot?.textContent || overlay.textContent || '') : '';
    return { present: !!overlay, text: text.replace(/\s+/g, ' ').trim().slice(0, 400) };
  });
}

async function waitSettled(page, timeout = 30000) {
  const overlay = await overlayState(page);
  if (overlay.present) {
    note('vite-overlay', overlay);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await page.locator('[data-garage-state]').waitFor({ timeout });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function waitForListOrVehicle(page) {
  await page.locator('a.garage-list__link, #garage-vehicle-name, [data-garage-add], h2').first().waitFor({ timeout: 20000 });
}

async function shot(page, name) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url(), title: await page.title() });
}

async function unlockIfNeeded(page) {
  let state = await waitSettled(page);
  if (state === 'absent') {
    await page.getByRole('link', { name: 'Set up vault' }).click();
    await page.getByRole('heading', { name: 'Create your vault' }).waitFor({ timeout: 20000 });
    await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await waitSettled(page);
  } else if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').waitFor({ timeout: 10000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await waitSettled(page);
  }
  await waitForListOrVehicle(page);
  return state;
}

async function garageBody(page) {
  return (await page.locator('main.garage').innerText()).replace(/\n{3,}/g, '\n\n');
}

function isoDates(text) {
  return [...new Set((text.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || []))];
}

function civilDates(text) {
  return [...new Set((text.match(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]{2} \d{1,2}(?:, \d{4})?\b/g) || []))];
}

async function dateFieldAudit(page) {
  return page.evaluate(() => {
    const fields = [...document.querySelectorAll('main.garage input[type="date"]')];
    return fields.map((input) => {
      const field = input.closest('ui-field') || input.parentElement;
      const hint = field?.querySelector('.ui-field__hint')?.textContent?.trim() || '';
      const label = field?.querySelector('label')?.textContent?.replace(/\s+/g, ' ').trim() || '';
      return {
        id: input.id,
        label,
        value: input.value,
        hint,
        hintIsCivil: /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]{2} \d{1,2}/.test(hint),
        hintIsIso: /\b20\d{2}-\d{2}-\d{2}\b/.test(hint),
      };
    });
  });
}

async function dateAudit(page) {
  const body = await garageBody(page);
  return {
    iso: isoDates(body),
    civil: civilDates(body),
    odometerDate: (await page.locator('.garage-odometer__date').innerText().catch(() => '')).trim(),
    readingDates: await page.locator('.garage-readings .garage-list__meta').allInnerTexts().catch(() => []),
    sourceReadings: await page.locator('.garage-schedule .garage-list__meta').allInnerTexts().catch(() => []),
    latestVisit: await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts().catch(() => []),
    archivedNotice: await page.locator('.garage-notice').allInnerTexts().catch(() => []),
    schedule: await page.locator('.garage-schedule').innerText().catch(() => ''),
    history: await page.locator('.garage-history').innerText().catch(() => ''),
    historyTitles: await page.locator('.garage-history .garage-reading__value').allInnerTexts().catch(() => []),
    dateFields: await dateFieldAudit(page),
    bodySample: body.slice(0, 3500),
  };
}

async function visibleSave(page, label) {
  const formBtn = page.locator('form [data-edit-commit]').filter({ hasText: label }).first();
  if (await formBtn.isVisible().catch(() => false)) {
    await formBtn.click();
    return 'form';
  }
  const anyForm = page.locator('form [data-edit-commit]').first();
  if (await anyForm.isVisible().catch(() => false)) {
    await anyForm.click();
    return 'form-any';
  }
  const dock = page.locator('.phone-dock__commit, [aria-label="Editing"] button').filter({ hasText: label }).first();
  if (await dock.isVisible().catch(() => false)) {
    await dock.click();
    return 'dock';
  }
  const named = page.getByRole('button', { name: label }).first();
  if (await named.isVisible().catch(() => false)) {
    await named.click();
    return 'named';
  }
  throw new Error(`No visible save control for ${label}`);
}

async function visibleCancel(page) {
  const formBtn = page.locator('form [data-edit-cancel]').first();
  if (await formBtn.isVisible().catch(() => false)) {
    await formBtn.click();
    return;
  }
  const dock = page.locator('.phone-dock button, [aria-label="Editing"] button').filter({ hasText: 'Cancel' }).first();
  if (await dock.isVisible().catch(() => false)) await dock.click();
}

async function clickViewArchived(page) {
  const buttons = page.getByRole('button', { name: 'View archived' });
  const count = await buttons.count();
  if (!count) throw new Error('View archived missing');
  await buttons.first().click();
  await page.waitForTimeout(250);
  await page.locator('a.garage-list__link').first().waitFor({ timeout: 10000 }).catch(() => {});
  return count;
}

async function listLinks(page) {
  return page.locator('a.garage-list__link').evaluateAll((els) =>
    els.map((el) => ({
      href: el.getAttribute('href'),
      name: (el.querySelector('.garage-list__name')?.textContent || '').trim(),
      meta: (el.querySelector('.garage-list__meta')?.textContent || '').trim(),
    })),
  );
}

async function openNamed(page, name) {
  await unlockIfNeeded(page);
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count()) {
    const current = (await heading.innerText()).trim();
    if (current === name) return current;
  }
  const link = page.locator('a.garage-list__link', { hasText: name }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  } else {
    const viewArchived = page.getByRole('button', { name: 'View archived' });
    if (await viewArchived.count()) {
      await viewArchived.first().click();
      await page.waitForTimeout(250);
      const archived = page.locator('a.garage-list__link', { hasText: name }).first();
      if (await archived.count()) {
        await archived.click();
        await waitSettled(page);
      }
    }
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return (await page.locator('#garage-vehicle-name').innerText()).trim();
}

async function addVehicleIfMissing(page, name, extras = {}) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  const body = await garageBody(page);
  if (body.includes(name)) return false;
  const add = page.locator('[data-garage-add]').first();
  if (await add.count()) await add.click();
  else await page.getByRole('button', { name: 'Add vehicle' }).first().click();
  await page.locator('#garage-name').waitFor({ timeout: 10000 });
  await page.locator('#garage-name').fill(name);
  await page.locator('#garage-unit').selectOption(extras.unit || 'mi');
  await page.locator('#garage-currency').fill(extras.currency || 'USD');
  await page.locator('#garage-zone').fill(extras.zone || 'America/Los_Angeles');
  if (extras.acquiredOn) {
    const details = page.getByRole('button', { name: /Vehicle details|Hide vehicle details/ });
    if (await details.count()) await details.click();
    await page.locator('#garage-acquired').waitFor({ timeout: 5000 });
    await page.locator('#garage-acquired').fill(extras.acquiredOn);
  }
  const acquiredHint = extras.acquiredOn
    ? await page.locator('#garage-acquired').evaluate((el) => el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || '')
    : null;
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForTimeout(900);
  await waitSettled(page);
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return { created: true, acquiredHint, url: page.url() };
}

async function fillReading(page, { date, value, unit }) {
  if (date) await page.locator('#garage-reading-date').fill(date);
  if (value != null) await page.locator('#garage-reading-value').fill(String(value));
  if (unit && (await page.locator('#garage-reading-unit').count())) {
    await page.locator('#garage-reading-unit').selectOption(unit);
  }
}

async function saveReading(page) {
  await visibleSave(page, 'Save reading');
  await page.waitForTimeout(700);
}

async function addReading(page, spec) {
  const add = page.getByRole('button', { name: /Update reading|Add reading/ }).first();
  await add.click();
  await page.locator('#garage-reading-value').waitFor();
  const formContext = {
    last: await page.locator('#garage-last-reading').innerText().catch(() => ''),
    today: await page.locator('form[data-editing="reading"] .garage-help').allInnerTexts(),
    dateHint: await page.locator('#garage-reading-date').evaluate((el) => el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || ''),
    dateValue: await page.locator('#garage-reading-date').inputValue(),
  };
  await fillReading(page, spec);
  await page.waitForTimeout(150);
  formContext.dateHintAfter = await page.locator('#garage-reading-date').evaluate((el) => el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || '');
  await saveReading(page);
  if (await page.locator('#garage-reading-value').count()) {
    formContext.error = await page.locator('.garage-error, [role="alert"], .ui-field__error').allInnerTexts();
    formContext.stillOpen = true;
  }
  return formContext;
}

async function addTireRotation(page) {
  await page.getByRole('button', { name: 'Add reminder' }).click();
  await page.locator('#garage-reminder-name').waitFor();
  await page.locator('#garage-reminder-name').fill('Tire rotation');
  await page.locator('#garage-reminder-repeat').selectOption('repeat');
  await page.locator('#garage-reminder-months').fill('6');
  await page.locator('#garage-reminder-distance').fill('5000');
  await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
  await page.locator('#garage-reminder-baseline-value').fill('37000');
  await page.waitForTimeout(250);
  const preview = {
    formText: await page.locator('form[data-editing="reminder"]').innerText(),
    dateFields: await dateFieldAudit(page),
    iso: isoDates(await page.locator('form[data-editing="reminder"]').innerText()),
  };
  await visibleSave(page, 'Save reminder');
  await page.waitForTimeout(800);
  return preview;
}

async function restoreIfArchived(page, name) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  try {
    await openNamed(page, name);
  } catch {
    return 'missing';
  }
  const restore = page.getByRole('button', { name: 'Restore vehicle' });
  if (!(await restore.count())) return 'already-active';
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await restore.click();
  await page.waitForTimeout(250);
  const confirm = page.getByRole('button', { name: 'Confirm restore' });
  if (await confirm.count()) await confirm.click();
  await page.waitForTimeout(800);
  await waitSettled(page);
  return 'restored';
}

async function measureReadings(page) {
  return page.evaluate(() => {
    const dockEl = [...document.querySelectorAll('nav, footer, [role="navigation"], .phone-dock')].find((el) => {
      const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
      return /Hub/.test(label) && /Sections/.test(label);
    }) || document.querySelector('.phone-dock');
    const rows = [...document.querySelectorAll('.garage-readings .garage-reading')];
    const last = rows.at(-1) || null;
    const buttons = last ? [...last.querySelectorAll('ui-button, button')] : [];
    const edit = buttons.find((el) => (el.textContent || '').trim() === 'Edit') || null;
    const remove = buttons.find((el) => (el.textContent || '').trim() === 'Remove') || null;
    const showAll = [...document.querySelectorAll('ui-button, button')].find((el) => /Show all/.test(el.textContent || ''));
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cx = r.left + Math.min(r.width / 2, Math.max(r.width - 1, 1));
      const cy = r.top + Math.min(r.height / 2, Math.max(r.height - 1, 1));
      const hit = (r.width > 0 && r.height > 0) ? document.elementFromPoint(cx, cy) : null;
      const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
      return {
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120),
        top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2),
        left: +r.left.toFixed(2), right: +r.right.toFixed(2),
        width: +r.width.toFixed(2), height: +r.height.toFixed(2),
        fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
        covered,
        hitTag: hit ? hit.tagName : null,
        hitText: hit ? (hit.innerText || hit.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
      };
    };
    const dock = box(dockEl);
    const lastRow = box(last);
    const editBox = box(edit);
    const removeBox = box(remove);
    const showAllBox = box(showAll);
    const clears = (item) => item && dock ? item.bottom <= dock.top + 0.5 : null;
    return {
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
      readingCount: rows.length,
      readingValues: rows.map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
      readingDates: rows.map((row) => (row.querySelector('.garage-list__meta')?.textContent || '').trim()),
      odometerDate: (document.querySelector('.garage-odometer__date')?.textContent || '').trim(),
      showAllText: showAll ? (showAll.textContent || '').replace(/\s+/g, ' ').trim() : null,
      dock, lastRow, edit: editBox, remove: removeBox, showAll: showAllBox,
      lastRowClearsDock: clears(lastRow),
      editClearsDock: clears(editBox),
      removeClearsDock: clears(removeBox),
      showAllClearsDock: clears(showAllBox),
    };
  });
}

try {
  // ---------- Seed fixture ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    const state = await unlockIfNeeded(page);
    report.rows.unlock = { state, url: page.url(), title: await page.title(), body: await garageBody(page) };
    await shot(page, 'strict-d-empty-or-register-1280');

    report.rows.wagonCreated = await addVehicleIfMissing(page, wagonName, { acquiredOn: '2024-06-15' });
    await shot(page, 'strict-d-wagon-created-1280');
    report.rows.wagonAcquiredFacts = await page.locator('.garage-facts').innerText().catch(() => '');

    const wagonReadings = [];
    if (!(await page.locator('.garage-readings .garage-reading').count())) {
      wagonReadings.push(await addReading(page, { date: '2026-09-01', value: '12450', unit: 'mi' }));
      wagonReadings.push(await addReading(page, { date: '2026-12-12', value: '12452', unit: 'mi' }));
      wagonReadings.push(await addReading(page, { date: '2026-12-26', value: '12453', unit: 'mi' }));
    }
    report.rows.wagonReadingsSeed = wagonReadings;
    if (!(await page.locator('.garage-schedule .garage-reading__value').count())) {
      report.rows.wagonReminderPreview = await addTireRotation(page);
    }
    await shot(page, 'strict-d-wagon-seeded-1280');

    report.rows.hatchCreated = await addVehicleIfMissing(page, hatchName);
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await openNamed(page, hatchName);
    const hatchReadings = [];
    if (!(await page.locator('.garage-readings .garage-reading').count())) {
      hatchReadings.push(await addReading(page, { date: '2026-08-31', value: '1', unit: 'mi' }));
      hatchReadings.push(await addReading(page, { date: '2026-09-01', value: '1.610', unit: 'km' }));
      hatchReadings.push(await addReading(page, { date: '2026-12-12', value: '37000', unit: 'mi' }));
      hatchReadings.push(await addReading(page, { date: '2026-12-12', value: '42180', unit: 'mi' }));
    }
    report.rows.hatchReadingsSeed = hatchReadings;
    if (!(await page.locator('.garage-schedule .garage-reading__value').allInnerTexts()).some((t) => t.includes('Tire rotation'))) {
      report.rows.hatchReminderPreview = await addTireRotation(page);
    }
    report.rows.hatchAfterSeed = {
      url: page.url(),
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      schedule: await page.locator('.garage-schedule').innerText(),
    };
    await shot(page, 'strict-d-hatch-seeded-1280');
    note('seeded', report.rows.hatchAfterSeed);
    await context.close();
  }

  // ---------- Date audit + duplicate reminder restore ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await page.locator('a.garage-list__link').first().waitFor({ timeout: 15000 });
    report.rows.register = {
      links: await listLinks(page),
      body: await garageBody(page),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-register-1280');

    for (const name of [wagonName, hatchName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      const overview = await dateAudit(page);
      const reminderNames = await page.locator('.garage-schedule .garage-reading__value').allInnerTexts();
      const upcoming = await page.locator('.garage-upcoming .garage-reading__value').allInnerTexts().catch(() => []);
      report.rows[`overview-${name}`] = {
        url: page.url(),
        name,
        readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
        reminderNames,
        upcoming,
        overview,
        facts: await page.locator('.garage-facts').innerText().catch(() => ''),
      };
      await shot(page, `strict-d-${name === wagonName ? 'wagon' : 'hatch'}-overview-1280`);

      await page.getByRole('link', { name: 'Schedule' }).click();
      await waitSettled(page);
      report.rows[`schedule-${name}`] = await dateAudit(page);
      await shot(page, `strict-d-${name === wagonName ? 'wagon' : 'hatch'}-schedule-1280`);

      await page.getByRole('link', { name: 'History' }).click();
      await waitSettled(page);
      report.rows[`history-${name}`] = await dateAudit(page);
      await shot(page, `strict-d-${name === wagonName ? 'wagon' : 'hatch'}-history-1280`);
    }

    // Create-path duplicate rejection
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    const beforeDup = await page.locator('.garage-schedule .garage-reading__value').allInnerTexts();
    await page.getByRole('button', { name: 'Add reminder' }).click();
    await page.locator('#garage-reminder-name').waitFor();
    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('37000');
    await page.waitForTimeout(250);
    report.rows.duplicateCreateDateFields = await dateFieldAudit(page);
    await visibleSave(page, 'Save reminder');
    await page.waitForTimeout(700);
    report.rows.duplicateReminderAttempt = {
      before: beforeDup,
      after: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
      error: await page.locator('.garage-error, [role="alert"], .ui-field__error').allInnerTexts(),
      formOpen: await page.locator('#garage-reminder-name').count(),
      formText: await page.locator('form[data-editing="reminder"]').innerText().catch(() => ''),
    };
    await shot(page, 'strict-d-duplicate-reminder-1280');
    if (report.rows.duplicateReminderAttempt.formOpen) await visibleCancel(page);

    // Archive active Tire rotation, add a new active copy, restore archived
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    const archiveReminder = page.locator('.garage-schedule .garage-reading').filter({ hasText: 'Tire rotation' }).getByRole('button', { name: 'Archive' }).first();
    await archiveReminder.click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    report.rows.afterArchiveReminder = {
      schedule: await page.locator('.garage-schedule').innerText(),
      names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
    };
    await shot(page, 'strict-d-archived-reminder-1280');

    await page.getByRole('button', { name: 'Add reminder' }).click();
    await page.locator('#garage-reminder-name').waitFor();
    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('37000');
    await visibleSave(page, 'Save reminder');
    await page.waitForTimeout(800);
    await waitSettled(page);
    report.rows.afterReplacementReminder = {
      schedule: await page.locator('.garage-schedule').innerText(),
      names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
    };
    await shot(page, 'strict-d-replacement-reminder-1280');

    const restoreBtn = page.locator('.garage-schedule .garage-reading').filter({ hasText: 'Archived. History is kept.' }).getByRole('button', { name: 'Restore' }).first();
    await restoreBtn.click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    const afterRestoreNames = await page.locator('.garage-schedule .garage-reading__value').allInnerTexts();
    const activeTire = afterRestoreNames.filter((n) => n.trim() === 'Tire rotation');
    report.rows.archivedReminderRestoreAfter = {
      names: afterRestoreNames,
      schedule: await page.locator('.garage-schedule').innerText(),
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      upcoming: await page.locator('.garage-upcoming .garage-reading__value').allInnerTexts().catch(() => []),
      activeTireCount: activeTire.length,
      archivedKept: (await page.locator('.garage-schedule').innerText()).includes('Archived. History is kept.'),
    };
    await shot(page, 'strict-d-restore-archived-reminder-1280');
    note('archivedReminderRestoreAfter', report.rows.archivedReminderRestoreAfter);

    // Restore the archived reminder only after archiving the replacement, so wagon keeps one active Tire rotation
    if (report.rows.archivedReminderRestoreAfter.activeTireCount > 1) {
      fail('duplicate-reminder-restore', 'Restore recreated a second active Tire rotation');
    } else if (!report.rows.archivedReminderRestoreAfter.error.some((t) => /already on this vehicle/i.test(t))) {
      // If restore succeeded without duplicate because replacement save failed, record that.
      note('restore-no-duplicate-without-error', report.rows.archivedReminderRestoreAfter);
    }

    // Decrease rejection
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    report.rows.readingFormContext = {
      last: await page.locator('#garage-last-reading').innerText().catch(() => ''),
      today: await page.locator('form[data-editing="reading"]').innerText(),
      dateFields: await dateFieldAudit(page),
      iso: isoDates(await page.locator('form[data-editing="reading"]').innerText()),
    };
    await shot(page, 'strict-d-reading-form-1280');
    await page.locator('#garage-reading-value').fill('1');
    await visibleSave(page, 'Save reading');
    await page.waitForTimeout(300);
    report.rows.decrease = {
      lastContext: report.rows.readingFormContext.last,
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      fieldError: await page.locator('#garage-reading-value').evaluate((el) => {
        const field = el.closest('ui-field') || el.parentElement;
        return (field?.innerText || '').replace(/\s+/g, ' ').trim();
      }),
      corrections: await page.locator('.garage-corrections').innerText().catch(() => ''),
      focused: await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName),
      formStillOpen: await page.locator('#garage-reading-value').count(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-decrease-1280');
    if (report.rows.decrease.formStillOpen) await visibleCancel(page);

    await context.close();
  }

  // ---------- G04 / G05 on hatch ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.hatchScheduleBeforeVisit = await dateAudit(page);
    await shot(page, 'strict-d-hatch-schedule-before-visit-1280');

    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    report.rows.visitFormDefault = {
      date: await page.locator('#garage-visit-date').inputValue(),
      formText: await page.locator('form[data-editing="visit"]').innerText(),
      dateFields: await dateFieldAudit(page),
      iso: isoDates(await page.locator('form[data-editing="visit"]').innerText()),
    };
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('42180');
    const tire = page.locator('.garage-visit-tasks label').filter({ hasText: 'Tire rotation' }).locator('input');
    if (await tire.count()) await tire.check();
    await page.waitForTimeout(300);
    report.rows.visitPreview = {
      date: await page.locator('#garage-visit-date').inputValue(),
      dateFields: await dateFieldAudit(page),
      notices: await page.locator('form[data-editing="visit"] .garage-notice').allInnerTexts(),
      formText: await page.locator('form[data-editing="visit"]').innerText(),
      iso: isoDates(await page.locator('form[data-editing="visit"]').innerText()),
    };
    await shot(page, 'strict-d-visit-preview-1280');
    note('visitPreview', report.rows.visitPreview);
    await visibleSave(page, 'Save visit');
    await page.waitForTimeout(900);
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'Save anyway' }).count()) {
      report.rows.visitDuplicate = await page.locator('form[data-editing="visit"]').innerText();
      await page.getByRole('button', { name: 'Save anyway' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    report.rows.afterVisit = {
      body: await garageBody(page),
      latestVisit: await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts(),
      schedule: await page.locator('.garage-schedule').innerText().catch(() => ''),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-after-visit-1280');

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    report.rows.historyAfterVisit = await dateAudit(page);
    await shot(page, 'strict-d-history-undo-1280');
    const undo = page.getByRole('button', { name: 'Undo last visit' });
    report.rows.undoPresent = await undo.count();
    if (await undo.count()) {
      await undo.click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterUndo = await dateAudit(page);
    await shot(page, 'strict-d-after-undo-1280');
    note('scheduleAfterUndo', { schedule: report.rows.scheduleAfterUndo.schedule });
    await context.close();
  }

  // ---------- 390 last row vs dock ----------
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.wagonFirstPaint = await measureReadings(page);
    await shot(page, 'strict-d-wagon-firstpaint-390');

    const showAllWagon = page.getByRole('button', { name: /Show all/ });
    if (await showAllWagon.count()) {
      await showAllWagon.click();
      await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.wagonShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-d-wagon-showall-firstpaint-390');
    }
    const lastWagon = page.locator('.garage-readings .garage-reading').last();
    if (await lastWagon.count()) {
      await lastWagon.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.wagonAfterScroll = await measureReadings(page);
      await shot(page, 'strict-d-wagon-last-reading-390');
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.hatchFirstPaint = await measureReadings(page);
    report.rows.hatchDates390 = await dateAudit(page);
    await shot(page, 'strict-d-hatch-firstpaint-390');
    note('hatchFirstPaint', report.rows.hatchFirstPaint);

    const showAllHatch = page.getByRole('button', { name: /Show all/ });
    if (await showAllHatch.count()) {
      report.rows.hatchShowAllControl = (await measureReadings(page)).showAll;
      await showAllHatch.click();
      await page.waitForTimeout(250);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.hatchShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-d-hatch-showall-firstpaint-390');
      note('hatchShowAllFirstPaint', report.rows.hatchShowAllFirstPaint);
    }
    const lastHatch = page.locator('.garage-readings .garage-reading').last();
    if (await lastHatch.count()) {
      await lastHatch.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.hatchAfterScroll = await measureReadings(page);
      await shot(page, 'strict-d-hatch-last-reading-390');
      await lastHatch.getByRole('button', { name: 'Edit', exact: true }).click({ timeout: 5000 }).catch((error) => note('hatchEditClickError', { message: String(error) }));
      await page.waitForTimeout(300);
      report.rows.hatchEdit = {
        heading: await page.locator('h3').allInnerTexts(),
        value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
        date: await page.locator('#garage-reading-date').inputValue().catch(() => null),
        dateFields: await dateFieldAudit(page),
        formText: await page.locator('form[data-editing="reading"]').innerText().catch(() => ''),
        iso: isoDates(await page.locator('form[data-editing="reading"]').innerText().catch(() => '')),
      };
      await shot(page, 'strict-d-hatch-edit-390');
      if (await page.locator('#garage-reading-value').count()) await visibleCancel(page);
    }

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    report.rows.hatchHistory390 = await dateAudit(page);
    await shot(page, 'strict-d-hatch-history-390');
    const lastHistory = page.locator('.garage-history .garage-reading').last();
    if (await lastHistory.count()) {
      await lastHistory.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.hatchHistoryLast390 = await page.evaluate(() => {
        const dockEl = [...document.querySelectorAll('nav, footer, [role="navigation"], .phone-dock')].find((el) => {
          const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
          return /Hub/.test(label) && /Sections/.test(label);
        });
        const last = [...document.querySelectorAll('.garage-history .garage-reading')].at(-1);
        const dock = dockEl?.getBoundingClientRect();
        const row = last?.getBoundingClientRect();
        return {
          lastText: (last?.innerText || '').replace(/\s+/g, ' ').trim(),
          lastBottom: row ? +row.bottom.toFixed(2) : null,
          dockTop: dock ? +dock.top.toFixed(2) : null,
          clears: row && dock ? row.bottom <= dock.top + 0.5 : null,
        };
      });
      await shot(page, 'strict-d-hatch-history-last-390');
    }

    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    await page.locator('#garage-reading-value').focus();
    report.rows.keyboardProbe = await page.evaluate(() => ({
      visualViewportHeight: window.visualViewport?.height ?? null,
      innerHeight: window.innerHeight,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      active: document.activeElement?.id || null,
    }));
    report.rows.keyboardProbe.display = process.env.DISPLAY || '';
    report.rows.keyboardFormDates = await dateFieldAudit(page);
    await shot(page, 'strict-d-keyboard-probe-390');
    await visibleCancel(page);
    await context.close();
  }

  // ---------- Archive date, G07, View archived, restore last ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.archiveBefore = await page.locator('.garage-archive').innerText();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(300);
    const archiveDate = page.locator('#garage-archive-on');
    report.rows.archivePreview = {
      text: await page.locator('.garage-archive').innerText(),
      dateInputs: await page.locator('.garage-archive input[type="date"]').count(),
      archiveOnValue: await archiveDate.inputValue().catch(() => null),
      dateFields: await dateFieldAudit(page),
      pending: await page.locator('.garage-archive li').allInnerTexts(),
      iso: isoDates(await page.locator('.garage-archive').innerText()),
    };
    await shot(page, 'strict-d-archive-preview-1280');
    note('archivePreview', report.rows.archivePreview);

    if (await archiveDate.count()) {
      await archiveDate.fill('2026-12-20');
      await page.waitForTimeout(150);
      report.rows.archiveDateChanged = {
        value: await archiveDate.inputValue(),
        dateFields: await dateFieldAudit(page),
        text: await page.locator('.garage-archive').innerText(),
      };
      await shot(page, 'strict-d-archive-date-1280');
    }
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterArchiveHatch = {
      url: page.url(),
      body: await garageBody(page),
      archivedNotice: await page.locator('.garage-notice').allInnerTexts(),
      editCount: await page.locator('.garage-readings').getByRole('button', { name: 'Edit' }).count(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      updateReading: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-archived-hatch-1280');
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await shot(page, 'strict-d-archived-hatch-top-1280');
    note('afterArchiveHatch', report.rows.afterArchiveHatch);

    // Permanent delete stays in archived details; wrong phrase rejected. Do not delete hatch.
    report.rows.deleteUi = {
      archiveText: await page.locator('.garage-archive').innerText(),
      phrase: await page.locator('#garage-delete-phrase').count(),
      remove: await page.getByRole('button', { name: 'Remove permanently' }).count(),
    };
    await page.locator('#garage-delete-phrase').fill('wrong name');
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(400);
    report.rows.deleteWrongPhrase = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      stillThere: await page.locator('#garage-vehicle-name').innerText(),
    };
    await shot(page, 'strict-d-delete-wrong-phrase-1280');

    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.restorePreviewHatchBefore = await page.locator('.garage-archive').innerText();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(300);
    report.rows.restorePreviewHatch = {
      text: await page.locator('.garage-archive').innerText(),
      iso: isoDates(await page.locator('.garage-archive').innerText()),
    };
    await shot(page, 'strict-d-restore-preview-hatch-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterRestoreHatch = {
      body: await garageBody(page),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-d-restored-hatch-1280');

    // Probe vehicle for actual permanent delete
    report.rows.probeCreated = await addVehicleIfMissing(page, probeName);
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, probeName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(250);
    if (await page.locator('#garage-archive-on').count()) {
      await page.locator('#garage-archive-on').fill('2026-12-20');
    }
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.probeArchived = {
      notice: await page.locator('.garage-notice').allInnerTexts(),
      archiveText: await page.locator('.garage-archive').innerText(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-probe-archived-1280');
    await page.locator('#garage-delete-phrase').fill(probeName);
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(1000);
    await waitSettled(page);
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    const afterDeleteBody = await garageBody(page);
    report.rows.afterPermanentDelete = {
      body: afterDeleteBody,
      probeGone: !afterDeleteBody.includes(probeName),
      links: await listLinks(page),
    };
    await shot(page, 'strict-d-after-permanent-delete-1280');

    // Archive both remaining vehicles
    for (const name of [hatchName, wagonName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      if (await page.getByRole('button', { name: 'Archive vehicle' }).count()) {
        await page.locator('.garage-archive').scrollIntoViewIfNeeded();
        await page.getByRole('button', { name: 'Archive vehicle' }).click();
        await page.waitForTimeout(250);
        const date = page.locator('#garage-archive-on');
        if (await date.count()) await date.fill('2026-12-26');
        await page.getByRole('button', { name: 'Confirm archive' }).click();
        await page.waitForTimeout(900);
        await waitSettled(page);
      }
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    const viewArchivedButtons = await page.getByRole('button', { name: 'View archived' }).evaluateAll((els) =>
      els.map((el) => ({
        text: (el.textContent || '').trim(),
        className: el.className,
        variant: el.getAttribute('variant') || el.querySelector('button')?.className || '',
      })),
    );
    report.rows.lastActiveEmpty = {
      body: await garageBody(page),
      viewArchivedCount: viewArchivedButtons.length,
      viewArchivedButtons,
      addVehicle: await page.getByRole('button', { name: 'Add vehicle' }).count(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-no-active-1280');
    note('lastActiveEmpty', report.rows.lastActiveEmpty);

    const clicked = await clickViewArchived(page);
    report.rows.afterViewArchived = {
      clicked,
      body: await garageBody(page),
      links: await listLinks(page),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-archived-list-1280');

    const firstArchived = (await page.locator('.garage-list__name').allInnerTexts())[0];
    await openNamed(page, firstArchived);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restoreFirstPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-d-restore-first-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoreFirstFromArchivedView = {
      name: firstArchived,
      url: page.url(),
      body: await garageBody(page),
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
    };
    await shot(page, 'strict-d-restore-first-from-archived-view-1280');

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'View archived' }).count()) {
      await clickViewArchived(page);
    }
    const remaining = await page.locator('.garage-list__name').allInnerTexts();
    report.rows.beforeLastRestore = { remaining, body: await garageBody(page) };
    const lastName = remaining.find((name) => name !== firstArchived) || remaining[0];
    await openNamed(page, lastName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restoreLastPreview = {
      text: await page.locator('.garage-archive').innerText(),
      iso: isoDates(await page.locator('.garage-archive').innerText()),
    };
    await shot(page, 'strict-d-restore-last-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoreLastFromArchivedView = {
      name: lastName,
      url: page.url(),
      body: await garageBody(page),
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
      index: await page.locator('.garage-index').innerText().catch(() => ''),
    };
    await shot(page, 'strict-d-restore-last-from-archived-view-1280');
    note('restoreLastFromArchivedView', report.rows.restoreLastFromArchivedView);

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.finalRegister = {
      body: await garageBody(page),
      links: await listLinks(page),
    };
    await shot(page, 'strict-d-final-register-1280');
    await context.close();
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
} finally {
  try {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.restoreCleanup = {
      hatch: await restoreIfArchived(page, hatchName),
      wagon: await restoreIfArchived(page, wagonName),
    };
    // If wagon still has duplicate active Tire rotation, leave evidence; do not mutate names beyond restore.
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    if ((await page.locator('#garage-vehicle-name').count()) === 0 && (await page.locator('a.garage-list__link').count()) === 0) {
      const view = page.getByRole('button', { name: 'View archived' });
      if (await view.count()) await view.first().click();
    }
    report.rows.cleanupRegister = {
      body: await garageBody(page),
      links: await listLinks(page),
      wagonActive: false,
      hatchActive: false,
    };
    for (const name of [wagonName, hatchName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await unlockIfNeeded(page);
      try {
        await openNamed(page, name);
        const archived = await page.getByRole('button', { name: 'Restore vehicle' }).count();
        report.rows.cleanupRegister[name === wagonName ? 'wagonActive' : 'hatchActive'] = !archived;
        report.rows[`cleanup-${name}`] = {
          url: page.url(),
          archived: !!archived,
          schedule: await page.locator('.garage-schedule').innerText().catch(() => ''),
          names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts().catch(() => []),
        };
      } catch (error) {
        report.rows[`cleanup-${name}`] = { missing: true, message: String(error) };
      }
    }
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    await shot(page, 'strict-d-final-cleanup-1280');
    await context.close();
  } catch (cleanupError) {
    report.cleanupCrash = { message: String(cleanupError), stack: cleanupError?.stack };
    note('cleanupCrash', report.cleanupCrash);
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-d-g03-run.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-d-g03-run.json`);
  if (report.crash) process.exitCode = 1;
}
