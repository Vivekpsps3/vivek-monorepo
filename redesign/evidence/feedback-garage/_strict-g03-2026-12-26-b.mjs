import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  display: process.env.DISPLAY || '',
  base,
  chrome,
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

async function dismissOverlay(page) {
  const before = await overlayState(page);
  if (!before.present) return before;
  note('vite-overlay', before);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if ((await overlayState(page)).present) {
    await page.evaluate(() => document.querySelector('vite-error-overlay')?.remove());
  }
  return overlayState(page);
}

async function waitSettled(page, timeout = 30000) {
  await dismissOverlay(page);
  await page.locator('[data-garage-state]').waitFor({ timeout });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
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
  return state;
}

async function openNamed(page, name) {
  const state = await unlockIfNeeded(page);
  const body = await page.locator('main.garage').innerText();
  if (!body.includes(name) && !(await page.locator('#garage-vehicle-name').count())) {
    throw new Error(`Vehicle ${name} missing. state=${state} body=${body.slice(0, 500)}`);
  }
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count()) {
    const current = (await heading.innerText()).trim();
    if (current === name) {
      return { state, url: page.url(), title: await page.title(), name: current };
    }
  }
  const link = page.locator('.garage-list__link', { hasText: name }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  } else if (await page.getByRole('button', { name: 'View archived' }).count()) {
    await page.getByRole('button', { name: 'View archived' }).click();
    await page.waitForTimeout(200);
    const archived = page.locator('.garage-list__link', { hasText: name }).first();
    if (await archived.count()) {
      await archived.click();
      await waitSettled(page);
    }
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return {
    state: await page.locator('[data-garage-state]').getAttribute('data-garage-state'),
    url: page.url(),
    title: await page.title(),
    name: await page.locator('#garage-vehicle-name').innerText(),
  };
}

async function measureLastRow(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('[aria-label="Phone"], nav.phone-dock, .phone-dock, [data-phone-dock]');
    const dockEl = dock || [...document.querySelectorAll('nav, footer, [role="navigation"]')].find((el) => {
      const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
      return /Hub/.test(label) && /Sections/.test(label);
    });
    const rows = [...document.querySelectorAll('.garage-reading')];
    const last = rows.at(-1) || null;
    const edit = last ? [...last.querySelectorAll('ui-button, button')].find((el) => /Edit/.test(el.textContent || '')) : null;
    const remove = last ? [...last.querySelectorAll('ui-button, button')].find((el) => /Remove/.test(el.textContent || '')) : null;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hit = (r.width > 0 && r.height > 0) ? document.elementFromPoint(cx, cy) : null;
      const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
      return {
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        top: r.top, bottom: r.bottom, left: r.left, right: r.right,
        width: r.width, height: r.height,
        fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
        covered,
        hitTag: hit ? hit.tagName : null,
        hitText: hit ? (hit.innerText || hit.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
      };
    };
    const dockBox = box(dockEl);
    const lastBox = box(last);
    const editBox = box(edit);
    const removeBox = box(remove);
    const clears = (item) => !item || !dockBox ? null : item.bottom <= dockBox.top + 0.5;
    return {
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
      readingCount: rows.length,
      readingValues: rows.map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
      dock: dockBox,
      lastRow: lastBox,
      edit: editBox,
      remove: removeBox,
      lastRowClearsDock: clears(lastBox),
      editClearsDock: clears(editBox),
      removeClearsDock: clears(removeBox),
      lastRowAboveDock: lastBox && dockBox ? lastBox.bottom <= dockBox.top + 0.5 : null,
    };
  });
}

async function clickUi(page, name) {
  const btn = page.getByRole('button', { name, exact: true }).first();
  await btn.click();
}

async function fillReading(page, { date, value, unit }) {
  if (date) await page.locator('#garage-reading-date').fill(date);
  if (value != null) await page.locator('#garage-reading-value').fill(String(value));
  if (unit) await page.locator('#garage-reading-unit').selectOption(unit);
}

async function saveReading(page) {
  const dockSave = page.locator('[aria-label="Editing"] button, .phone-dock button').filter({ hasText: /Save reading|Reapply reading/ });
  if (await dockSave.count()) {
    await dockSave.first().click();
  } else {
    await page.locator('[data-edit-commit]').click();
  }
  await page.waitForTimeout(600);
}

async function addVehicleIfMissing(page, name) {
  await unlockIfNeeded(page);
  const body = await page.locator('main.garage').innerText();
  if (body.includes(name)) return false;
  const add = page.locator('[data-garage-add]').first();
  if (await add.count()) await add.click();
  else await page.getByRole('button', { name: 'Add vehicle' }).first().click();
  await page.locator('#garage-name').waitFor({ timeout: 10000 });
  await page.locator('#garage-name').fill(name);
  await page.locator('#garage-unit').selectOption('mi');
  await page.locator('#garage-currency').fill('USD');
  await page.locator('#garage-zone').fill('America/Los_Angeles');
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForTimeout(800);
  await waitSettled(page);
  return true;
}

try {
  // --- 390 first paint last row / Edit / Remove ---
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    const opened = await openNamed(page, wagonName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    const firstPaint = await measureLastRow(page);
    report.rows.phoneFirstPaint = { opened, firstPaint };
    await shot(page, 'strict-b-firstpaint-390');
    note('phoneFirstPaint', firstPaint);

    const last = page.locator('.garage-reading').last();
    await last.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const afterScroll = await measureLastRow(page);
    report.rows.phoneAfterScroll = afterScroll;
    await shot(page, 'strict-b-last-row-scrolled-390');
    note('phoneAfterScroll', afterScroll);

    const edit = last.getByRole('button', { name: 'Edit', exact: true });
    const remove = last.getByRole('button', { name: 'Remove', exact: true });
    let editOpened = false;
    let removeConfirm = false;
    if (await edit.count()) {
      await edit.click({ timeout: 5000 }).catch((error) => note('editClickError', { message: String(error) }));
      await page.waitForTimeout(300);
      editOpened = await page.locator('#garage-reading-value').count() > 0
        && (await page.locator('h3').filter({ hasText: 'Edit reading' }).count()) > 0;
      report.rows.phoneEdit = {
        editOpened,
        value: editOpened ? await page.locator('#garage-reading-value').inputValue() : null,
        heading: await page.locator('h3').allInnerTexts(),
      };
      await shot(page, 'strict-b-edit-390');
      if (editOpened) {
        const cancel = page.locator('[aria-label="Editing"] button').filter({ hasText: 'Cancel' });
        if (await cancel.count()) await cancel.first().click();
        else await page.locator('[data-edit-cancel]').click();
        await page.waitForTimeout(300);
      }
    }
    if (await remove.count()) {
      const beforeDialogs = report.dialogs.length;
      await remove.click({ timeout: 5000 }).catch((error) => note('removeClickError', { message: String(error) }));
      await page.waitForTimeout(400);
      removeConfirm = report.dialogs.slice(beforeDialogs).some((d) => d.message === 'Remove this reading?');
      report.rows.phoneRemove = { removeConfirm, dialogs: report.dialogs.slice(beforeDialogs) };
      await shot(page, 'strict-b-remove-390');
    }

    // decrease rejection
    await page.evaluate(() => window.scrollTo(0, 0));
    await clickUi(page, 'Update reading');
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    const lastContext = await page.locator('#garage-last-reading').innerText().catch(() => '');
    await fillReading(page, { value: '1' });
    await saveReading(page);
    await page.waitForTimeout(300);
    const decrease = {
      lastContext,
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      fieldError: await page.locator('#garage-reading-value').evaluate((el) => {
        const field = el.closest('ui-field') || el.parentElement;
        return (field?.innerText || '').replace(/\s+/g, ' ').trim();
      }),
      corrections: await page.locator('.garage-corrections').innerText().catch(() => ''),
      focused: await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName),
      formStillOpen: await page.locator('#garage-reading-value').count(),
      bodyHasDecrease: (await page.locator('main.garage').innerText()).includes('lower than'),
    };
    report.rows.phoneDecrease = decrease;
    await shot(page, 'strict-b-decrease-390');
    note('phoneDecrease', decrease);
    const cancel = page.locator('[aria-label="Editing"] button').filter({ hasText: 'Cancel' });
    if (await cancel.count()) await cancel.first().click();
    else if (await page.locator('[data-edit-cancel]').count()) await page.locator('[data-edit-cancel]').click();

    const millimetreUi = await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        mentionsMillimetre: /millimetre|millimeter|\bmm\b/i.test(text),
        snippets: text.split('\n').map((line) => line.trim()).filter((line) => /millimetre|millimeter|\bmm\b/i.test(line)).slice(0, 20),
        bodySample: text.replace(/\s+/g, ' ').trim().slice(0, 1500),
      };
    });
    report.rows.millimetreUiPhone = millimetreUi;

    const keyboardProbe = await page.evaluate(() => ({
      display: '',
      visualViewport: window.visualViewport ? { height: window.visualViewport.height, width: window.visualViewport.width } : null,
      innerHeight: window.innerHeight,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
    }));
    keyboardProbe.display = process.env.DISPLAY || '';
    report.rows.keyboardProbe = keyboardProbe;
    await context.close();
  }

  // --- desktop millimetre / mixed unit / G04-G07 on a dedicated hatch ---
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    const created = await addVehicleIfMissing(page, hatchName);
    report.rows.hatchCreated = created;
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    const opened = await openNamed(page, hatchName);
    report.rows.hatchOpen = opened;
    await shot(page, 'strict-b-hatch-1280');

    const millimetreUi = await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        mentionsMillimetre: /millimetre|millimeter|\bmm\b/i.test(text),
        snippets: text.split('\n').map((line) => line.trim()).filter((line) => /millimetre|millimeter|\bmm\b/i.test(line)).slice(0, 20),
      };
    });
    report.rows.millimetreUiDesktop = millimetreUi;

    // seed 1 mi then mixed-unit millimetre comparison
    if (!(await page.locator('.garage-reading__value').count())) {
      await clickUi(page, 'Add reading');
      await page.locator('#garage-reading-value').waitFor();
      await fillReading(page, { date: '2026-08-31', value: '1', unit: 'mi' });
      await saveReading(page);
      await page.waitForTimeout(500);
    }
    report.rows.afterOneMile = await page.locator('.garage-odometer').innerText();

    await clickUi(page, 'Update reading');
    await page.locator('#garage-reading-value').waitFor();
    await fillReading(page, { date: '2026-09-01', value: '1.609', unit: 'km' });
    await saveReading(page);
    const mixedDecrease = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      formStillOpen: await page.locator('#garage-reading-value').count(),
      body: (await page.locator('main.garage').innerText()).slice(0, 1200),
    };
    report.rows.mixedDecrease = mixedDecrease;
    await shot(page, 'strict-b-mixed-decrease-1280');
    if (mixedDecrease.formStillOpen) {
      await fillReading(page, { date: '2026-09-01', value: '1.610', unit: 'km' });
      await saveReading(page);
      await page.waitForTimeout(500);
    }
    report.rows.afterMixedIncrease = {
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-reading__value').allInnerTexts(),
    };
    await shot(page, 'strict-b-mixed-increase-1280');

    // restore a 37000 mi baseline reading for G04 example if current last is tiny
    const lastGauge = (await page.locator('.garage-odometer__last').innerText().catch(() => '')).trim();
    if (!/37,000/.test(lastGauge) && !/42,/.test(lastGauge)) {
      await clickUi(page, 'Update reading');
      await page.locator('#garage-reading-value').waitFor();
      await fillReading(page, { date: '2026-08-31', value: '37000', unit: 'mi' });
      // same-day later sequence may be required; if rejected, use 2026-12-12 later
      await saveReading(page);
      await page.waitForTimeout(400);
      if (await page.locator('#garage-reading-value').count()) {
        await fillReading(page, { date: '2026-12-12', value: '37000', unit: 'mi' });
        await saveReading(page);
        await page.waitForTimeout(400);
      }
    }
    report.rows.beforeReminder = {
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-reading__value').allInnerTexts(),
    };

    // G04 reminder preview
    const emptySchedule = await page.locator('.garage-schedule').innerText();
    report.rows.emptySchedule = emptySchedule;
    await clickUi(page, 'Add reminder');
    await page.locator('#garage-reminder-name').waitFor({ timeout: 10000 });
    const blankDraft = {
      name: await page.locator('#garage-reminder-name').inputValue(),
      months: await page.locator('#garage-reminder-months').inputValue(),
      distance: await page.locator('#garage-reminder-distance').inputValue(),
      baselineOn: await page.locator('#garage-reminder-baseline-on').inputValue(),
      baselineValue: await page.locator('#garage-reminder-baseline-value').inputValue(),
      previewBefore: await page.locator('.garage-form--reading .garage-notice').allInnerTexts(),
    };
    report.rows.blankReminder = blankDraft;
    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('37000');
    await page.waitForTimeout(300);
    const preview = {
      notices: await page.locator('.garage-form .garage-notice, .garage-form [role="status"]').allInnerTexts(),
      formText: await page.locator('form[data-editing="reminder"]').innerText(),
    };
    report.rows.reminderPreview = preview;
    await shot(page, 'strict-b-reminder-preview-1280');
    note('reminderPreview', preview);
    await page.locator('[data-edit-commit]').click();
    await page.waitForTimeout(700);
    report.rows.afterReminderSave = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-b-reminder-saved-1280');

    // G05 visit preview and undo: need 42180 on 2026-12-12
    const odoNow = await page.locator('.garage-odometer__last').innerText().catch(() => '');
    if (!/42,180/.test(odoNow)) {
      await clickUi(page, 'Update reading');
      await page.locator('#garage-reading-value').waitFor();
      await fillReading(page, { date: '2026-12-12', value: '42180', unit: 'mi' });
      await saveReading(page);
      await page.waitForTimeout(500);
      if (await page.locator('#garage-reading-value').count()) {
        report.rows.visitReadingRejected = await page.locator('main.garage').innerText();
        await fillReading(page, { date: '2026-12-25', value: '42180', unit: 'mi' });
        await saveReading(page);
        await page.waitForTimeout(500);
      }
    }
    report.rows.beforeVisit = {
      odometer: await page.locator('.garage-odometer').innerText(),
      schedule: await page.locator('.garage-schedule').innerText(),
    };
    await shot(page, 'strict-b-before-visit-1280');

    await clickUi(page, 'Log service');
    await page.locator('#garage-visit-date').waitFor({ timeout: 10000 });
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('42180');
    const taskBox = page.locator('.garage-visit-tasks input[type="checkbox"]').first();
    if (await taskBox.count()) await taskBox.check();
    await page.waitForTimeout(300);
    const visitPreview = {
      notices: await page.locator('form[data-editing="visit"] .garage-notice').allInnerTexts(),
      formText: await page.locator('form[data-editing="visit"]').innerText(),
    };
    report.rows.visitPreview = visitPreview;
    await shot(page, 'strict-b-visit-preview-1280');
    note('visitPreview', visitPreview);
    await page.locator('form[data-editing="visit"] [data-edit-commit]').click();
    await page.waitForTimeout(800);
    report.rows.afterVisit = {
      odometer: await page.locator('.garage-odometer').innerText(),
      schedule: await page.locator('.garage-schedule').innerText(),
      overview: await page.locator('.garage-vehicle').innerText(),
    };
    await shot(page, 'strict-b-after-visit-1280');

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    const historyBeforeUndo = await page.locator('.garage-history').innerText();
    const undoVisible = await page.getByRole('button', { name: 'Undo last visit' }).count();
    report.rows.historyBeforeUndo = { historyBeforeUndo, undoVisible };
    await shot(page, 'strict-b-history-undo-1280');
    if (undoVisible) {
      await page.getByRole('button', { name: 'Undo last visit' }).click();
      await page.waitForTimeout(800);
    }
    report.rows.afterUndo = {
      history: await page.locator('.garage-history').innerText().catch(() => ''),
      url: page.url(),
    };
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterUndo = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-b-after-undo-1280');

    // G07 archive / restore
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    const archiveSection = page.locator('.garage-archive');
    await archiveSection.scrollIntoViewIfNeeded();
    const archiveBefore = await archiveSection.innerText();
    report.rows.archiveBefore = archiveBefore;
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(300);
    const archivePreview = await archiveSection.innerText();
    const archiveDateField = await page.locator('.garage-archive input[type="date"]').count();
    report.rows.archivePreview = { archivePreview, archiveDateField };
    await shot(page, 'strict-b-archive-preview-1280');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    report.rows.afterArchive = {
      url: page.url(),
      body: await page.locator('main.garage').innerText(),
      readingEdit: await page.locator('.garage-reading').getByRole('button', { name: 'Edit' }).count(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-b-archived-1280');

    // last-active empty + view archived if wagon also archived? keep wagon active.
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.garageAfterArchive = await page.locator('main.garage').innerText();
    await shot(page, 'strict-b-register-after-archive-1280');

    await openNamed(page, hatchName);
    const restoreSection = page.locator('.garage-archive');
    await restoreSection.scrollIntoViewIfNeeded();
    const restoreBefore = await restoreSection.innerText();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(300);
    const restorePreview = await restoreSection.innerText();
    report.rows.restorePreview = { restoreBefore, restorePreview };
    await shot(page, 'strict-b-restore-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    report.rows.afterRestore = {
      body: await page.locator('main.garage').innerText(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      updateReading: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
    };
    await shot(page, 'strict-b-restored-1280');

    // 390 last row on hatch after G04-G07 work
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    report.rows.hatchFirstPaint390 = await measureLastRow(page);
    await shot(page, 'strict-b-hatch-firstpaint-390');
    const last = page.locator('.garage-reading').last();
    if (await last.count()) {
      await last.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.hatchAfterScroll390 = await measureLastRow(page);
      await shot(page, 'strict-b-hatch-last-row-390');
    }
    await context.close();
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-b-g03-run.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-b-g03-run.json`);
}
