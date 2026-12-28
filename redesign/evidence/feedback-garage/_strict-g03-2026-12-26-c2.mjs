import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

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
  page.setDefaultTimeout(12000);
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

async function waitSettled(page, timeout = 30000) {
  await page.locator('[data-garage-state]').waitFor({ timeout });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function shot(page, name) {
  await page.waitForTimeout(200);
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

async function garageBody(page) {
  return page.locator('main.garage').innerText();
}

async function clickViewArchived(page) {
  const buttons = page.getByRole('button', { name: 'View archived' });
  const count = await buttons.count();
  if (!count) return 0;
  await buttons.first().click();
  await page.waitForTimeout(250);
  return count;
}

async function openNamed(page, name) {
  await unlockIfNeeded(page);
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count() && (await heading.innerText()).trim() === name) {
    return (await heading.innerText()).trim();
  }
  let link = page.locator('.garage-list__link', { hasText: name }).first();
  if (!(await link.count())) {
    await clickViewArchived(page);
    link = page.locator('.garage-list__link', { hasText: name }).first();
  }
  if (!(await link.count())) {
    const viewActive = page.getByRole('button', { name: 'View active' });
    if (await viewActive.count()) {
      await viewActive.click();
      await page.waitForTimeout(200);
      link = page.locator('.garage-list__link', { hasText: name }).first();
    }
  }
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return (await page.locator('#garage-vehicle-name').innerText()).trim();
}

async function restoreVehicle(page, name) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  await openNamed(page, name);
  const restore = page.getByRole('button', { name: 'Restore vehicle' });
  if (!(await restore.count())) return 'already-active';
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await restore.click();
  await page.waitForTimeout(250);
  const confirm = page.getByRole('button', { name: 'Confirm restore' });
  if (await confirm.count()) await confirm.click();
  await page.waitForTimeout(800);
  await waitSettled(page);
  return (await page.getByRole('button', { name: 'Restore vehicle' }).count()) ? 'still-archived' : 'restored';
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

async function visibleSave(page, label) {
  const formBtn = page.locator('form [data-edit-commit]').filter({ hasText: label }).first();
  if (await formBtn.isVisible().catch(() => false)) {
    await formBtn.click();
    return 'form';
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
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.startRegister = await garageBody(page);
    await shot(page, 'strict-c-start-1280');

    report.rows.restoreHatchStart = await restoreVehicle(page, hatchName);
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.afterHatchRestoreRegister = await garageBody(page);
    await shot(page, 'strict-c-after-hatch-restore-1280');
    note('restoreHatchStart', { result: report.rows.restoreHatchStart, register: report.rows.afterHatchRestoreRegister.slice(0, 400) });

    // Restore archived Tire rotation while an active Tire rotation exists
    await openNamed(page, wagonName);
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    const restoreTask = page.getByRole('button', { name: 'Restore' });
    report.rows.archivedReminderRestoreBefore = {
      restoreCount: await restoreTask.count(),
      schedule: await page.locator('.garage-schedule').innerText(),
    };
    if (await restoreTask.count()) {
      await restoreTask.first().click();
      await page.waitForTimeout(800);
      await waitSettled(page);
      report.rows.archivedReminderRestoreAfter = {
        schedule: await page.locator('.garage-schedule').innerText(),
        names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
        activeEdit: await page.locator('.garage-schedule').getByRole('button', { name: 'Edit' }).count(),
        body: await garageBody(page),
      };
      await shot(page, 'strict-c-restore-archived-reminder-1280');
      note('archivedReminderRestoreAfter', report.rows.archivedReminderRestoreAfter);
    }

    // History ISO capture
    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.locator('.garage-history').scrollIntoViewIfNeeded();
    report.rows.wagonHistory = await page.locator('.garage-history').innerText();
    await shot(page, 'strict-c-wagon-history-rows-1280');

    // Archive date confirmation on restored hatch
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.archiveBefore = await page.locator('.garage-archive').innerText();
    const archiveBtn = page.getByRole('button', { name: 'Archive vehicle' });
    if (!(await archiveBtn.count())) {
      report.rows.archivePreview = { missingArchiveButton: true, body: await garageBody(page) };
    } else {
      await archiveBtn.click();
      await page.waitForTimeout(300);
      const date = page.locator('#garage-archive-on');
      report.rows.archivePreview = {
        text: await page.locator('.garage-archive').innerText(),
        dateInputs: await page.locator('.garage-archive input[type="date"]').count(),
        archiveOnValue: await date.inputValue().catch(() => null),
        pending: await page.locator('.garage-archive li').allInnerTexts(),
        resolvedCivilNearDate: await page.locator('.garage-archive').innerText(),
      };
      await shot(page, 'strict-c-archive-preview-1280');
      note('archivePreview', report.rows.archivePreview);
      if (await date.count()) {
        await date.fill('2026-12-20');
        report.rows.archiveDateChanged = await date.inputValue();
        await shot(page, 'strict-c-archive-date-1280');
      }
      await page.getByRole('button', { name: 'Confirm archive' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
      report.rows.afterArchiveHatch = {
        body: await garageBody(page),
        notice: await page.locator('.garage-notice').allInnerTexts(),
        editCount: await page.locator('.garage-readings').getByRole('button', { name: 'Edit' }).count(),
        logService: await page.getByRole('button', { name: 'Log service' }).count(),
      };
      await shot(page, 'strict-c-archived-hatch-custom-date-1280');
      note('afterArchiveHatch', report.rows.afterArchiveHatch);

      await page.locator('.garage-archive').scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: 'Restore vehicle' }).click();
      await page.waitForTimeout(250);
      report.rows.restorePreviewHatch = await page.locator('.garage-archive').innerText();
      await shot(page, 'strict-c-restore-preview-hatch-1280');
      await page.getByRole('button', { name: 'Confirm restore' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
      report.rows.afterRestoreHatch = await garageBody(page);
      await shot(page, 'strict-c-restored-hatch-1280');
    }

    // G04 reminder preview on hatch if no reminder
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    const hatchSchedule = await page.locator('.garage-schedule').innerText();
    report.rows.hatchScheduleBeforeReminder = hatchSchedule;
    if (/No reminders yet/.test(hatchSchedule) || !(await page.locator('.garage-schedule .garage-reading__value').count())) {
      await page.getByRole('button', { name: 'Add reminder' }).click();
      await page.locator('#garage-reminder-name').waitFor();
      report.rows.blankReminder = {
        name: await page.locator('#garage-reminder-name').inputValue(),
        months: await page.locator('#garage-reminder-months').inputValue(),
        distance: await page.locator('#garage-reminder-distance').inputValue(),
        formText: await page.locator('form[data-editing="reminder"]').innerText(),
      };
      await page.locator('#garage-reminder-name').fill('Tire rotation');
      await page.locator('#garage-reminder-repeat').selectOption('repeat');
      await page.locator('#garage-reminder-months').fill('6');
      await page.locator('#garage-reminder-distance').fill('5000');
      await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
      await page.locator('#garage-reminder-baseline-value').fill('37000');
      await page.waitForTimeout(300);
      report.rows.reminderPreview = {
        notices: await page.locator('form[data-editing="reminder"] .garage-notice').allInnerTexts(),
        formText: await page.locator('form[data-editing="reminder"]').innerText(),
      };
      await shot(page, 'strict-c-reminder-preview-1280');
      await visibleSave(page, 'Save reminder');
      await page.waitForTimeout(800);
      report.rows.afterReminderSave = await page.locator('.garage-schedule').innerText();
      await shot(page, 'strict-c-reminder-saved-1280');
    } else {
      report.rows.reminderPreview = { alreadyPresent: hatchSchedule };
    }

    // Duplicate reminder on hatch
    if (await page.getByRole('button', { name: 'Add reminder' }).count()) {
      await page.getByRole('button', { name: 'Add reminder' }).click();
      await page.locator('#garage-reminder-name').waitFor();
      await page.locator('#garage-reminder-name').fill('Tire rotation');
      await page.locator('#garage-reminder-repeat').selectOption('repeat');
      await page.locator('#garage-reminder-months').fill('6');
      await page.locator('#garage-reminder-distance').fill('5000');
      await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
      await page.locator('#garage-reminder-baseline-value').fill('37000');
      await visibleSave(page, 'Save reminder');
      await page.waitForTimeout(500);
      report.rows.hatchDuplicateReminder = {
        formOpen: await page.locator('#garage-reminder-name').count(),
        formText: await page.locator('form[data-editing="reminder"]').innerText().catch(() => ''),
        names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
      };
      await shot(page, 'strict-c-hatch-duplicate-reminder-1280');
      if (report.rows.hatchDuplicateReminder.formOpen) await visibleCancel(page);
    }

    await context.close();
  }

  // 390 last-row checks
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.wagonFirstPaint = await measureReadings(page);
    await shot(page, 'strict-c-wagon-firstpaint-390');
    note('wagonFirstPaint', report.rows.wagonFirstPaint);
    const showAllWagon = page.getByRole('button', { name: /Show all/ });
    if (await showAllWagon.count()) {
      report.rows.wagonShowAllVisible = await measureReadings(page);
      await showAllWagon.click();
      await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.wagonShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-c-wagon-showall-firstpaint-390');
    }
    const lastWagon = page.locator('.garage-readings .garage-reading').last();
    await lastWagon.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    report.rows.wagonAfterScroll = await measureReadings(page);
    await shot(page, 'strict-c-wagon-last-reading-390');
    await lastWagon.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.waitForTimeout(250);
    report.rows.wagonEdit = {
      heading: await page.locator('h3').allInnerTexts(),
      value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
    };
    await shot(page, 'strict-c-wagon-edit-390');
    await visibleCancel(page);

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.hatchFirstPaint = await measureReadings(page);
    report.rows.hatchBody390 = await garageBody(page);
    await shot(page, 'strict-c-hatch-firstpaint-390');
    note('hatchFirstPaint', report.rows.hatchFirstPaint);
    const showAllHatch = page.getByRole('button', { name: /Show all/ });
    if (await showAllHatch.count()) {
      report.rows.hatchShowAllControlFirstPaint = (await measureReadings(page)).showAll;
      await shot(page, 'strict-c-hatch-showall-control-390');
      await showAllHatch.click();
      await page.waitForTimeout(250);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.hatchShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-c-hatch-showall-firstpaint-390');
      note('hatchShowAllFirstPaint', report.rows.hatchShowAllFirstPaint);
    }
    const lastHatch = page.locator('.garage-readings .garage-reading').last();
    await lastHatch.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    report.rows.hatchAfterScroll = await measureReadings(page);
    await shot(page, 'strict-c-hatch-last-reading-390');
    await lastHatch.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.waitForTimeout(250);
    report.rows.hatchEdit = {
      heading: await page.locator('h3').allInnerTexts(),
      value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
      date: await page.locator('#garage-reading-date').inputValue().catch(() => null),
    };
    await shot(page, 'strict-c-hatch-edit-390');
    if (await page.locator('#garage-reading-value').count()) await visibleCancel(page);

    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    report.rows.keyboardProbe = await page.evaluate(() => ({
      visualViewportHeight: window.visualViewport?.height ?? null,
      innerHeight: window.innerHeight,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      active: document.activeElement?.id || null,
      todayCopy: document.body.innerText.includes('Today in this vehicle'),
    }));
    report.rows.keyboardProbe.display = process.env.DISPLAY || '';
    report.rows.phoneReadingFormDates = await page.locator('form[data-editing="reading"]').innerText();
    await shot(page, 'strict-c-keyboard-probe-390');
    await visibleCancel(page);

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.locator('.garage-history').scrollIntoViewIfNeeded();
    report.rows.hatchHistory390 = await page.locator('.garage-history').innerText();
    await shot(page, 'strict-c-hatch-history-390');
    await context.close();
  }

  // Archive both, View archived uniqueness, restore last archived
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);

    for (const name of [hatchName, wagonName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      if (await page.getByRole('button', { name: 'Archive vehicle' }).count()) {
        await page.locator('.garage-archive').scrollIntoViewIfNeeded();
        await page.getByRole('button', { name: 'Archive vehicle' }).click();
        await page.waitForTimeout(250);
        const date = page.locator('#garage-archive-on');
        if (await date.count()) await date.fill('2026-12-25');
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
      })),
    );
    report.rows.lastActiveEmpty = {
      body: await garageBody(page),
      viewArchivedCount: viewArchivedButtons.length,
      viewArchivedButtons,
      addVehicle: await page.getByRole('button', { name: 'Add vehicle' }).count(),
    };
    await shot(page, 'strict-c-no-active-1280');
    note('lastActiveEmpty', report.rows.lastActiveEmpty);

    await clickViewArchived(page);
    report.rows.afterViewArchived = {
      body: await garageBody(page),
      names: await page.locator('.garage-list__name').allInnerTexts(),
    };
    await shot(page, 'strict-c-archived-list-1280');

    const archivedNames = await page.locator('.garage-list__name').allInnerTexts();
    const firstArchived = archivedNames[0];
    await openNamed(page, firstArchived);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restoreFirstPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-c-restore-first-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoreFirstFromArchivedView = {
      name: firstArchived,
      url: page.url(),
      body: await garageBody(page),
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
      index: await page.locator('.garage-index').innerText().catch(() => ''),
    };
    await shot(page, 'strict-c-restore-first-from-archived-view-1280');
    note('restoreFirstFromArchivedView', report.rows.restoreFirstFromArchivedView);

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
    report.rows.restoreLastPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-c-restore-last-preview-1280');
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
    await shot(page, 'strict-c-restore-last-from-archived-view-1280');
    note('restoreLastFromArchivedView', report.rows.restoreLastFromArchivedView);

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.finalRegister = await garageBody(page);
    await shot(page, 'strict-c-final-register-1280');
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
      hatch: await restoreVehicle(page, hatchName),
      wagon: await restoreVehicle(page, wagonName),
    };
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.cleanupRegister = await garageBody(page);
    await shot(page, 'strict-c-cleanup-register-1280');
    await context.close();
  } catch (cleanupError) {
    report.cleanupCrash = { message: String(cleanupError), stack: cleanupError?.stack };
    note('cleanupCrash', report.cleanupCrash);
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-c-g03-run2.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-c-g03-run2.json`);
}
