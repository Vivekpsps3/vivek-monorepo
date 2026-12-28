import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const probeName = 'Strict G03 delete probe';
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
  await context.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('dialog', async (dialog) => {
    report.dialogs.push({ type: dialog.type(), message: dialog.message() });
    note('dialog', { message: dialog.message() });
    if (dialog.message() === 'Remove this reading?') {
      await dialog.dismiss();
      return;
    }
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
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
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
  await page.locator('a.garage-list__link, #garage-vehicle-name, [data-garage-add]').first().waitFor({ timeout: 20000 });
  return state;
}

async function garageBody(page) {
  return (await page.locator('main.garage').innerText()).replace(/\n{3,}/g, '\n\n');
}

function isoDates(text) {
  return [...new Set((text.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || []))];
}

async function dateFieldAudit(page) {
  return page.evaluate(() => [...document.querySelectorAll('main.garage input[type="date"]')].map((input) => {
    const field = input.closest('ui-field') || input.parentElement;
    const hint = field?.querySelector('.ui-field__hint')?.textContent?.trim() || '';
    return {
      id: input.id,
      value: input.value,
      hint,
      hintIsCivil: /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]{2} \d{1,2}/.test(hint),
    };
  }));
}

async function shot(page, name) {
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url() });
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
  if (await heading.count() && (await heading.innerText()).trim() === name) return name;
  const link = page.locator('a.garage-list__link', { hasText: name }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  } else if (await page.getByRole('button', { name: 'View archived' }).count()) {
    await page.getByRole('button', { name: 'View archived' }).first().click();
    await page.waitForTimeout(250);
    const archived = page.locator('a.garage-list__link', { hasText: name }).first();
    if (await archived.count()) {
      await archived.click();
      await waitSettled(page);
    }
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return (await page.locator('#garage-vehicle-name').innerText()).trim();
}

async function visibleCancel(page) {
  const dock = page.locator('[aria-label="Editing"] button, .phone-dock.is-editing button').filter({ hasText: 'Cancel' }).first();
  if (await dock.isVisible().catch(() => false)) {
    await dock.click();
    return 'dock';
  }
  const formBtn = page.locator('form [data-edit-cancel]:not(.is-dock-owned)').first();
  if (await formBtn.isVisible().catch(() => false)) {
    await formBtn.click();
    return 'form';
  }
  await page.keyboard.press('Escape');
  return 'escape';
}

async function visibleSave(page, label) {
  const dock = page.locator('[aria-label="Editing"] button, .phone-dock.is-editing button').filter({ hasText: label }).first();
  if (await dock.isVisible().catch(() => false)) {
    await dock.click();
    return 'dock';
  }
  const formBtn = page.locator('form [data-edit-commit]').filter({ hasText: label }).first();
  if (await formBtn.isVisible().catch(() => false)) {
    await formBtn.click();
    return 'form';
  }
  await page.getByRole('button', { name: label }).first().click();
  return 'named';
}

async function restoreIfArchived(page, name) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  try {
    await openNamed(page, name);
  } catch {
    return 'missing';
  }
  if (!(await page.getByRole('button', { name: 'Restore vehicle' }).count())) return 'already-active';
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Restore vehicle' }).click();
  await page.waitForTimeout(250);
  if (await page.getByRole('button', { name: 'Confirm restore' }).count()) {
    await page.getByRole('button', { name: 'Confirm restore' }).click();
  }
  await page.waitForTimeout(800);
  await waitSettled(page);
  return 'restored';
}

try {
  // Precise reminder restore recount + remaining ISO scan + history rows + latest visit
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await openNamed(page, wagonName);
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.wagonScheduleNow = {
      schedule: await page.locator('.garage-schedule').innerText(),
      activeRows: await page.locator('.garage-schedule .garage-reading').evaluateAll((rows) =>
        rows.map((row) => ({
          name: (row.querySelector('.garage-reading__value')?.textContent || '').trim(),
          meta: [...row.querySelectorAll('.garage-list__meta')].map((el) => el.textContent.trim()),
          actions: [...row.querySelectorAll('ui-button, button')].map((el) => (el.textContent || '').trim()).filter(Boolean),
        })),
      ),
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      iso: isoDates(await garageBody(page)),
      facts: await page.locator('.garage-facts').innerText().catch(() => ''),
    };
    await shot(page, 'strict-d-wagon-schedule-after-restore-attempt-1280');

    const restore = page.locator('.garage-schedule .garage-reading').filter({ hasText: 'Archived. History is kept.' }).getByRole('button', { name: 'Restore' });
    if (await restore.count()) {
      await restore.first().click();
      await page.waitForTimeout(700);
      await waitSettled(page);
    }
    report.rows.wagonRestoreRetry = {
      schedule: await page.locator('.garage-schedule').innerText(),
      activeWithActions: await page.locator('.garage-schedule .garage-reading').evaluateAll((rows) =>
        rows.filter((row) => [...row.querySelectorAll('ui-button, button')].some((el) => (el.textContent || '').trim() === 'Archive'))
          .map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
      ),
      archivedRows: await page.locator('.garage-schedule .garage-reading').evaluateAll((rows) =>
        rows.filter((row) => /Archived. History is kept/.test(row.innerText || ''))
          .map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
      ),
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
    };
    await shot(page, 'strict-d-restore-archived-reminder-retry-1280');
    note('wagonRestoreRetry', report.rows.wagonRestoreRetry);

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.locator('.garage-history').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    report.rows.wagonHistoryRows = {
      titles: await page.locator('.garage-history .garage-reading__value').allInnerTexts(),
      history: await page.locator('.garage-history').innerText(),
      iso: isoDates(await page.locator('.garage-history').innerText()),
      factsIso: isoDates(await page.locator('.garage-facts').innerText().catch(() => '')),
    };
    await shot(page, 'strict-d-wagon-history-rows-1280');

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.locator('.garage-history .garage-reading').first().scrollIntoViewIfNeeded();
    report.rows.hatchHistoryRows = {
      titles: await page.locator('.garage-history .garage-reading__value').allInnerTexts(),
      history: await page.locator('.garage-history').innerText(),
      iso: isoDates(await page.locator('.garage-history').innerText()),
    };
    await shot(page, 'strict-d-hatch-history-rows-1280');

    // Latest visit line: log then undo
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    await page.locator('#garage-visit-date').scrollIntoViewIfNeeded();
    report.rows.visitDateField = {
      defaultDate: await page.locator('#garage-visit-date').inputValue(),
      dateFields: await dateFieldAudit(page),
      formTop: await page.locator('form[data-editing="visit"]').innerText(),
      iso: isoDates(await page.locator('form[data-editing="visit"]').innerText()),
    };
    await shot(page, 'strict-d-visit-date-field-1280');
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('42180');
    const tire = page.locator('.garage-visit-tasks label').filter({ hasText: 'Tire rotation' }).locator('input');
    if (await tire.count()) await tire.check();
    await page.waitForTimeout(250);
    await visibleSave(page, 'Save visit');
    await page.waitForTimeout(900);
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'Save anyway' }).count()) {
      await page.getByRole('button', { name: 'Save anyway' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    report.rows.latestVisit = {
      line: await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts(),
      iso: isoDates(await garageBody(page)),
      bodyHasLatest: (await garageBody(page)).includes('Latest visit'),
    };
    await shot(page, 'strict-d-latest-visit-1280');
    note('latestVisit', report.rows.latestVisit);

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.getByRole('button', { name: 'Undo last visit' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterSecondUndo = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-d-after-second-undo-1280');
    await context.close();
  }

  // 390 history last row + keyboard probe
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    report.rows.hatchHistoryFirstPaint390 = {
      titles: await page.locator('.garage-history .garage-reading__value').allInnerTexts(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-d-hatch-history-firstpaint-390');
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
          lastTop: row ? +row.top.toFixed(2) : null,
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
    report.rows.keyboardFormIso = isoDates(await page.locator('form[data-editing="reading"]').innerText());
    await shot(page, 'strict-d-keyboard-probe-390');
    await visibleCancel(page);
    await context.close();
  }

  // Archive date, G07, View archived, restore last
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(300);
    const archiveDate = page.locator('#garage-archive-on');
    report.rows.archivePreview = {
      text: await page.locator('.garage-archive').innerText(),
      archiveOnValue: await archiveDate.inputValue().catch(() => null),
      dateFields: await dateFieldAudit(page),
      pending: await page.locator('.garage-archive li').allInnerTexts(),
      iso: isoDates(await page.locator('.garage-archive').innerText()),
    };
    await shot(page, 'strict-d-archive-preview-1280');
    await archiveDate.fill('2026-12-20');
    await page.waitForTimeout(150);
    report.rows.archiveDateChanged = {
      value: await archiveDate.inputValue(),
      dateFields: await dateFieldAudit(page),
      text: await page.locator('.garage-archive').innerText(),
    };
    await shot(page, 'strict-d-archive-date-1280');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterArchiveHatch = {
      url: page.url(),
      notice: await page.locator('.garage-notice').allInnerTexts(),
      editCount: await page.locator('.garage-readings').getByRole('button', { name: 'Edit' }).count(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      updateReading: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
      iso: isoDates(await garageBody(page)),
      body: await garageBody(page),
    };
    await shot(page, 'strict-d-archived-hatch-top-1280');
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.deleteUi = {
      archiveText: await page.locator('.garage-archive').innerText(),
      phrase: await page.locator('#garage-delete-phrase').count(),
      remove: await page.getByRole('button', { name: 'Remove permanently' }).count(),
    };
    await shot(page, 'strict-d-archived-hatch-delete-1280');
    await page.locator('#garage-delete-phrase').fill('wrong name');
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(400);
    report.rows.deleteWrongPhrase = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      stillThere: await page.locator('#garage-vehicle-name').innerText(),
    };
    await shot(page, 'strict-d-delete-wrong-phrase-1280');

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
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      updateReading: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
    };
    await shot(page, 'strict-d-restored-hatch-1280');

    // Probe permanent delete
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    if (!(await garageBody(page)).includes(probeName)) {
      await page.locator('[data-garage-add]').first().click();
      await page.locator('#garage-name').waitFor();
      await page.locator('#garage-name').fill(probeName);
      await page.locator('#garage-unit').selectOption('mi');
      await page.locator('#garage-currency').fill('USD');
      await page.locator('#garage-zone').fill('America/Los_Angeles');
      await page.getByRole('button', { name: 'Save vehicle' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, probeName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(250);
    if (await page.locator('#garage-archive-on').count()) await page.locator('#garage-archive-on').fill('2026-12-20');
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
    note('afterPermanentDelete', report.rows.afterPermanentDelete);

    for (const name of [hatchName, wagonName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      if (await page.getByRole('button', { name: 'Archive vehicle' }).count()) {
        await page.locator('.garage-archive').scrollIntoViewIfNeeded();
        await page.getByRole('button', { name: 'Archive vehicle' }).click();
        await page.waitForTimeout(250);
        if (await page.locator('#garage-archive-on').count()) await page.locator('#garage-archive-on').fill('2026-12-26');
        await page.getByRole('button', { name: 'Confirm archive' }).click();
        await page.waitForTimeout(900);
        await waitSettled(page);
      }
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    const viewArchivedButtons = await page.getByRole('button', { name: 'View archived' }).evaluateAll((els) =>
      els.map((el) => ({ text: (el.textContent || '').trim(), className: el.className })),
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

    await page.getByRole('button', { name: 'View archived' }).first().click();
    await page.waitForTimeout(250);
    report.rows.afterViewArchived = {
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
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
      body: await garageBody(page),
    };
    await shot(page, 'strict-d-restore-first-from-archived-view-1280');

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'View archived' }).count()) {
      await page.getByRole('button', { name: 'View archived' }).first().click();
      await page.waitForTimeout(250);
    }
    const remaining = await page.locator('.garage-list__name').allInnerTexts();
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
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
      body: await garageBody(page),
      index: await page.locator('.garage-index').innerText().catch(() => ''),
    };
    await shot(page, 'strict-d-restore-last-from-archived-view-1280');
    note('restoreLastFromArchivedView', report.rows.restoreLastFromArchivedView);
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
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.cleanupRegister = {
      body: await garageBody(page),
      links: await listLinks(page),
    };
    for (const name of [wagonName, hatchName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      report.rows[`cleanup-${name}`] = {
        url: page.url(),
        archived: !!(await page.getByRole('button', { name: 'Restore vehicle' }).count()),
        writable: !!(await page.getByRole('button', { name: /Update reading|Add reading/ }).count()),
        schedule: await page.locator('.garage-schedule').innerText().catch(() => ''),
      };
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
  await writeFile(`${out}/strict-d-g03-run2.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-d-g03-run2.json`);
  if (report.crash) process.exitCode = 1;
}
