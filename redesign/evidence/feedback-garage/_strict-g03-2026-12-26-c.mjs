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

async function garageBody(page) {
  return (await page.locator('main.garage').innerText()).replace(/\n{3,}/g, '\n\n');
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
  } else {
    const viewArchived = page.getByRole('button', { name: 'View archived' });
    if (await viewArchived.count()) {
      await viewArchived.first().click();
      await page.waitForTimeout(250);
      const archived = page.locator('.garage-list__link', { hasText: name }).first();
      if (await archived.count()) {
        await archived.click();
        await waitSettled(page);
      }
    }
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return (await page.locator('#garage-vehicle-name').innerText()).trim();
}

async function clickViewArchived(page) {
  const buttons = page.getByRole('button', { name: 'View archived' });
  const count = await buttons.count();
  if (!count) throw new Error('View archived missing');
  await buttons.first().click();
  await page.waitForTimeout(250);
  return count;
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

function isoDates(text) {
  return [...new Set((text.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || []))];
}

function civilDates(text) {
  return [...new Set((text.match(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]{2} \d{1,2}\b/g) || []))];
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
    bodySample: body.slice(0, 2500),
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

async function restoreIfArchived(page, name) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  const body = await garageBody(page);
  if (body.includes(name) && !/Archived/.test(body.split(name)[1]?.slice(0, 80) || '')) {
    const heading = page.locator('#garage-vehicle-name');
    if (await heading.count() && (await heading.innerText()).trim() === name) {
      if (!(await page.getByRole('button', { name: 'Restore vehicle' }).count())) return 'already-active';
    }
  }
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

try {
  // Inventory + ISO/civil + duplicate reminders at 1280
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    const state = await unlockIfNeeded(page);
    report.rows.unlock = { state, url: page.url(), title: await page.title(), body: await garageBody(page) };
    await shot(page, 'strict-c-register-1280');
    note('unlock', report.rows.unlock);

    for (const name of [wagonName, hatchName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      const overview = await dateAudit(page);
      const reminderNames = await page.locator('.garage-schedule .garage-reading__value').allInnerTexts();
      const upcoming = await page.locator('.garage-upcoming .garage-reading__value').allInnerTexts().catch(() => []);
      const readings = await page.locator('.garage-readings .garage-reading__value').allInnerTexts();
      report.rows[`overview-${name}`] = {
        url: page.url(),
        name,
        readings,
        reminderNames,
        upcoming,
        uniqueReminders: [...new Set(reminderNames)],
        duplicateReminderCount: reminderNames.length,
        overview,
      };
      await shot(page, `strict-c-${name === wagonName ? 'wagon' : 'hatch'}-overview-1280`);

      await page.getByRole('link', { name: 'Schedule' }).click();
      await waitSettled(page);
      report.rows[`schedule-${name}`] = await dateAudit(page);
      await shot(page, `strict-c-${name === wagonName ? 'wagon' : 'hatch'}-schedule-1280`);

      await page.getByRole('link', { name: 'History' }).click();
      await waitSettled(page);
      report.rows[`history-${name}`] = await dateAudit(page);
      await shot(page, `strict-c-${name === wagonName ? 'wagon' : 'hatch'}-history-1280`);
    }

    // Duplicate reminder name on wagon if Tire rotation exists, else hatch
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    const beforeDup = await page.locator('.garage-schedule .garage-reading__value').allInnerTexts();
    const addReminder = page.getByRole('button', { name: 'Add reminder' });
    if (await addReminder.count()) {
      await addReminder.click();
      await page.locator('#garage-reminder-name').waitFor();
      const existing = beforeDup[0] || 'Tire rotation';
      await page.locator('#garage-reminder-name').fill(existing);
      await page.locator('#garage-reminder-repeat').selectOption('repeat');
      await page.locator('#garage-reminder-months').fill('6');
      await page.locator('#garage-reminder-distance').fill('5000');
      await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
      await page.locator('#garage-reminder-baseline-value').fill('37000');
      await page.waitForTimeout(250);
      await visibleSave(page, 'Save reminder');
      await page.waitForTimeout(700);
      const afterDup = {
        existing,
        before: beforeDup,
        after: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
        error: await page.locator('.garage-error, [role="alert"], ui-field').allInnerTexts(),
        formOpen: await page.locator('#garage-reminder-name').count(),
        formText: await page.locator('form[data-editing="reminder"]').innerText().catch(() => ''),
      };
      report.rows.duplicateReminderAttempt = afterDup;
      await shot(page, 'strict-c-duplicate-reminder-1280');
      note('duplicateReminderAttempt', afterDup);
      if (afterDup.formOpen) await visibleCancel(page);
    } else {
      report.rows.duplicateReminderAttempt = { skipped: true, before: beforeDup, body: await garageBody(page) };
    }

    // Decrease rejection still held?
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    const lastContext = await page.locator('#garage-last-reading').innerText().catch(() => '');
    await page.locator('#garage-reading-value').fill('1');
    await visibleSave(page, 'Save reading');
    await page.waitForTimeout(300);
    report.rows.decrease = {
      lastContext,
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      fieldError: await page.locator('#garage-reading-value').evaluate((el) => {
        const field = el.closest('ui-field') || el.parentElement;
        return (field?.innerText || '').replace(/\s+/g, ' ').trim();
      }),
      corrections: await page.locator('.garage-corrections').innerText().catch(() => ''),
      focused: await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName),
      formStillOpen: await page.locator('#garage-reading-value').count(),
    };
    await shot(page, 'strict-c-decrease-1280');
    if (report.rows.decrease.formStillOpen) await visibleCancel(page);

    // Archive date confirmation on hatch
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.archiveBefore = await page.locator('.garage-archive').innerText();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(300);
    const archiveDate = page.locator('#garage-archive-on');
    const archivePreview = {
      text: await page.locator('.garage-archive').innerText(),
      dateInputs: await page.locator('.garage-archive input[type="date"]').count(),
      archiveOnValue: await archiveDate.inputValue().catch(() => null),
      pending: await page.locator('.garage-archive li').allInnerTexts(),
    };
    report.rows.archivePreview = archivePreview;
    await shot(page, 'strict-c-archive-preview-1280');
    note('archivePreview', archivePreview);

    if (await archiveDate.count()) {
      await archiveDate.fill('2026-12-20');
      await page.waitForTimeout(150);
      report.rows.archiveDateChanged = await archiveDate.inputValue();
      await shot(page, 'strict-c-archive-date-1280');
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
    };
    await shot(page, 'strict-c-archived-hatch-1280');
    note('afterArchiveHatch', report.rows.afterArchiveHatch);

    // Restore hatch so later last-active tests start from two active cars
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.restorePreviewHatchBefore = await page.locator('.garage-archive').innerText();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(300);
    report.rows.restorePreviewHatch = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-c-restore-preview-hatch-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterRestoreHatch = {
      body: await garageBody(page),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-c-restored-hatch-1280');

    await context.close();
  }

  // 390 last row: wagon and hatch, first paint, show all, scroll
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
      await showAllWagon.click();
      await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.wagonShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-c-wagon-showall-firstpaint-390');
    }
    const lastWagon = page.locator('.garage-readings .garage-reading').last();
    if (await lastWagon.count()) {
      await lastWagon.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.wagonAfterScroll = await measureReadings(page);
      await shot(page, 'strict-c-wagon-last-reading-390');
      await lastWagon.getByRole('button', { name: 'Edit', exact: true }).click();
      await page.waitForTimeout(300);
      report.rows.wagonEdit = {
        heading: await page.locator('h3').allInnerTexts(),
        value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
        date: await page.locator('#garage-reading-date').inputValue().catch(() => null),
      };
      await shot(page, 'strict-c-wagon-edit-390');
      await visibleCancel(page);
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.hatchFirstPaint = await measureReadings(page);
    report.rows.hatchDates390 = await dateAudit(page);
    await shot(page, 'strict-c-hatch-firstpaint-390');
    note('hatchFirstPaint', report.rows.hatchFirstPaint);

    const showAllHatch = page.getByRole('button', { name: /Show all/ });
    if (await showAllHatch.count()) {
      const showAllBox = await measureReadings(page);
      report.rows.hatchShowAllControl = showAllBox.showAll;
      await showAllHatch.click();
      await page.waitForTimeout(250);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.hatchShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-c-hatch-showall-firstpaint-390');
      note('hatchShowAllFirstPaint', report.rows.hatchShowAllFirstPaint);
    }
    const lastHatch = page.locator('.garage-readings .garage-reading').last();
    if (await lastHatch.count()) {
      await lastHatch.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.hatchAfterScroll = await measureReadings(page);
      await shot(page, 'strict-c-hatch-last-reading-390');
      await lastHatch.getByRole('button', { name: 'Edit', exact: true }).click({ timeout: 5000 }).catch((error) => note('hatchEditClickError', { message: String(error) }));
      await page.waitForTimeout(300);
      report.rows.hatchEdit = {
        heading: await page.locator('h3').allInnerTexts(),
        value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
        date: await page.locator('#garage-reading-date').inputValue().catch(() => null),
      };
      await shot(page, 'strict-c-hatch-edit-390');
      if (await page.locator('#garage-reading-value').count()) await visibleCancel(page);
    }

    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    report.rows.keyboardProbe = await page.evaluate(() => ({
      visualViewportHeight: window.visualViewport?.height ?? null,
      innerHeight: window.innerHeight,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      active: document.activeElement?.id || null,
    }));
    report.rows.keyboardProbe.display = process.env.DISPLAY || '';
    await shot(page, 'strict-c-keyboard-probe-390');
    await visibleCancel(page);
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
        variant: el.getAttribute('variant') || el.querySelector('button')?.className || '',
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

    const clicked = await clickViewArchived(page);
    report.rows.afterViewArchived = {
      clicked,
      body: await garageBody(page),
      names: await page.locator('.garage-list__name').allInnerTexts(),
    };
    await shot(page, 'strict-c-archived-list-1280');

    // Restore first archived (not last)
    const firstArchived = (await page.locator('.garage-list__name').allInnerTexts())[0];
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

    // Restore last remaining archived vehicle from View archived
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
      header: await page.locator('ui-page-header, .garage').first().innerText().catch(() => ''),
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
  // Always restore archived vehicles
  try {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.restoreCleanup = {
      hatch: await restoreIfArchived(page, hatchName),
      wagon: await restoreIfArchived(page, wagonName),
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
  await writeFile(`${out}/strict-c-g03-run.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-c-g03-run.json`);
}
