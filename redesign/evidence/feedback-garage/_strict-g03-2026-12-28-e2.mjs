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

async function newPage(viewport) {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'UTC',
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
    note('dialog', { type: dialog.type(), message: dialog.message() });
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

async function shot(page, name) {
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url(), title: await page.title() });
}

async function unlockIfNeeded(page) {
  await waitSettled(page);
  const state = await page.locator('[data-garage-state]').getAttribute('data-garage-state');
  if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').waitFor({ timeout: 10000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled(page);
  }
  await page.locator('a.garage-list__link, #garage-vehicle-name, [data-garage-add]').first().waitFor({ timeout: 20000 });
}

async function garageBody(page) {
  return (await page.locator('main.garage').innerText()).replace(/\n{3,}/g, '\n\n');
}

function isoDates(text) {
  return [...new Set((text.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || []))];
}

async function dateFieldAudit(page) {
  return page.evaluate(() => {
    const fields = [...document.querySelectorAll('main.garage input[type="date"]')];
    return fields.map((input) => {
      const field = input.closest('ui-field') || input.parentElement;
      const hint = field?.querySelector('.ui-field__hint')?.textContent?.trim() || '';
      return { id: input.id, value: input.value, hint };
    });
  });
}

async function visibleSave(page, label) {
  const formBtn = page.locator('form [data-edit-commit]').filter({ hasText: label }).first();
  if (await formBtn.isVisible().catch(() => false) && !(await formBtn.getAttribute('aria-hidden') === 'true')) {
    await formBtn.click();
    return;
  }
  const dock = page.locator('[aria-label="Editing"] button, .phone-dock button').filter({ hasText: label }).first();
  if (await dock.isVisible().catch(() => false)) {
    await dock.click();
    return;
  }
  await page.getByRole('button', { name: label }).first().click();
}

async function visibleCancel(page) {
  const dock = page.locator('[aria-label="Editing"] button, .phone-dock.is-editing button').filter({ hasText: 'Cancel' }).first();
  if (await dock.isVisible().catch(() => false)) {
    await dock.click();
    return;
  }
  const formBtn = page.locator('form [data-edit-cancel]:not([aria-hidden="true"])').first();
  if (await formBtn.isVisible().catch(() => false)) await formBtn.click();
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
    await page.locator('a.garage-list__link', { hasText: name }).first().click();
    await waitSettled(page);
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

try {
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    if (await page.locator('#garage-reading-value').count()) await visibleCancel(page);

    for (const [name, slug] of [[wagonName, 'wagon'], [hatchName, 'hatch']]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      await page.getByRole('link', { name: 'Schedule' }).click();
      await page.locator('.garage-schedule').waitFor();
      await page.locator('.garage-schedule').scrollIntoViewIfNeeded();
      report.rows[`scheduleScroll-${slug}`] = {
        text: await page.locator('.garage-schedule').innerText(),
        iso: isoDates(await page.locator('.garage-schedule').innerText()),
      };
      await shot(page, `strict-e-${slug}-schedule-rows-1280`);

      await page.getByRole('link', { name: 'History' }).click();
      await page.locator('.garage-history').waitFor();
      await page.locator('.garage-history').scrollIntoViewIfNeeded();
      report.rows[`historyScroll-${slug}`] = {
        text: await page.locator('.garage-history').innerText(),
        titles: await page.locator('.garage-history .garage-reading__value').allInnerTexts(),
        iso: isoDates(await page.locator('.garage-history').innerText()),
      };
      await shot(page, `strict-e-${slug}-history-rows-scrolled-1280`);
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.locator('.garage-facts').scrollIntoViewIfNeeded();
    report.rows.hatchFacts = await page.locator('.garage-facts').innerText();
    await shot(page, 'strict-e-hatch-acquired-facts-scrolled-1280');
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    if (await page.locator('#garage-reading-value').count()) await visibleCancel(page);
    await page.getByRole('link', { name: 'History' }).click();
    await page.locator('.garage-history').waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    report.rows.hatchHistory390 = await page.locator('.garage-history').innerText();
    await shot(page, 'strict-e-hatch-history-firstpaint-390');
    const lastHistory = page.locator('.garage-history .garage-reading').last();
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
    await shot(page, 'strict-e-hatch-history-last-390');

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
    await shot(page, 'strict-e-keyboard-probe-390');
    await visibleCancel(page);
    await context.close();
  }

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
      dateInputs: await archiveDate.count(),
      archiveOnValue: await archiveDate.inputValue().catch(() => null),
      dateFields: await dateFieldAudit(page),
      pending: await page.locator('.garage-archive li').allInnerTexts(),
    };
    await shot(page, 'strict-e-archive-preview-1280');
    if (!(await archiveDate.count())) fail('archive-date-missing', 'Archive preview had no archive date field');
    if (await archiveDate.count()) {
      await archiveDate.fill('2026-12-20');
      await page.waitForTimeout(150);
      report.rows.archiveDateChanged = {
        value: await archiveDate.inputValue(),
        dateFields: await dateFieldAudit(page),
        text: await page.locator('.garage-archive').innerText(),
      };
      await shot(page, 'strict-e-archive-date-civil-1280');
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
    await shot(page, 'strict-e-archived-hatch-1280');
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    const hatchDeleteText = await page.locator('.garage-archive').innerText();
    report.rows.deleteUi = {
      archiveText: hatchDeleteText,
      phrase: await page.locator('#garage-delete-phrase').count(),
      remove: await page.getByRole('button', { name: 'Remove permanently' }).count(),
      hasReadingCount: /\d+\s+readings?/.test(hatchDeleteText),
      hasVisitCount: /\d+\s+visits?/.test(hatchDeleteText),
      hasReminderCount: /\d+\s+reminders?/.test(hatchDeleteText),
      suggestsBackup: /backup/i.test(hatchDeleteText),
      iso: isoDates(hatchDeleteText + '\n' + (report.rows.afterArchiveHatch.archivedNotice || []).join('\n')),
    };
    await shot(page, 'strict-e-archived-hatch-delete-1280');
    if (!report.rows.deleteUi.hasReadingCount || !report.rows.deleteUi.hasVisitCount || !report.rows.deleteUi.hasReminderCount) {
      fail('permanent-delete-missing-counts', hatchDeleteText);
    }
    if (!report.rows.deleteUi.suggestsBackup) fail('permanent-delete-no-backup', hatchDeleteText);
    if (!/4 readings/.test(hatchDeleteText) || !/0 visits/.test(hatchDeleteText) || !/1 reminder/.test(hatchDeleteText)) {
      fail('permanent-delete-wrong-counts', hatchDeleteText);
    }
    await page.locator('#garage-delete-phrase').fill('wrong name');
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(400);
    report.rows.deleteWrongPhrase = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      stillThere: await page.locator('#garage-vehicle-name').innerText(),
    };
    await shot(page, 'strict-e-delete-wrong-phrase-1280');
    if (report.rows.deleteWrongPhrase.stillThere !== hatchName) fail('wrong-phrase-deleted', 'Wrong phrase removed the hatch');

    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(300);
    report.rows.restorePreviewHatch = { text: await page.locator('.garage-archive').innerText() };
    await shot(page, 'strict-e-restore-preview-hatch-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterRestoreHatch = {
      body: await garageBody(page),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-e-restored-hatch-1280');

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    if (!(await garageBody(page)).includes(probeName)) {
      await page.locator('[data-garage-add]').first().click();
      await page.locator('#garage-name').waitFor();
      await page.locator('#garage-name').fill(probeName);
      await page.locator('#garage-unit').selectOption('mi');
      await page.locator('#garage-currency').fill('USD');
      await page.locator('#garage-zone').fill('UTC');
      await page.getByRole('button', { name: 'Save vehicle' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    await openNamed(page, probeName);
    if (!(await page.locator('.garage-readings .garage-reading').count())) {
      await page.getByRole('button', { name: /Add reading|Update reading/ }).click();
      await page.locator('#garage-reading-value').waitFor();
      await page.locator('#garage-reading-date').fill('2026-12-12');
      await page.locator('#garage-reading-value').fill('100');
      await visibleSave(page, 'Save reading');
      await page.waitForTimeout(700);
      await waitSettled(page);
      await page.getByRole('button', { name: 'Update reading' }).click();
      await page.locator('#garage-reading-value').waitFor();
      await page.locator('#garage-reading-date').fill('2026-12-12');
      await page.locator('#garage-reading-value').fill('100');
      await visibleSave(page, 'Save reading');
      await page.waitForTimeout(700);
      await waitSettled(page);
    }
    await page.getByRole('link', { name: 'Schedule' }).click();
    await page.locator('.garage-schedule').waitFor();
    if (!(await page.locator('.garage-schedule').innerText()).includes('Tire rotation')) {
      await page.getByRole('button', { name: 'Add reminder' }).first().click();
      await page.locator('#garage-reminder-name').waitFor();
      await page.locator('#garage-reminder-name').fill('Tire rotation');
      await page.locator('#garage-reminder-repeat').selectOption('repeat');
      await page.locator('#garage-reminder-months').fill('6');
      await page.locator('#garage-reminder-distance').fill('5000');
      await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
      await page.locator('#garage-reminder-baseline-value').fill('100');
      await visibleSave(page, 'Save reminder');
      await page.waitForTimeout(800);
      await waitSettled(page);
    }
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('100');
    const probeTire = page.locator('.garage-visit-tasks label').filter({ hasText: 'Tire rotation' }).locator('input');
    if (await probeTire.count()) await probeTire.check();
    await visibleSave(page, 'Save visit');
    await page.waitForTimeout(900);
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'Save anyway' }).count()) {
      await page.getByRole('button', { name: 'Save anyway' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }

    await page.getByRole('button', { name: 'Record meter replacement' }).click();
    await page.locator('#garage-replace-opening').waitFor();
    await page.locator('#garage-replace-date').fill('2026-12-20');
    await page.locator('#garage-replace-opening').fill('10');
    report.rows.probeReplacementForm = {
      dateFields: await dateFieldAudit(page),
      formText: await page.locator('form[data-editing="replacement"]').innerText(),
    };
    await visibleSave(page, 'Save replacement');
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.probeReplacementGap = {
      body: await garageBody(page),
      gap: await page.locator('.garage-notice').allInnerTexts(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-e-probe-meter-gap-1280');
    if (!(report.rows.probeReplacementGap.gap || []).some((t) => /Continuity stays unknown|Meter replaced/i.test(t))) {
      fail('meter-gap-missing', JSON.stringify(report.rows.probeReplacementGap));
    }

    report.rows.probeBeforeArchive = {
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      body: await garageBody(page),
    };
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(250);
    if (await page.locator('#garage-archive-on').count()) await page.locator('#garage-archive-on').fill('2026-12-20');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    const probeArchiveText = await page.locator('.garage-archive').innerText();
    report.rows.probeArchived = {
      notice: await page.locator('.garage-notice').allInnerTexts(),
      archiveText: probeArchiveText,
      hasReadingCount: /\d+\s+readings?/.test(probeArchiveText),
      hasVisitCount: /\d+\s+visits?/.test(probeArchiveText),
      hasReminderCount: /\d+\s+reminders?/.test(probeArchiveText),
      suggestsBackup: /backup/i.test(probeArchiveText),
    };
    await shot(page, 'strict-e-probe-archived-1280');
    if (!report.rows.probeArchived.hasReadingCount || !report.rows.probeArchived.hasVisitCount || !report.rows.probeArchived.hasReminderCount) {
      fail('probe-delete-missing-counts', probeArchiveText);
    }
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
    await shot(page, 'strict-e-after-permanent-delete-1280');
    if (!report.rows.afterPermanentDelete.probeGone) fail('probe-not-deleted', afterDeleteBody);

    for (const name of [hatchName, wagonName]) {
      await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
      await openNamed(page, name);
      if (await page.getByRole('button', { name: 'Archive vehicle' }).count()) {
        await page.locator('.garage-archive').scrollIntoViewIfNeeded();
        await page.getByRole('button', { name: 'Archive vehicle' }).click();
        await page.waitForTimeout(250);
        if (await page.locator('#garage-archive-on').count()) await page.locator('#garage-archive-on').fill('2026-12-28');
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
    };
    await shot(page, 'strict-e-no-active-1280');
    if (report.rows.lastActiveEmpty.viewArchivedCount !== 1) {
      fail('duplicate-view-archived', `View archived count ${report.rows.lastActiveEmpty.viewArchivedCount}`);
    }

    await clickViewArchived(page);
    report.rows.afterViewArchived = {
      body: await garageBody(page),
      links: await listLinks(page),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-e-archived-list-1280');

    const firstArchived = (await page.locator('.garage-list__name').allInnerTexts())[0];
    await openNamed(page, firstArchived);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restoreFirstPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-e-restore-first-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoreFirstFromArchivedView = {
      name: firstArchived,
      url: page.url(),
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
    };
    await shot(page, 'strict-e-restore-first-from-archived-view-1280');

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'View archived' }).count()) await clickViewArchived(page);
    const remaining = await page.locator('.garage-list__name').allInnerTexts();
    report.rows.beforeLastRestore = { remaining, body: await garageBody(page) };
    const lastName = remaining.find((name) => name !== firstArchived) || remaining[0];
    await openNamed(page, lastName);
    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restoreLastPreview = { text: await page.locator('.garage-archive').innerText() };
    await shot(page, 'strict-e-restore-last-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoreLastFromArchivedView = {
      name: lastName,
      url: page.url(),
      body: await garageBody(page),
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-e-restore-last-from-archived-view-1280');
    if (report.rows.restoreLastFromArchivedView.unreadable) {
      fail('restore-last-unreadable', report.rows.restoreLastFromArchivedView.body);
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.finalRegister = {
      body: await garageBody(page),
      links: await listLinks(page),
      wagonActive: (await garageBody(page)).includes(wagonName),
      hatchActive: (await garageBody(page)).includes(hatchName),
      probeGone: !(await garageBody(page)).includes(probeName),
      title: await page.title(),
      url: page.url(),
    };
    await shot(page, 'strict-e-final-cleanup-1280');
    await openNamed(page, hatchName);
    await shot(page, 'strict-e-end-hatch-1280');
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    await shot(page, 'strict-e-end-register-1280');
    await context.close();
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
  fail('review-crash', String(error));
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-e-g03-run2.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('DEFECTS', JSON.stringify(report.defects, null, 2));
  console.log('WROTE', `${out}/strict-e-g03-run2.json`);
}
