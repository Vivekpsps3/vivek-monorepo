import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire('/home/vivek/Deployments/vivek-visual-redesign/package.json');
const { chromium } = require('playwright');

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const wagonName = 'Strict F wagon';
const hatchName = 'Strict F hatch';
const probeName = 'Strict F delete probe';
const GAR_RE = /^gar_[A-Za-z0-9_-]{22}$/;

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
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => note('pageerror', { message: error.message }));
  page.on('dialog', async (dialog) => {
    const entry = { type: dialog.type(), message: dialog.message() };
    report.dialogs.push(entry);
    note('dialog', entry);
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
  await page.locator('a.garage-list__link, #garage-vehicle-name, [data-garage-add], h2').first().waitFor({ timeout: 20000 });
  return state;
}

async function garageBody(page) {
  return (await page.locator('main.garage').innerText()).replace(/\n{3,}/g, '\n\n');
}

function isoDates(text) {
  return [...new Set((text.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || []))];
}

function vehicleIdFromUrl(url) {
  try {
    return new URL(url).searchParams.get('v');
  } catch {
    return null;
  }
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

async function visibleSave(page, label) {
  const dock = page.locator('.phone-dock.is-editing button, nav[aria-label="Editing"] button').filter({ hasText: label }).first();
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

async function addVehicle(page, name, extras = {}) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  const body = await garageBody(page);
  if (body.includes(name)) {
    await openNamed(page, name);
    return { created: false, url: page.url(), id: vehicleIdFromUrl(page.url()) };
  }
  const add = page.locator('[data-garage-add]').first();
  if (await add.count()) await add.click();
  else await page.getByRole('button', { name: 'Add vehicle' }).first().click();
  await page.locator('#garage-name').waitFor({ timeout: 10000 });
  await page.locator('#garage-name').fill(name);
  await page.locator('#garage-unit').selectOption(extras.unit || 'mi');
  await page.locator('#garage-currency').fill(extras.currency || 'USD');
  await page.locator('#garage-zone').fill(extras.zone || 'UTC');
  await shot(page, extras.shot || `strict-f-add-${name.replace(/\s+/g, '-').toLowerCase()}-1280`);
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForTimeout(900);
  await waitSettled(page);
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return { created: true, url: page.url(), id: vehicleIdFromUrl(page.url()), heading: (await page.locator('#garage-vehicle-name').innerText()).trim() };
}

async function addReading(page, spec) {
  await page.getByRole('button', { name: /Update reading|Add reading/ }).first().click();
  await page.locator('#garage-reading-value').waitFor();
  if (spec.date) await page.locator('#garage-reading-date').fill(spec.date);
  if (spec.value != null) await page.locator('#garage-reading-value').fill(String(spec.value));
  if (spec.unit && (await page.locator('#garage-reading-unit').count())) {
    await page.locator('#garage-reading-unit').selectOption(spec.unit);
  }
  await visibleSave(page, 'Save reading');
  await page.waitForTimeout(700);
  await waitSettled(page);
}

async function addReminder(page, spec) {
  await page.getByRole('button', { name: 'Add reminder' }).first().click();
  await page.locator('#garage-reminder-name').waitFor();
  await page.locator('#garage-reminder-name').fill(spec.name);
  await page.locator('#garage-reminder-repeat').selectOption(spec.repeat || 'once');
  if (spec.firstDueOn) await page.locator('#garage-reminder-first-on').fill(spec.firstDueOn);
  await visibleSave(page, 'Save reminder');
  await page.waitForTimeout(800);
  await waitSettled(page);
}

async function persist() {
  report.endedAt = new Date().toISOString();
  await writeFile(`${out}/strict-f-g03-run2.json`, JSON.stringify(report, null, 2));
}

try {
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await openNamed(page, wagonName);
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    const replaceBtn = page.getByRole('button', { name: 'Record meter replacement' });
    report.rows.replacementReachable = {
      count: await replaceBtn.count(),
      visible: await replaceBtn.first().isVisible().catch(() => false),
      odometer: await page.locator('.garage-odometer').innerText(),
    };
    await shot(page, 'strict-f-replacement-reachable-1280');
    if (!report.rows.replacementReachable.count) fail('meter-replacement-unreachable', JSON.stringify(report.rows.replacementReachable));
    if (report.rows.replacementReachable.count) {
      await replaceBtn.click();
      await page.locator('#garage-replace-opening').waitFor();
      await page.locator('#garage-replace-date').fill('2026-12-20');
      await page.locator('#garage-replace-opening').fill('10');
      report.rows.replacementForm = {
        dateFields: await dateFieldAudit(page),
        formText: await page.locator('form[data-editing="replacement"]').innerText(),
      };
      await shot(page, 'strict-f-replacement-form-1280');
      await visibleSave(page, 'Save replacement');
      await page.waitForTimeout(900);
      await waitSettled(page);
      report.rows.replacementGap = {
        odometer: await page.locator('.garage-odometer').innerText(),
        notice: await page.locator('.garage-notice').allInnerTexts(),
        iso: isoDates(await garageBody(page)),
      };
      await shot(page, 'strict-f-meter-gap-1280');
      const gapText = report.rows.replacementGap.odometer + '\n' + report.rows.replacementGap.notice.join('\n');
      if (!/Continuity stays unknown/.test(gapText)) fail('meter-gap', gapText);
      if (!/Sunday, Dec 20/.test(gapText)) fail('meter-gap-iso-or-missing-civil', gapText);
      const reverse = page.getByRole('button', { name: 'Reverse replacement' });
      report.rows.reversePresent = await reverse.count();
      if (await reverse.count()) {
        await reverse.click();
        await page.waitForTimeout(900);
        await waitSettled(page);
        report.rows.replacementReversed = {
          odometer: await page.locator('.garage-odometer').innerText(),
          readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
        };
        await shot(page, 'strict-f-replacement-reversed-1280');
        if (/Meter replaced/.test(report.rows.replacementReversed.odometer)) {
          fail('replacement-not-reversed', report.rows.replacementReversed.odometer);
        }
      } else {
        fail('replacement-reverse-missing', 'Reverse replacement was not offered');
      }
    }

    await page.locator('.garage-upcoming').scrollIntoViewIfNeeded().catch(() => {});
    report.rows.wagonComingUp1280 = {
      heading: await page.locator('#garage-upcoming-title').innerText().catch(() => ''),
      names: await page.locator('.garage-upcoming .garage-reading__value').allInnerTexts().catch(() => []),
      summaries: await page.locator('.garage-upcoming .garage-list__meta').allInnerTexts().catch(() => []),
      text: await page.locator('.garage-upcoming').innerText().catch(() => ''),
    };
    await shot(page, 'strict-f-wagon-coming-up-scrolled-1280');
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage?v=gar_RU0WdWgaCBDZ49VT1JPaIw`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await openNamed(page, wagonName);
    report.rows.layout390 = await page.evaluate(() => {
      const box = (sel) => {
        const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80), top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2) };
      };
      const addReminder = [...document.querySelectorAll('ui-button, button')].find((el) => (el.textContent || '').trim() === 'Add reminder');
      return {
        name: box('#garage-vehicle-name'),
        tabs: box('.garage-tabs'),
        addReminder: box(addReminder),
        odometer: box('.garage-odometer'),
        readings: box('.garage-readings'),
        comingUp: box('.garage-upcoming'),
        facts: box('.garage-facts'),
      };
    });
    await shot(page, 'strict-f-wagon-layout-390');
    const layout = report.rows.layout390;
    if (layout.addReminder && layout.odometer && layout.addReminder.top < layout.odometer.top) {
      fail('390-add-reminder-before-odometer', JSON.stringify(layout));
    }
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await openNamed(page, hatchName);
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.archivePreview = {
      text: await page.locator('.garage-archive').innerText(),
      date: await page.locator('#garage-archive-on').inputValue().catch(() => ''),
      dateFields: await dateFieldAudit(page),
      pending: await page.locator('.garage-archive li').allInnerTexts(),
    };
    await shot(page, 'strict-f-archive-preview-1280');
    if (!(await page.locator('#garage-archive-on').count())) fail('archive-date-missing', 'Archive date confirmation was missing');
    await page.locator('#garage-archive-on').fill('2026-12-20');
    await page.waitForTimeout(150);
    report.rows.archiveDateChanged = {
      date: await page.locator('#garage-archive-on').inputValue(),
      dateFields: await dateFieldAudit(page),
      hint: await page.locator('#garage-archive-on').evaluate((el) => el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || ''),
    };
    await shot(page, 'strict-f-archive-date-civil-hint-1280');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterArchiveHatch = {
      body: await garageBody(page),
      notice: await page.locator('.garage-notice').allInnerTexts(),
      editCount: await page.getByRole('button', { name: 'Edit' }).count(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
      deleteInside: await page.locator('.garage-archive #garage-delete-phrase').count(),
      archiveText: await page.locator('.garage-archive').innerText(),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-f-archived-hatch-1280');
    const archiveBody = report.rows.afterArchiveHatch.body;
    if (!/Archived on Sunday, Dec 20/.test(archiveBody)) fail('archive-date-not-written', archiveBody.slice(0, 900));
    if (report.rows.afterArchiveHatch.logService) fail('archived-writable', 'Log service remained on archived hatch');
    const deleteBlock = report.rows.afterArchiveHatch.archiveText;
    if (!/\d+ readings?, \d+ visits?, and \d+ reminders? will be removed/.test(deleteBlock)) fail('delete-counts-missing', deleteBlock);
    if (!/Export a backup first/.test(deleteBlock)) fail('delete-backup-missing', deleteBlock);
    if (!/Type the vehicle name to remove it/.test(deleteBlock)) fail('delete-phrase-missing', deleteBlock);
    if (isoDates(archiveBody).length) fail('archive-iso', isoDates(archiveBody).join(', '));

    await page.locator('#garage-delete-phrase').fill('wrong name');
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(400);
    report.rows.deleteWrongPhrase = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      stillThere: (await page.locator('#garage-vehicle-name').innerText().catch(() => '')).trim(),
    };
    await shot(page, 'strict-f-delete-wrong-phrase-1280');
    if (report.rows.deleteWrongPhrase.stillThere !== hatchName) fail('wrong-phrase-deleted', JSON.stringify(report.rows.deleteWrongPhrase));
    if (!/Type the vehicle name/.test(report.rows.deleteWrongPhrase.error.join(' '))) fail('wrong-phrase-copy', JSON.stringify(report.rows.deleteWrongPhrase));

    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restorePreviewHatch = { text: await page.locator('.garage-archive').innerText() };
    await shot(page, 'strict-f-restore-preview-hatch-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoredHatch = {
      body: await garageBody(page),
      update: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
      log: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-f-restored-hatch-1280');
    if (!report.rows.restoredHatch.update || !report.rows.restoredHatch.log) fail('restore-not-writable', JSON.stringify(report.rows.restoredHatch));

    report.rows.probeCreated = await addVehicle(page, probeName, { zone: 'UTC', shot: 'strict-f-probe-create-1280' });
    if (!GAR_RE.test(report.rows.probeCreated.id || '')) fail('probe-id', String(report.rows.probeCreated.id));
    await openNamed(page, probeName);
    await addReading(page, { date: '2026-12-12', value: '100', unit: 'mi' });
    await addReading(page, { date: '2026-12-12', value: '100', unit: 'mi' });
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    await addReminder(page, { name: 'Probe reminder', repeat: 'once', firstDueOn: '2027-01-10' });
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('100');
    const probeTask = page.locator('.garage-visit-tasks label').filter({ hasText: 'Probe reminder' }).locator('input');
    if (await probeTask.count()) await probeTask.check();
    await visibleSave(page, 'Save visit');
    await page.waitForTimeout(900);
    await waitSettled(page);
    if (await page.getByRole('button', { name: 'Save anyway' }).count()) {
      await page.getByRole('button', { name: 'Save anyway' }).click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    const replaceBtn = page.getByRole('button', { name: 'Record meter replacement' });
    if (await replaceBtn.count()) {
      await replaceBtn.click();
      await page.locator('#garage-replace-opening').waitFor();
      await page.locator('#garage-replace-date').fill('2026-12-20');
      await page.locator('#garage-replace-opening').fill('10');
      await visibleSave(page, 'Save replacement');
      await page.waitForTimeout(800);
      await waitSettled(page);
      report.rows.probeReplacementGap = {
        odometer: await page.locator('.garage-odometer').innerText(),
        notice: await page.locator('.garage-notice').allInnerTexts(),
      };
      await shot(page, 'strict-f-probe-meter-gap-1280');
    }
    report.rows.probeBeforeArchive = {
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      odometer: await page.locator('.garage-odometer').innerText(),
      latestVisit: await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts(),
      showAll: await page.getByRole('button', { name: /Show all/ }).innerText().catch(() => ''),
    };
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.probeArchived = {
      body: await garageBody(page),
      archiveText: await page.locator('.garage-archive').innerText(),
    };
    await shot(page, 'strict-f-probe-archived-1280');
    if (!/\d+ readings?, \d+ visits?, and \d+ reminders? will be removed/.test(report.rows.probeArchived.archiveText)) {
      fail('probe-delete-counts', report.rows.probeArchived.archiveText);
    }
    await page.locator('#garage-delete-phrase').fill(probeName);
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(1000);
    await waitSettled(page);
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    const afterDeleteBody = await garageBody(page);
    const linksAfterDelete = await listLinks(page);
    report.rows.afterPermanentDelete = {
      body: afterDeleteBody,
      links: linksAfterDelete,
      probeGone: !afterDeleteBody.includes(probeName) && !linksAfterDelete.some((l) => l.name === probeName),
    };
    await shot(page, 'strict-f-after-permanent-delete-1280');
    if (!report.rows.afterPermanentDelete.probeGone) fail('probe-not-deleted', afterDeleteBody.slice(0, 800));

    await openNamed(page, wagonName);
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(200);
    report.rows.archiveWagonPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-f-archive-wagon-preview-1280');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    await openNamed(page, hatchName);
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.lastActiveEmpty = {
      body: await garageBody(page),
      viewArchivedCount: await page.getByRole('button', { name: 'View archived' }).count(),
      addCount: await page.getByRole('button', { name: 'Add vehicle' }).count(),
    };
    await shot(page, 'strict-f-no-active-1280');
    if (report.rows.lastActiveEmpty.viewArchivedCount !== 1) fail('duplicate-view-archived', `View archived count ${report.rows.lastActiveEmpty.viewArchivedCount}`);
    if (!/No active vehicles remain/.test(report.rows.lastActiveEmpty.body)) fail('no-active-copy', report.rows.lastActiveEmpty.body.slice(0, 800));
    await page.getByRole('button', { name: 'View archived' }).first().click();
    await page.waitForTimeout(250);
    report.rows.archivedList = {
      links: await listLinks(page),
      body: await garageBody(page),
      iso: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-f-archived-list-1280');
    if (isoDates(report.rows.archivedList.body).length) fail('archived-list-iso', isoDates(report.rows.archivedList.body).join(', '));

    await openNamed(page, wagonName);
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(200);
    report.rows.restoreWagonPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-f-restore-wagon-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    const viewArchived = page.getByRole('button', { name: 'View archived' });
    if (await viewArchived.count()) await viewArchived.first().click();
    await page.waitForTimeout(250);
    await openNamed(page, hatchName);
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(200);
    report.rows.restoreLastPreview = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-f-restore-last-preview-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.restoreLastFromArchivedView = {
      url: page.url(),
      heading: await page.locator('#garage-vehicle-name').innerText().catch(() => ''),
      body: await garageBody(page),
      update: await page.getByRole('button', { name: /Update reading|Add reading/ }).count(),
    };
    await shot(page, 'strict-f-restore-last-from-archived-view-1280');
    if (/No readable vehicles are available/.test(report.rows.restoreLastFromArchivedView.body)) {
      fail('restore-last-unreadable', report.rows.restoreLastFromArchivedView.body.slice(0, 800));
    }
    if (report.rows.restoreLastFromArchivedView.heading !== hatchName) fail('restore-last-heading', JSON.stringify(report.rows.restoreLastFromArchivedView));

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.endRegister = {
      body: await garageBody(page),
      links: await listLinks(page),
    };
    await shot(page, 'strict-f-end-register-1280');
    await openNamed(page, wagonName);
    report.rows.endWagon = {
      url: page.url(),
      id: vehicleIdFromUrl(page.url()),
      heading: await page.locator('#garage-vehicle-name').innerText(),
      odometer: await page.locator('.garage-odometer').innerText(),
      facts: await page.locator('.garage-facts').innerText(),
      comingUp: await page.locator('.garage-upcoming').innerText().catch(() => ''),
      title: await page.title(),
    };
    await shot(page, 'strict-f-end-wagon-1280');
    await openNamed(page, hatchName);
    report.rows.endHatch = {
      url: page.url(),
      id: vehicleIdFromUrl(page.url()),
      heading: await page.locator('#garage-vehicle-name').innerText(),
      odometer: await page.locator('.garage-odometer').innerText(),
      facts: await page.locator('.garage-facts').innerText(),
      title: await page.title(),
    };
    await shot(page, 'strict-f-end-hatch-1280');
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await shot(page, 'strict-f-final-cleanup-1280');
    report.rows.threeAfter = await page.evaluate(() => ({
      canvas: document.querySelectorAll('canvas').length,
      threeScripts: [...document.querySelectorAll('script')].map((s) => s.src).filter((src) => /three/i.test(src)),
    }));
    await context.close();
  }
} catch (error) {
  report.crash = { message: error.message, stack: error.stack };
  note('crash', report.crash);
} finally {
  await persist();
  await browser.close();
}

console.log(JSON.stringify({ defects: report.defects, crash: report.crash || null, leftover: report.rows.endRegister?.links || null }, null, 2));
if (report.crash) process.exitCode = 1;
