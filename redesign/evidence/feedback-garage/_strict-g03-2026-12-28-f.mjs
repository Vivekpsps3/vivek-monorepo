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
const hatchPlate = 'SYN-F-PLATE';
const hatchVin = 'SYNTHETICVIN000F1';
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

function cookies() {
  return [
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ];
}

async function newPage(viewport, theme = 'light') {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'UTC',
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

async function privacyAudit(page) {
  const url = page.url();
  const title = await page.title();
  const id = vehicleIdFromUrl(url);
  return {
    url,
    title,
    titleIsGarage: title === 'Garage',
    vehicleId: id,
    idOpaque: id ? GAR_RE.test(id) : url.endsWith('/garage') || url.includes('/garage?'),
    urlHasVin: url.includes(hatchVin),
    urlHasPlate: url.includes(hatchPlate),
    urlHasName: /Strict F wagon|Strict F hatch|Strict F delete probe/.test(url),
  };
}

async function dateAudit(page) {
  const body = await garageBody(page);
  const facts = await page.locator('.garage-facts').innerText().catch(() => '');
  const historyTitles = await page.locator('.garage-history .garage-reading__value').allInnerTexts().catch(() => []);
  const readingDates = await page.locator('.garage-readings .garage-list__meta').allInnerTexts().catch(() => []);
  const schedule = await page.locator('.garage-schedule').innerText().catch(() => '');
  const archivedNotice = await page.locator('.garage-notice').allInnerTexts().catch(() => []);
  const odometerDate = (await page.locator('.garage-odometer__date').innerText().catch(() => '')).trim();
  const latestVisit = await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts().catch(() => []);
  const copySurfaces = [facts, historyTitles.join('\n'), readingDates.join('\n'), schedule, archivedNotice.join('\n'), odometerDate, latestVisit.join('\n')].join('\n');
  return {
    isoCopy: isoDates(copySurfaces),
    isoBody: isoDates(body),
    civil: civilDates(body),
    odometerDate,
    readingDates,
    latestVisit,
    archivedNotice,
    schedule,
    history: await page.locator('.garage-history').innerText().catch(() => ''),
    historyTitles,
    facts,
    dateFields: await dateFieldAudit(page),
    privacy: await privacyAudit(page),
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

async function listLinks(page) {
  return page.locator('a.garage-list__link').evaluateAll((els) =>
    els.map((el) => ({
      href: el.getAttribute('href'),
      name: (el.querySelector('.garage-list__name')?.textContent || '').trim(),
      meta: (el.querySelector('.garage-list__meta')?.textContent || '').trim(),
      current: el.getAttribute('aria-current'),
    })),
  );
}

async function cutAudit(page) {
  return page.evaluate(() => {
    const cuts = [...document.querySelectorAll('.soundings-cut, .garage-cut')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        className: el.className,
        inIndex: !!el.closest('.garage-index'),
        inVehicle: !!el.closest('.garage-vehicle'),
        visible: r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden',
        top: +r.top.toFixed(2),
        left: +r.left.toFixed(2),
        width: +r.width.toFixed(2),
        height: +r.height.toFixed(2),
      };
    });
    const selected = document.querySelector('#garage-vehicle-name')?.textContent?.trim() || null;
    const currentLinks = [...document.querySelectorAll('a.garage-list__link[aria-current="page"]')].map((el) =>
      (el.querySelector('.garage-list__name')?.textContent || '').trim(),
    );
    return {
      url: location.href,
      selected,
      currentLinks,
      cutCount: cuts.length,
      visibleCuts: cuts.filter((c) => c.visible).length,
      indexCuts: cuts.filter((c) => c.inIndex && c.visible).length,
      vehicleCuts: cuts.filter((c) => c.inVehicle && c.visible).length,
      cuts,
      chooseCopy: (document.querySelector('.garage-choose')?.textContent || '').trim(),
    };
  });
}

async function dockBox(page) {
  return page.evaluate(() => {
    const dockEl = [...document.querySelectorAll('nav, footer, [role="navigation"], .phone-dock')].find((el) => {
      const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
      return /Hub/.test(label) && /Sections/.test(label);
    }) || document.querySelector('.phone-dock');
    if (!dockEl) return null;
    const r = dockEl.getBoundingClientRect();
    return { top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2), height: +r.height.toFixed(2) };
  });
}

function boxOf(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cx = r.left + Math.min(r.width / 2, Math.max(r.width - 1, 1));
  const cy = r.top + Math.min(r.height / 2, Math.max(r.height - 1, 1));
  const hit = (r.width > 0 && r.height > 0) ? document.elementFromPoint(cx, cy) : null;
  const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
  return {
    text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160),
    top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2),
    left: +r.left.toFixed(2), right: +r.right.toFixed(2),
    width: +r.width.toFixed(2), height: +r.height.toFixed(2),
    fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
    covered,
    hitTag: hit ? hit.tagName : null,
    hitText: hit ? (hit.innerText || hit.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
  };
}

async function measureComingUp(page) {
  return page.evaluate((boxSrc) => {
    const box = eval(`(${boxSrc})`);
    const dockEl = [...document.querySelectorAll('nav, footer, [role="navigation"], .phone-dock')].find((el) => {
      const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
      return /Hub/.test(label) && /Sections/.test(label);
    }) || document.querySelector('.phone-dock');
    const section = document.querySelector('.garage-upcoming');
    const rows = [...document.querySelectorAll('.garage-upcoming .garage-reading')];
    const last = rows.at(-1) || null;
    const dock = box(dockEl);
    const lastRow = box(last);
    const heading = box(document.querySelector('#garage-upcoming-title'));
    const clears = (item) => item && dock ? item.bottom <= dock.top + 0.5 : null;
    return {
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
      heading: (document.querySelector('#garage-upcoming-title')?.textContent || '').trim(),
      rowCount: rows.length,
      names: rows.map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
      summaries: rows.map((row) => (row.querySelector('.garage-list__meta')?.textContent || '').trim()),
      dock, headingBox: heading, lastRow,
      lastRowClearsDock: clears(lastRow),
      lastRowFullyAboveDock: lastRow && dock ? lastRow.bottom <= dock.top + 0.5 : null,
      lastRowCovered: lastRow ? lastRow.covered : null,
    };
  }, boxOf.toString());
}

async function measureReadings(page) {
  return page.evaluate((boxSrc) => {
    const box = eval(`(${boxSrc})`);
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
      dock, lastRow, edit: editBox, remove: removeBox, showAll: showAllBox,
      lastRowClearsDock: clears(lastRow),
      editClearsDock: clears(editBox),
      removeClearsDock: clears(removeBox),
    };
  }, boxOf.toString());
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
  if (extras.acquiredOn || extras.plate || extras.vin) {
    const details = page.getByRole('button', { name: /Vehicle details|Hide vehicle details/ });
    if (await details.count()) await details.click();
    if (extras.acquiredOn) {
      await page.locator('#garage-acquired').waitFor({ timeout: 5000 });
      await page.locator('#garage-acquired').fill(extras.acquiredOn);
    }
    if (extras.plate) {
      await page.getByRole('button', { name: 'Reveal plate' }).click();
      await page.locator('#garage-plate').fill(extras.plate);
    }
    if (extras.vin) {
      await page.getByRole('button', { name: 'Reveal VIN' }).click();
      await page.locator('#garage-vin').fill(extras.vin);
    }
  }
  const acquiredHint = extras.acquiredOn
    ? await page.locator('#garage-acquired').evaluate((el) => el.closest('ui-field')?.querySelector('.ui-field__hint')?.textContent?.trim() || '')
    : null;
  const dateFields = await dateFieldAudit(page);
  await shot(page, extras.shot || `strict-f-add-${name.replace(/\s+/g, '-').toLowerCase()}-1280`);
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForTimeout(900);
  await waitSettled(page);
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return {
    created: true,
    acquiredHint,
    dateFields,
    url: page.url(),
    id: vehicleIdFromUrl(page.url()),
    title: await page.title(),
    heading: (await page.locator('#garage-vehicle-name').innerText()).trim(),
  };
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
  await waitSettled(page);
  return formContext;
}

async function addReminder(page, spec) {
  await page.getByRole('button', { name: 'Add reminder' }).first().click();
  await page.locator('#garage-reminder-name').waitFor();
  const empty = {
    name: await page.locator('#garage-reminder-name').inputValue(),
    months: await page.locator('#garage-reminder-months').inputValue(),
    distance: await page.locator('#garage-reminder-distance').inputValue(),
    baselineOn: await page.locator('#garage-reminder-baseline-on').inputValue(),
    baselineValue: await page.locator('#garage-reminder-baseline-value').inputValue(),
    firstOn: await page.locator('#garage-reminder-first-on').inputValue(),
    firstValue: await page.locator('#garage-reminder-first-value').inputValue(),
    leadDays: await page.locator('#garage-reminder-lead-days').inputValue(),
    leadValue: await page.locator('#garage-reminder-lead-value').inputValue(),
    help: await page.locator('form[data-editing="reminder"] .garage-help').allInnerTexts(),
  };
  await page.locator('#garage-reminder-name').fill(spec.name);
  await page.locator('#garage-reminder-repeat').selectOption(spec.repeat || 'repeat');
  if (spec.months != null) await page.locator('#garage-reminder-months').fill(String(spec.months));
  if (spec.distance != null) await page.locator('#garage-reminder-distance').fill(String(spec.distance));
  if (spec.baselineOn) await page.locator('#garage-reminder-baseline-on').fill(spec.baselineOn);
  if (spec.baselineValue != null) await page.locator('#garage-reminder-baseline-value').fill(String(spec.baselineValue));
  if (spec.firstDueOn) await page.locator('#garage-reminder-first-on').fill(spec.firstDueOn);
  if (spec.firstDueValue != null) await page.locator('#garage-reminder-first-value').fill(String(spec.firstDueValue));
  await page.waitForTimeout(250);
  const preview = {
    empty,
    formText: await page.locator('form[data-editing="reminder"]').innerText(),
    dateFields: await dateFieldAudit(page),
    iso: isoDates(await page.locator('form[data-editing="reminder"]').innerText()),
    previewNotice: await page.locator('form[data-editing="reminder"] .garage-notice').allInnerTexts(),
  };
  await visibleSave(page, 'Save reminder');
  await page.waitForTimeout(800);
  await waitSettled(page);
  if (await page.locator('#garage-reminder-name').count()) {
    preview.error = await page.locator('.garage-error, [role="alert"], .ui-field__error').allInnerTexts();
    preview.stillOpen = true;
  }
  return preview;
}

async function persist() {
  report.endedAt = new Date().toISOString();
  await writeFile(`${out}/strict-f-g03-run.json`, JSON.stringify(report, null, 2));
}

try {
  // ---------- Empty / unlock / G04 unset ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    const locked = await waitSettled(page);
    report.rows.locked = {
      state: locked,
      body: await garageBody(page),
      title: await page.title(),
      cuts: await cutAudit(page),
    };
    await shot(page, 'strict-f-locked-1280');
    const state = await unlockIfNeeded(page);
    report.rows.afterUnlock = {
      state,
      url: page.url(),
      title: await page.title(),
      body: await garageBody(page),
      cuts: await cutAudit(page),
      three: await page.evaluate(() => ({
        canvas: document.querySelectorAll('canvas').length,
        threeScripts: [...document.querySelectorAll('script')].map((s) => s.src).filter((src) => /three/i.test(src)),
      })),
    };
    await shot(page, 'strict-f-empty-1280');
    if (state !== 'empty' && !(await garageBody(page)).includes('Add your first vehicle') && !(await page.locator('a.garage-list__link').count()) && !(await page.locator('#garage-vehicle-name').count())) {
      note('unexpected-start', report.rows.afterUnlock);
    }

    report.rows.wagonCreated = await addVehicle(page, wagonName, {
      acquiredOn: '2024-06-15',
      zone: 'UTC',
      shot: 'strict-f-wagon-create-form-1280',
    });
    if (!GAR_RE.test(report.rows.wagonCreated.id || '')) fail('wagon-id', `Wagon id was not opaque: ${report.rows.wagonCreated.id}`);
    await shot(page, 'strict-f-wagon-created-1280');

    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.wagonScheduleUnset = {
      text: await page.locator('.garage-schedule').innerText(),
      names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
      upcoming: await page.locator('.garage-upcoming').count(),
    };
    await shot(page, 'strict-f-wagon-schedule-unset-1280');
    if (!/Intervals stay unset until you enter them/.test(report.rows.wagonScheduleUnset.text)) {
      fail('g04-unset-copy', `Schedule did not keep intervals unset: ${report.rows.wagonScheduleUnset.text}`);
    }
    if (report.rows.wagonScheduleUnset.names.length) {
      fail('g04-invented-reminder', `New vehicle already had reminders: ${report.rows.wagonScheduleUnset.names.join(', ')}`);
    }

    await page.getByRole('button', { name: 'Add reminder' }).first().click();
    await page.locator('#garage-reminder-name').waitFor();
    report.rows.reminderFormEmpty = {
      name: await page.locator('#garage-reminder-name').inputValue(),
      months: await page.locator('#garage-reminder-months').inputValue(),
      distance: await page.locator('#garage-reminder-distance').inputValue(),
      baselineOn: await page.locator('#garage-reminder-baseline-on').inputValue(),
      baselineValue: await page.locator('#garage-reminder-baseline-value').inputValue(),
      firstOn: await page.locator('#garage-reminder-first-on').inputValue(),
      firstValue: await page.locator('#garage-reminder-first-value').inputValue(),
      leadDays: await page.locator('#garage-reminder-lead-days').inputValue(),
      leadValue: await page.locator('#garage-reminder-lead-value').inputValue(),
      formText: await page.locator('form[data-editing="reminder"]').innerText(),
      dateFields: await dateFieldAudit(page),
    };
    await shot(page, 'strict-f-reminder-empty-intervals-1280');
    if (report.rows.reminderFormEmpty.months || report.rows.reminderFormEmpty.distance || report.rows.reminderFormEmpty.baselineOn || report.rows.reminderFormEmpty.firstOn) {
      fail('g04-prefilled-interval', JSON.stringify(report.rows.reminderFormEmpty));
    }
    await visibleCancel(page);
    await waitSettled(page);

    // G03 readings
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    report.rows.wagonNoReading = {
      odometer: await page.locator('.garage-odometer').innerText(),
      addLabel: await page.getByRole('button', { name: /Add reading|Update reading/ }).first().innerText().catch(() => ''),
    };
    const wagonReadings = [];
    wagonReadings.push(await addReading(page, { date: '2026-08-31', value: '1', unit: 'mi' }));
    wagonReadings.push(await addReading(page, { date: '2026-09-01', value: '1.610', unit: 'km' }));
    wagonReadings.push(await addReading(page, { date: '2026-12-12', value: '37000', unit: 'mi' }));
    wagonReadings.push(await addReading(page, { date: '2026-12-12', value: '42180', unit: 'mi' }));
    report.rows.wagonReadingsSeed = wagonReadings;
    report.rows.wagonAfterReadings = {
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      dates: await page.locator('.garage-readings .garage-list__meta').allInnerTexts(),
      lastContextHelp: await page.locator('.garage-odometer .garage-help').allInnerTexts(),
      facts: await page.locator('.garage-facts').innerText(),
      audit: await dateAudit(page),
    };
    await shot(page, 'strict-f-wagon-readings-1280');
    if (wagonReadings.some((row) => row.stillOpen)) fail('reading-save', JSON.stringify(wagonReadings));
    if (!/last recorded measurement, not a new observation/.test(report.rows.wagonAfterReadings.odometer)) {
      fail('last-reading-as-observation', report.rows.wagonAfterReadings.odometer);
    }
    if (/\b2024-06-15\b/.test(report.rows.wagonAfterReadings.facts) || !/Saturday, Jun 15, 2024/.test(report.rows.wagonAfterReadings.facts)) {
      fail('acquired-iso', report.rows.wagonAfterReadings.facts);
    }

    // Decrease
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    report.rows.readingFormContext = {
      last: await page.locator('#garage-last-reading').innerText().catch(() => ''),
      formText: await page.locator('form[data-editing="reading"]').innerText(),
      dateFields: await dateFieldAudit(page),
    };
    await shot(page, 'strict-f-reading-form-1280');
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
    };
    await shot(page, 'strict-f-decrease-1280');
    if (!/lower than/i.test(report.rows.decrease.fieldError + report.rows.decrease.error.join(' '))) {
      fail('decrease-not-rejected', JSON.stringify(report.rows.decrease));
    }
    if (!/Change the date|Correct the prior reading|Use meter replacement/.test(report.rows.decrease.corrections)) {
      fail('decrease-no-correction-path', report.rows.decrease.corrections);
    }
    if (report.rows.decrease.formStillOpen) await visibleCancel(page);

    // Future date
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    await page.locator('#garage-reading-date').fill('2026-12-29');
    await page.locator('#garage-reading-value').fill('43000');
    await visibleSave(page, 'Save reading');
    await page.waitForTimeout(300);
    report.rows.futureDate = {
      error: await page.locator('.garage-error, [role="alert"], .ui-field__error').allInnerTexts(),
      formText: await page.locator('form[data-editing="reading"]').innerText().catch(() => ''),
      stillOpen: await page.locator('#garage-reading-value').count(),
      dateFields: await dateFieldAudit(page),
    };
    await shot(page, 'strict-f-future-date-1280');
    if (!report.rows.futureDate.stillOpen) fail('future-date-accepted', 'A future reading date was saved');
    if (report.rows.futureDate.stillOpen) await visibleCancel(page);

    // Meter replacement gap
    const replaceBtn = page.getByRole('button', { name: 'Record meter replacement' });
    report.rows.replacementReachable = await replaceBtn.count();
    if (await replaceBtn.count()) {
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
      await page.waitForTimeout(800);
      await waitSettled(page);
      report.rows.replacementGap = {
        odometer: await page.locator('.garage-odometer').innerText(),
        notice: await page.locator('.garage-notice').allInnerTexts(),
        audit: await dateAudit(page),
      };
      await shot(page, 'strict-f-meter-gap-1280');
      if (!/Continuity stays unknown/.test(report.rows.replacementGap.odometer + report.rows.replacementGap.notice.join(' '))) {
        fail('meter-gap', JSON.stringify(report.rows.replacementGap));
      }
      const reverse = page.getByRole('button', { name: 'Reverse replacement' });
      if (await reverse.count()) {
        await reverse.click();
        await page.waitForTimeout(800);
        await waitSettled(page);
        report.rows.replacementReversed = {
          odometer: await page.locator('.garage-odometer').innerText(),
          readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
        };
        await shot(page, 'strict-f-replacement-reversed-1280');
      } else {
        fail('replacement-reverse-missing', 'Reverse replacement was not offered after a gap replacement');
      }
    } else {
      fail('meter-replacement-unreachable', 'Record meter replacement was not reachable after readings');
    }

    // G04 reminder with owner intervals
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.wagonReminderPreview = await addReminder(page, {
      name: 'Tire rotation',
      months: 6,
      distance: 5000,
      baselineOn: '2026-08-31',
      baselineValue: '37000',
    });
    report.rows.wagonScheduleAfterReminder = await dateAudit(page);
    await shot(page, 'strict-f-wagon-schedule-1280');
    const scheduleText = report.rows.wagonScheduleAfterReminder.schedule || '';
    if (!/180 mi past your target/.test(scheduleText) || !/Sunday, Feb 28, 2027/.test(scheduleText) || !/42,000 mi/.test(scheduleText)) {
      fail('g04-thresholds', `Wagon schedule did not match the architecture example: ${scheduleText}`);
    }
    if (isoDates(scheduleText).length) fail('g04-iso', `Schedule printed ISO dates: ${isoDates(scheduleText).join(', ')}`);

    // Extra upcoming reminders for Coming up last-row measurement
    await addReminder(page, { name: 'Cabin filter', repeat: 'once', firstDueOn: '2026-12-30' });
    await addReminder(page, { name: 'Wiper blades', repeat: 'once', firstDueOn: '2027-01-02' });
    await addReminder(page, { name: 'Brake fluid', repeat: 'once', firstDueOn: '2027-01-05' });
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    report.rows.wagonComingUp = {
      names: await page.locator('.garage-upcoming .garage-reading__value').allInnerTexts().catch(() => []),
      summaries: await page.locator('.garage-upcoming .garage-list__meta').allInnerTexts().catch(() => []),
      heading: await page.locator('#garage-upcoming-title').innerText().catch(() => ''),
    };
    await shot(page, 'strict-f-wagon-coming-up-1280');

    // G05 visit
    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    report.rows.visitFormDefault = {
      date: await page.locator('#garage-visit-date').inputValue(),
      formText: await page.locator('form[data-editing="visit"]').innerText(),
      dateFields: await dateFieldAudit(page),
    };
    await shot(page, 'strict-f-visit-date-field-1280');
    if (report.rows.visitFormDefault.date !== '2026-12-28') {
      fail('visit-default-day', `Visit date defaulted to ${report.rows.visitFormDefault.date}`);
    }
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
    };
    await shot(page, 'strict-f-visit-preview-1280');
    if (!/Jun 12, 2027/.test(report.rows.visitPreview.formText) || !/47,180/.test(report.rows.visitPreview.formText)) {
      fail('g05-preview', `Visit preview missed next thresholds: ${report.rows.visitPreview.formText}`);
    }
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
      isoCopy: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-f-after-visit-1280');
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterVisit = await dateAudit(page);
    await shot(page, 'strict-f-schedule-after-visit-1280');
    if (!/Saturday, Jun 12, 2027/.test(report.rows.scheduleAfterVisit.schedule || '') || !/47,180/.test(report.rows.scheduleAfterVisit.schedule || '')) {
      fail('g05-save', `Visit did not advance thresholds: ${report.rows.scheduleAfterVisit.schedule}`);
    }

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    report.rows.historyAfterVisit = await dateAudit(page);
    await shot(page, 'strict-f-history-undo-1280');
    const undo = page.getByRole('button', { name: 'Undo last visit' });
    report.rows.undoPresent = await undo.count();
    if (!(await undo.count())) fail('g05-undo-missing', 'Undo last visit was not offered');
    if (await undo.count()) {
      await undo.click();
      await page.waitForTimeout(900);
      await waitSettled(page);
    }
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterUndo = await dateAudit(page);
    await shot(page, 'strict-f-after-undo-1280');
    if (!/180 mi past your target/.test(report.rows.scheduleAfterUndo.schedule || '')) {
      fail('g05-undo', `Undo did not restore prior thresholds: ${report.rows.scheduleAfterUndo.schedule}`);
    }
    await context.close();
  }

  await persist();

  // ---------- Second vehicle, index cut, Coming up 390 ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.hatchCreated = await addVehicle(page, hatchName, {
      unit: 'km',
      currency: 'CAD',
      acquiredOn: '2024-06-15',
      plate: hatchPlate,
      vin: hatchVin,
      zone: 'UTC',
      shot: 'strict-f-hatch-create-form-1280',
    });
    if (!GAR_RE.test(report.rows.hatchCreated.id || '')) fail('hatch-id', `Hatch id was not opaque: ${report.rows.hatchCreated.id}`);
    await openNamed(page, hatchName);
    await addReading(page, { date: '2026-12-12', value: '12000', unit: 'km' });
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    await addReminder(page, { name: 'Inspection', repeat: 'once', firstDueOn: '2026-12-31' });
    await addReminder(page, { name: 'Oil change', repeat: 'once', firstDueOn: '2027-01-04' });
    await addReminder(page, { name: 'Cabin pollen', repeat: 'once', firstDueOn: '2027-01-08' });
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    report.rows.hatchOverview = {
      url: page.url(),
      facts: await page.locator('.garage-facts').innerText(),
      comingUp: await page.locator('.garage-upcoming').innerText().catch(() => ''),
      privacy: await privacyAudit(page),
      cuts: await cutAudit(page),
    };
    await shot(page, 'strict-f-hatch-overview-1280');
    if (report.rows.hatchOverview.privacy.urlHasVin || report.rows.hatchOverview.privacy.urlHasPlate || report.rows.hatchOverview.privacy.urlHasName) {
      fail('privacy-url', JSON.stringify(report.rows.hatchOverview.privacy));
    }
    if (!report.rows.hatchOverview.privacy.titleIsGarage) fail('title', report.rows.hatchOverview.privacy.title);

    // Unselected index at 1280
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.unselected1280 = {
      body: await garageBody(page),
      links: await listLinks(page),
      cuts: await cutAudit(page),
      heading: await page.locator('#garage-vehicle-name').count(),
    };
    await shot(page, 'strict-f-unselected-index-1280');
    if (report.rows.unselected1280.cuts.visibleCuts > 0) {
      fail('cut-without-selection', `Cut visible with no vehicle selected: ${JSON.stringify(report.rows.unselected1280.cuts)}`);
    }
    if (!/Choose a vehicle/.test(report.rows.unselected1280.body) && report.rows.unselected1280.heading) {
      note('unselected-opened-vehicle', report.rows.unselected1280);
    }

    await openNamed(page, wagonName);
    report.rows.selectedWagon1280 = await cutAudit(page);
    await shot(page, 'strict-f-selected-wagon-1280');
    if (report.rows.selectedWagon1280.visibleCuts < 1) {
      fail('cut-missing-when-selected', `No cut when wagon selected: ${JSON.stringify(report.rows.selectedWagon1280)}`);
    }
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.unselected390 = {
      body: await garageBody(page),
      links: await listLinks(page),
      cuts: await cutAudit(page),
      heading: await page.locator('#garage-vehicle-name').count(),
    };
    await shot(page, 'strict-f-unselected-index-390');
    if (report.rows.unselected390.cuts.visibleCuts > 0) {
      fail('cut-without-selection-390', JSON.stringify(report.rows.unselected390.cuts));
    }

    await openNamed(page, wagonName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.wagonSelected390Cuts = await cutAudit(page);
    report.rows.wagonComingUpFirstPaint = await measureComingUp(page);
    report.rows.wagonReadingsFirstPaint = await measureReadings(page);
    await shot(page, 'strict-f-wagon-firstpaint-390');
    if (report.rows.wagonSelected390Cuts.visibleCuts < 1) {
      fail('cut-missing-when-selected-390', JSON.stringify(report.rows.wagonSelected390Cuts));
    }

    const coming = page.locator('.garage-upcoming .garage-reading').last();
    if (await coming.count()) {
      await coming.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.wagonComingUpAfterScroll = await measureComingUp(page);
      await shot(page, 'strict-f-wagon-coming-up-last-390');
      const m = report.rows.wagonComingUpAfterScroll;
      if (!m.lastRowClearsDock) {
        fail('coming-up-390-dock', JSON.stringify(m));
      }
    } else {
      fail('coming-up-missing-390', 'Coming up last row was not present on wagon at 390');
    }

    const showAll = page.getByRole('button', { name: /Show all/ });
    if (await showAll.count()) {
      await showAll.click();
      await page.waitForTimeout(200);
    }
    const lastReading = page.locator('.garage-readings .garage-reading').last();
    if (await lastReading.count()) {
      await lastReading.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.wagonReadingsAfterScroll = await measureReadings(page);
      await shot(page, 'strict-f-wagon-last-reading-390');
    }

    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.hatchComingUpFirstPaint = await measureComingUp(page);
    await shot(page, 'strict-f-hatch-firstpaint-390');
    const hatchComing = page.locator('.garage-upcoming .garage-reading').last();
    if (await hatchComing.count()) {
      await hatchComing.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.hatchComingUpAfterScroll = await measureComingUp(page);
      await shot(page, 'strict-f-hatch-coming-up-last-390');
      if (!report.rows.hatchComingUpAfterScroll.lastRowClearsDock) {
        fail('hatch-coming-up-390-dock', JSON.stringify(report.rows.hatchComingUpAfterScroll));
      }
    }

    // Keyboard probe
    await openNamed(page, wagonName);
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    await page.locator('#garage-reading-value').click();
    report.rows.keyboardProbe = await page.evaluate(() => ({
      display: '',
      visualViewportHeight: window.visualViewport?.height ?? null,
      innerHeight: window.innerHeight,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      focused: document.activeElement?.id || null,
    }));
    await shot(page, 'strict-f-keyboard-probe-390');
    await visibleCancel(page);
    await context.close();
  }

  await persist();

  // ---------- G06/G07 archive / restore / delete ----------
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
      deleteImpact: await page.locator('.garage-archive .garage-help').allInnerTexts(),
      audit: await dateAudit(page),
    };
    await shot(page, 'strict-f-archived-hatch-1280');
    const archiveBody = report.rows.afterArchiveHatch.body;
    if (!/Archived on Sunday, Dec 20/.test(archiveBody)) fail('archive-date-not-written', archiveBody.slice(0, 800));
    if (report.rows.afterArchiveHatch.logService) fail('archived-writable', 'Log service remained on archived hatch');
    const deleteHelp = (report.rows.afterArchiveHatch.deleteImpact || []).join('\n');
    if (!/\d+ readings?, \d+ visits?, and \d+ reminders? will be removed/.test(deleteHelp + archiveBody)) {
      fail('delete-counts-missing', deleteHelp || archiveBody.slice(0, 800));
    }
    if (!/Export a backup first/.test(deleteHelp + archiveBody)) fail('delete-backup-missing', deleteHelp);
    if (!/Type the vehicle name to remove it/.test(archiveBody)) fail('delete-phrase-missing', archiveBody.slice(0, 800));

    await page.locator('#garage-delete-phrase').fill('wrong name');
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(400);
    report.rows.deleteWrongPhrase = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      stillThere: (await page.locator('#garage-vehicle-name').innerText().catch(() => '')).trim(),
    };
    await shot(page, 'strict-f-delete-wrong-phrase-1280');
    if (report.rows.deleteWrongPhrase.stillThere !== hatchName) fail('wrong-phrase-deleted', JSON.stringify(report.rows.deleteWrongPhrase));
    if (!/Type the vehicle name/.test(report.rows.deleteWrongPhrase.error.join(' '))) {
      fail('wrong-phrase-copy', JSON.stringify(report.rows.deleteWrongPhrase));
    }

    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(250);
    report.rows.restorePreviewHatch = {
      text: await page.locator('.garage-archive').innerText(),
    };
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
    if (!report.rows.restoredHatch.update || !report.rows.restoredHatch.log) {
      fail('restore-not-writable', JSON.stringify(report.rows.restoredHatch));
    }

    // Probe for permanent delete
    report.rows.probeCreated = await addVehicle(page, probeName, { zone: 'UTC', shot: 'strict-f-probe-create-1280' });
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
    }
    report.rows.probeBeforeArchive = {
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      odometer: await page.locator('.garage-odometer').innerText(),
      latestVisit: await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts(),
    };
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.probeArchived = {
      body: await garageBody(page),
      deleteHelp: await page.locator('.garage-archive .garage-help').allInnerTexts(),
      archiveText: await page.locator('.garage-archive').innerText(),
    };
    await shot(page, 'strict-f-probe-archived-1280');
    const probeDelete = report.rows.probeArchived.archiveText;
    if (!/\d+ readings?, \d+ visits?, and \d+ reminders? will be removed/.test(probeDelete)) {
      fail('probe-delete-counts', probeDelete);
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

    // Archive remaining, restore last
    await openNamed(page, wagonName);
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(200);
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
    if (report.rows.lastActiveEmpty.viewArchivedCount !== 1) {
      fail('duplicate-view-archived', `View archived count ${report.rows.lastActiveEmpty.viewArchivedCount}`);
    }
    if (!/No active vehicles remain/.test(report.rows.lastActiveEmpty.body)) {
      fail('no-active-copy', report.rows.lastActiveEmpty.body.slice(0, 800));
    }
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
    if (report.rows.restoreLastFromArchivedView.heading !== hatchName) {
      fail('restore-last-heading', JSON.stringify(report.rows.restoreLastFromArchivedView));
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.endRegister = {
      body: await garageBody(page),
      links: await listLinks(page),
      cuts: await cutAudit(page),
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
      privacy: await privacyAudit(page),
    };
    await shot(page, 'strict-f-end-wagon-1280');
    await openNamed(page, hatchName);
    report.rows.endHatch = {
      url: page.url(),
      id: vehicleIdFromUrl(page.url()),
      heading: await page.locator('#garage-vehicle-name').innerText(),
      odometer: await page.locator('.garage-odometer').innerText(),
      facts: await page.locator('.garage-facts').innerText(),
      privacy: await privacyAudit(page),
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
  await writeFile(`${out}/strict-f-g03-summary.json`, JSON.stringify({
    review: 'STRICT-G03-2026-12-28-f',
    startedAt: report.startedAt,
    endedAt: report.endedAt,
    display: report.display,
    defects: report.defects,
    crash: report.crash || null,
    leftover: {
      wagon: report.rows.endWagon || null,
      hatch: report.rows.endHatch || null,
      probeGone: report.rows.afterPermanentDelete?.probeGone ?? null,
    },
  }, null, 2));
  await browser.close();
}

console.log(JSON.stringify({ defects: report.defects, crash: report.crash || null, leftover: report.rows.endRegister?.links || null }, null, 2));
if (report.crash) process.exitCode = 1;
