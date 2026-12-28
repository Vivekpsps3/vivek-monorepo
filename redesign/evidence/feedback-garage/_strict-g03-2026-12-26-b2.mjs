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
  dialogs: [],
  steps: [],
  rows: {},
};

function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });

function cookies() {
  return [
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ];
}

async function newPage(viewport) {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    isMobile: viewport.width <= 430,
    hasTouch: viewport.width <= 430,
  });
  await context.addCookies(cookies());
  await context.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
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

async function shot(page, name) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url(), title: await page.title() });
}

async function unlockIfNeeded(page) {
  let state = await waitSettled(page);
  if (state === 'locked') {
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
  await unlockIfNeeded(page);
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count()) {
    const current = (await heading.innerText()).trim();
    if (current === name) return current;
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
  return (await page.locator('#garage-vehicle-name').innerText()).trim();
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
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cx = r.left + Math.min(r.width / 2, Math.max(r.width - 1, 1));
      const cy = r.top + Math.min(r.height / 2, Math.max(r.height - 1, 1));
      const hit = (r.width > 0 && r.height > 0) ? document.elementFromPoint(cx, cy) : null;
      const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
      return {
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 100),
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
    const clears = (item) => item && dock ? item.bottom <= dock.top + 0.5 : null;
    return {
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
      readingCount: rows.length,
      readingValues: rows.map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
      dock, lastRow, edit: editBox, remove: removeBox,
      lastRowClearsDock: clears(lastRow),
      editClearsDock: clears(editBox),
      removeClearsDock: clears(removeBox),
      millimetreText: /millimetre|millimeter|\bmm\b/i.test(document.body.innerText),
    };
  });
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

try {
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    const name = await openNamed(page, wagonName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    const firstPaint = await measureReadings(page);
    report.rows.wagonFirstPaint = { name, url: page.url(), firstPaint };
    await shot(page, 'strict-b-wagon-firstpaint-390');
    note('wagonFirstPaint', firstPaint);

    const last = page.locator('.garage-readings .garage-reading').last();
    await last.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const afterScroll = await measureReadings(page);
    report.rows.wagonAfterScroll = afterScroll;
    await shot(page, 'strict-b-wagon-last-reading-390');
    note('wagonAfterScroll', afterScroll);

    await last.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.waitForTimeout(300);
    report.rows.wagonEdit = {
      heading: await page.locator('h3').allInnerTexts(),
      value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
      date: await page.locator('#garage-reading-date').inputValue().catch(() => null),
    };
    await shot(page, 'strict-b-wagon-edit-390');
    await visibleCancel(page);
    await page.waitForTimeout(300);

    const beforeDialogs = report.dialogs.length;
    await last.scrollIntoViewIfNeeded();
    await last.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForTimeout(400);
    report.rows.wagonRemove = {
      dialogs: report.dialogs.slice(beforeDialogs),
      stillHasRemove: await last.getByRole('button', { name: 'Remove', exact: true }).count(),
    };
    await shot(page, 'strict-b-wagon-remove-390');

    const millimetreUi = await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        mentions: /millimetre|millimeter|\bmm\b/i.test(text),
        snippets: text.split('\n').map((l) => l.trim()).filter((l) => /millimetre|millimeter|\bmm\b/i.test(l)),
      };
    });
    report.rows.millimetreUi = millimetreUi;

    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    const keyboard = await page.evaluate(() => ({
      visualViewportHeight: window.visualViewport?.height ?? null,
      innerHeight: window.innerHeight,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      active: document.activeElement?.id || null,
    }));
    keyboard.display = process.env.DISPLAY || '';
    report.rows.keyboardProbe = keyboard;
    await shot(page, 'strict-b-keyboard-probe-390');
    await visibleCancel(page);
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await shot(page, 'strict-b-hatch-open-1280');

    if (!(await page.locator('.garage-readings .garage-reading').count())) {
      await page.getByRole('button', { name: 'Add reading' }).click();
      await page.locator('#garage-reading-value').waitFor();
      await page.locator('#garage-reading-date').fill('2026-08-31');
      await page.locator('#garage-reading-value').fill('1');
      await page.locator('#garage-reading-unit').selectOption('mi');
      await visibleSave(page, 'Save reading');
      await page.waitForTimeout(700);
    }
    report.rows.hatchAfterOneMile = {
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
    };

    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    await page.locator('#garage-reading-date').fill('2026-09-01');
    await page.locator('#garage-reading-value').fill('1.609');
    await page.locator('#garage-reading-unit').selectOption('km');
    await visibleSave(page, 'Save reading');
    await page.waitForTimeout(400);
    report.rows.mixedDecrease = {
      formOpen: await page.locator('#garage-reading-value').count(),
      errors: await page.locator('.garage-error, ui-field').allInnerTexts(),
      body: (await page.locator('main.garage').innerText()).slice(0, 1500),
    };
    await shot(page, 'strict-b-mixed-decrease-1280');
    note('mixedDecrease', report.rows.mixedDecrease);

    if (await page.locator('#garage-reading-value').count()) {
      await page.locator('#garage-reading-value').fill('1.610');
      await visibleSave(page, 'Save reading');
      await page.waitForTimeout(700);
    }
    report.rows.mixedIncrease = {
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-readings .garage-reading').allInnerTexts(),
      formOpen: await page.locator('#garage-reading-value').count(),
    };
    await shot(page, 'strict-b-mixed-increase-1280');

    // G04 example baseline: add 37000 mi on 2026-08-31 if last is still ~1.610 km
    const lastNow = await page.locator('.garage-odometer__last').innerText().catch(() => '');
    if (!/37,000/.test(lastNow) && !/42,/.test(lastNow)) {
      await page.getByRole('button', { name: 'Update reading' }).click();
      await page.locator('#garage-reading-value').waitFor();
      await page.locator('#garage-reading-date').fill('2026-12-12');
      await page.locator('#garage-reading-value').fill('37000');
      await page.locator('#garage-reading-unit').selectOption('mi');
      await visibleSave(page, 'Save reading');
      await page.waitForTimeout(700);
      if (await page.locator('#garage-reading-value').count()) {
        report.rows.baselineRejected = await page.locator('main.garage').innerText();
        await visibleCancel(page);
      }
    }
    report.rows.beforeReminder = {
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      schedule: await page.locator('.garage-schedule').innerText(),
    };

    await page.getByRole('button', { name: 'Add reminder' }).click();
    await page.locator('#garage-reminder-name').waitFor();
    report.rows.blankReminder = {
      name: await page.locator('#garage-reminder-name').inputValue(),
      months: await page.locator('#garage-reminder-months').inputValue(),
      distance: await page.locator('#garage-reminder-distance').inputValue(),
      baselineOn: await page.locator('#garage-reminder-baseline-on').inputValue(),
      baselineValue: await page.locator('#garage-reminder-baseline-value').inputValue(),
      firstOn: await page.locator('#garage-reminder-first-on').inputValue(),
      firstValue: await page.locator('#garage-reminder-first-value').inputValue(),
      preview: await page.locator('form[data-editing="reminder"] .garage-notice').allInnerTexts(),
      formText: await page.locator('form[data-editing="reminder"]').innerText(),
    };
    await shot(page, 'strict-b-reminder-blank-1280');

    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('37000');
    await page.waitForTimeout(350);
    report.rows.reminderPreview = {
      notices: await page.locator('form[data-editing="reminder"] .garage-notice').allInnerTexts(),
      formText: await page.locator('form[data-editing="reminder"]').innerText(),
    };
    await shot(page, 'strict-b-reminder-preview-1280');
    note('reminderPreview', report.rows.reminderPreview);
    await visibleSave(page, 'Save reminder');
    await page.waitForTimeout(800);
    report.rows.afterReminderSave = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-b-reminder-saved-1280');

    const odo = await page.locator('.garage-odometer__last').innerText().catch(() => '');
    if (!/42,180/.test(odo)) {
      await page.getByRole('button', { name: 'Update reading' }).click();
      await page.locator('#garage-reading-value').waitFor();
      await page.locator('#garage-reading-date').fill('2026-12-12');
      await page.locator('#garage-reading-value').fill('42180');
      await page.locator('#garage-reading-unit').selectOption('mi');
      await visibleSave(page, 'Save reading');
      await page.waitForTimeout(700);
      if (await page.locator('#garage-reading-value').count()) {
        report.rows.crossRejected = {
          errors: await page.locator('.garage-error, ui-field').allInnerTexts(),
          body: (await page.locator('main.garage').innerText()).slice(0, 1200),
        };
        await page.locator('#garage-reading-date').fill('2026-12-25');
        await visibleSave(page, 'Save reading');
        await page.waitForTimeout(700);
      }
    }
    report.rows.beforeVisit = {
      odometer: await page.locator('.garage-odometer').innerText(),
      schedule: await page.locator('.garage-schedule').innerText(),
    };
    await shot(page, 'strict-b-before-visit-1280');

    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    const defaultVisitDate = await page.locator('#garage-visit-date').inputValue();
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('42180');
    const boxes = page.locator('.garage-visit-tasks input[type="checkbox"]');
    if (await boxes.count()) await boxes.first().check();
    else await page.locator('#garage-visit-custom').fill('Tire rotation');
    await page.waitForTimeout(350);
    report.rows.visitPreview = {
      defaultVisitDate,
      notices: await page.locator('form[data-editing="visit"] .garage-notice').allInnerTexts(),
      formText: await page.locator('form[data-editing="visit"]').innerText(),
    };
    await shot(page, 'strict-b-visit-preview-1280');
    note('visitPreview', report.rows.visitPreview);
    await visibleSave(page, 'Save visit');
    await page.waitForTimeout(900);
    report.rows.afterVisit = {
      odometer: await page.locator('.garage-odometer').innerText(),
      schedule: await page.locator('.garage-schedule').innerText(),
      vehicle: await page.locator('.garage-vehicle').innerText(),
    };
    await shot(page, 'strict-b-after-visit-1280');

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    report.rows.historyBeforeUndo = {
      text: await page.locator('.garage-history').innerText(),
      undoVisible: await page.getByRole('button', { name: 'Undo last visit' }).count(),
    };
    await shot(page, 'strict-b-history-undo-1280');
    if (report.rows.historyBeforeUndo.undoVisible) {
      await page.getByRole('button', { name: 'Undo last visit' }).click();
      await page.waitForTimeout(900);
    }
    report.rows.afterUndoHistory = await page.locator('.garage-history').innerText().catch(() => '');
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterUndo = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-b-after-undo-1280');

    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    const archive = page.locator('.garage-archive');
    await archive.scrollIntoViewIfNeeded();
    report.rows.archiveBefore = await archive.innerText();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(300);
    report.rows.archivePreview = {
      text: await archive.innerText(),
      dateInputs: await archive.locator('input[type="date"]').count(),
      allDateInputs: await page.locator('input[type="date"]').count(),
    };
    await shot(page, 'strict-b-archive-preview-1280');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterArchive = {
      url: page.url(),
      body: await page.locator('main.garage').innerText(),
      editCount: await page.locator('.garage-readings').getByRole('button', { name: 'Edit' }).count(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      updateReading: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
    };
    await shot(page, 'strict-b-archived-1280');

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.registerAfterArchive = await page.locator('main.garage').innerText();
    await shot(page, 'strict-b-register-after-archive-1280');

    await openNamed(page, hatchName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.restoreBefore = await page.locator('.garage-archive').innerText();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(300);
    report.rows.restorePreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-b-restore-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterRestore = {
      body: await page.locator('main.garage').innerText(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      updateReading: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
    };
    await shot(page, 'strict-b-restored-1280');
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.hatchFirstPaint = await measureReadings(page);
    await shot(page, 'strict-b-hatch-firstpaint-390');
    const last = page.locator('.garage-readings .garage-reading').last();
    if (await last.count()) {
      await last.scrollIntoViewIfNeeded();
      report.rows.hatchAfterScroll = await measureReadings(page);
      await shot(page, 'strict-b-hatch-last-reading-390');
    }
    await context.close();
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-b-g03-run2.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-b-g03-run2.json`);
}
