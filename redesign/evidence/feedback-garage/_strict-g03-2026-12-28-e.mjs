import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const probeName = 'Strict G03 delete probe';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const hatchPlate = 'SYN-E-PLATE';
const hatchVin = 'SYNTHETICVIN000E1';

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
    if (dialog.message() === 'Remove this reading?') {
      await dialog.accept();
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

async function privacyAudit(page) {
  const url = page.url();
  const title = await page.title();
  return {
    url,
    title,
    titleIsGarage: title === 'Garage',
    urlHasGar: /[?&]v=gar_[A-Za-z0-9_-]+/.test(url) || url.endsWith('/garage') || url.includes('/garage?'),
    urlHasVin: url.includes(hatchVin),
    urlHasPlate: url.includes(hatchPlate),
    urlHasName: /Synthetic wagon|Strict G03 hatch|Strict G03 delete probe/.test(url),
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
  if (body.includes(name) && (await page.locator('#garage-vehicle-name').innerText().catch(() => '')).trim() === name) {
    return { created: false, url: page.url() };
  }
  if (body.includes(name)) {
    await openNamed(page, name);
    return { created: false, url: page.url() };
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
  await shot(page, extras.shot || `strict-e-add-${name.replace(/\s+/g, '-').toLowerCase()}-1280`);
  await page.getByRole('button', { name: 'Save vehicle' }).click();
  await page.waitForTimeout(900);
  await waitSettled(page);
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return { created: true, acquiredHint, url: page.url(), title: await page.title() };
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

async function addTireRotation(page, baselineValue = '37000') {
  await page.getByRole('button', { name: 'Add reminder' }).first().click();
  await page.locator('#garage-reminder-name').waitFor();
  await page.locator('#garage-reminder-name').fill('Tire rotation');
  await page.locator('#garage-reminder-repeat').selectOption('repeat');
  await page.locator('#garage-reminder-months').fill('6');
  await page.locator('#garage-reminder-distance').fill('5000');
  await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
  await page.locator('#garage-reminder-baseline-value').fill(baselineValue);
  await page.waitForTimeout(250);
  const preview = {
    formText: await page.locator('form[data-editing="reminder"]').innerText(),
    dateFields: await dateFieldAudit(page),
    iso: isoDates(await page.locator('form[data-editing="reminder"]').innerText()),
  };
  await visibleSave(page, 'Save reminder');
  await page.waitForTimeout(800);
  await waitSettled(page);
  return preview;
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
    report.rows.unlock = { state, url: page.url(), title: await page.title(), body: await garageBody(page), privacy: await privacyAudit(page) };
    await shot(page, 'strict-e-start-register-1280');

    report.rows.wagonStart = {
      heading: await page.locator('#garage-vehicle-name').innerText().catch(() => null),
      facts: await page.locator('.garage-facts').innerText().catch(() => ''),
      odometer: await page.locator('.garage-odometer').innerText().catch(() => ''),
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts().catch(() => []),
    };

    const wagonReadings = [];
    await openNamed(page, wagonName);
    const wagonCount = await page.locator('.garage-readings .garage-reading').count();
    if (wagonCount < 3) {
      wagonReadings.push(await addReading(page, { date: '2026-09-01', value: '12448', unit: 'mi' }));
      wagonReadings.push(await addReading(page, { date: '2026-12-12', value: '12449', unit: 'mi' }));
    }
    report.rows.wagonReadingsSeed = wagonReadings;
    if (!(await page.locator('.garage-schedule .garage-reading__value').count())) {
      await page.getByRole('link', { name: 'Schedule' }).click();
      await waitSettled(page);
      if (!(await page.locator('.garage-schedule .garage-reading__value').count())) {
        report.rows.wagonReminderPreview = await addTireRotation(page, '12000');
      }
      await page.getByRole('link', { name: 'Overview' }).click();
      await waitSettled(page);
    }
    await shot(page, 'strict-e-wagon-seeded-1280');

    report.rows.hatchCreated = await addVehicleIfMissing(page, hatchName, {
      acquiredOn: '2024-06-15',
      plate: hatchPlate,
      vin: hatchVin,
      zone: 'UTC',
      shot: 'strict-e-hatch-create-form-1280',
    });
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
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    if (!(await page.locator('.garage-schedule .garage-reading__value').allInnerTexts()).some((t) => t.includes('Tire rotation'))) {
      report.rows.hatchReminderPreview = await addTireRotation(page, '37000');
    }
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    report.rows.hatchAfterSeed = {
      url: page.url(),
      title: await page.title(),
      odometer: await page.locator('.garage-odometer').innerText(),
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      facts: await page.locator('.garage-facts').innerText(),
      privacy: await privacyAudit(page),
    };
    await shot(page, 'strict-e-hatch-seeded-1280');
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
      privacy: await privacyAudit(page),
    };
    await shot(page, 'strict-e-register-1280');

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
      await shot(page, `strict-e-${name === wagonName ? 'wagon' : 'hatch'}-overview-1280`);
      if (name === hatchName) {
        await page.locator('.garage-facts').scrollIntoViewIfNeeded();
        await shot(page, 'strict-e-hatch-acquired-facts-1280');
      }

      await page.getByRole('link', { name: 'Schedule' }).click();
      await waitSettled(page);
      report.rows[`schedule-${name}`] = await dateAudit(page);
      await shot(page, `strict-e-${name === wagonName ? 'wagon' : 'hatch'}-schedule-1280`);

      await page.getByRole('link', { name: 'History' }).click();
      await waitSettled(page);
      report.rows[`history-${name}`] = await dateAudit(page);
      await shot(page, `strict-e-${name === wagonName ? 'wagon' : 'hatch'}-history-1280`);
      await shot(page, `strict-e-${name === wagonName ? 'wagon' : 'hatch'}-history-rows-1280`);
    }

    const hatchFacts = report.rows[`overview-${hatchName}`].facts;
    if (/\b2024-06-15\b/.test(hatchFacts) || !/Acquired/.test(hatchFacts) || !/Saturday, Jun 15, 2024/.test(hatchFacts)) {
      fail('acquired-iso-or-missing-civil', `Hatch facts did not show acquired as a civil day: ${hatchFacts}`);
    }
    for (const key of Object.keys(report.rows).filter((k) => k.startsWith('overview-') || k.startsWith('schedule-') || k.startsWith('history-'))) {
      const iso = report.rows[key].overview?.isoCopy || report.rows[key].isoCopy;
      if (iso?.length) fail('iso-copy', `${key} still prints ISO dates: ${iso.join(', ')}`);
    }

    // Create-path duplicate rejection
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, wagonName);
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    const beforeDup = await page.locator('.garage-schedule .garage-reading__value').allInnerTexts();
    await page.getByRole('button', { name: 'Add reminder' }).first().click();
    await page.locator('#garage-reminder-name').waitFor();
    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('12000');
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
    await shot(page, 'strict-e-duplicate-reminder-1280');
    if (report.rows.duplicateReminderAttempt.formOpen) await visibleCancel(page);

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
    await shot(page, 'strict-e-archived-reminder-1280');

    await page.getByRole('button', { name: 'Add reminder' }).first().click();
    await page.locator('#garage-reminder-name').waitFor();
    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-repeat').selectOption('repeat');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('12000');
    await visibleSave(page, 'Save reminder');
    await page.waitForTimeout(800);
    await waitSettled(page);
    report.rows.afterReplacementReminder = {
      schedule: await page.locator('.garage-schedule').innerText(),
      names: await page.locator('.garage-schedule .garage-reading__value').allInnerTexts(),
    };
    await shot(page, 'strict-e-replacement-reminder-1280');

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
    await shot(page, 'strict-e-restore-archived-reminder-1280');
    note('archivedReminderRestoreAfter', report.rows.archivedReminderRestoreAfter);
    if (report.rows.archivedReminderRestoreAfter.activeTireCount > 1) {
      fail('duplicate-reminder-restore', 'Restore recreated a second active Tire rotation');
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
      isoCopy: isoDates((await page.locator('#garage-last-reading').innerText().catch(() => '')) + '\n' + (await page.locator('form[data-editing="reading"] .garage-help').allInnerTexts()).join('\n')),
    };
    await shot(page, 'strict-e-reading-form-1280');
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
    await shot(page, 'strict-e-decrease-1280');
    if (!/lower than/i.test(report.rows.decrease.fieldError + report.rows.decrease.error.join(' '))) {
      fail('decrease-not-rejected', JSON.stringify(report.rows.decrease));
    }
    if (report.rows.decrease.formStillOpen) await visibleCancel(page);

    // Future date rejection
    await page.getByRole('button', { name: 'Update reading' }).click();
    await page.locator('#garage-reading-value').waitFor();
    await page.locator('#garage-reading-date').fill('2026-12-29');
    await page.locator('#garage-reading-value').fill('12451');
    await visibleSave(page, 'Save reading');
    await page.waitForTimeout(300);
    report.rows.futureDate = {
      error: await page.locator('.garage-error, [role="alert"], .ui-field__error').allInnerTexts(),
      formText: await page.locator('form[data-editing="reading"]').innerText().catch(() => ''),
      stillOpen: await page.locator('#garage-reading-value').count(),
      dateFields: await dateFieldAudit(page),
    };
    await shot(page, 'strict-e-future-date-1280');
    if (!report.rows.futureDate.stillOpen) fail('future-date-accepted', 'A future reading date was saved');
    if (report.rows.futureDate.stillOpen) await visibleCancel(page);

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
    await shot(page, 'strict-e-hatch-schedule-before-visit-1280');
    const scheduleText = report.rows.hatchScheduleBeforeVisit.schedule || '';
    if (!/180 mi past your target/.test(scheduleText) || !/Sunday, Feb 28, 2027/.test(scheduleText) || !/42,000 mi/.test(scheduleText)) {
      fail('g04-thresholds', `Hatch schedule did not match the architecture example: ${scheduleText}`);
    }

    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    report.rows.visitFormDefault = {
      date: await page.locator('#garage-visit-date').inputValue(),
      formText: await page.locator('form[data-editing="visit"]').innerText(),
      dateFields: await dateFieldAudit(page),
    };
    await shot(page, 'strict-e-visit-date-field-1280');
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
    await shot(page, 'strict-e-visit-preview-1280');
    note('visitPreview', report.rows.visitPreview);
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
      schedule: await page.locator('.garage-schedule').innerText().catch(() => ''),
      isoCopy: isoDates(await garageBody(page)),
    };
    await shot(page, 'strict-e-after-visit-1280');
    await page.getByRole('link', { name: 'Overview' }).click();
    await waitSettled(page);
    report.rows.latestVisit = await page.locator('.garage-help').filter({ hasText: 'Latest visit' }).allInnerTexts();
    await shot(page, 'strict-e-latest-visit-line-1280');

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    report.rows.historyAfterVisit = await dateAudit(page);
    await shot(page, 'strict-e-history-undo-1280');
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
    await shot(page, 'strict-e-after-undo-1280');
    note('scheduleAfterUndo', { schedule: report.rows.scheduleAfterUndo.schedule });
    if (!/180 mi past your target/.test(report.rows.scheduleAfterUndo.schedule || '')) {
      fail('g05-undo', `Undo did not restore prior thresholds: ${report.rows.scheduleAfterUndo.schedule}`);
    }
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
    await shot(page, 'strict-e-wagon-firstpaint-390');

    const showAllWagon = page.getByRole('button', { name: /Show all/ });
    if (await showAllWagon.count()) {
      await showAllWagon.click();
      await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.wagonShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-e-wagon-showall-firstpaint-390');
    }
    const lastWagon = page.locator('.garage-readings .garage-reading').last();
    if (await lastWagon.count()) {
      await lastWagon.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.wagonAfterScroll = await measureReadings(page);
      await shot(page, 'strict-e-wagon-last-reading-390');
    }

    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.hatchFirstPaint = await measureReadings(page);
    report.rows.hatchDates390 = await dateAudit(page);
    await shot(page, 'strict-e-hatch-firstpaint-390');
    note('hatchFirstPaint', report.rows.hatchFirstPaint);

    const showAllHatch = page.getByRole('button', { name: /Show all/ });
    if (await showAllHatch.count()) {
      report.rows.hatchShowAllControl = (await measureReadings(page)).showAll;
      await showAllHatch.click();
      await page.waitForTimeout(250);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      report.rows.hatchShowAllFirstPaint = await measureReadings(page);
      await shot(page, 'strict-e-hatch-showall-firstpaint-390');
      note('hatchShowAllFirstPaint', report.rows.hatchShowAllFirstPaint);
      if (!report.rows.hatchShowAllFirstPaint.lastRowClearsDock || !report.rows.hatchShowAllFirstPaint.editClearsDock || !report.rows.hatchShowAllFirstPaint.removeClearsDock) {
        fail('four-reading-390-dock', JSON.stringify(report.rows.hatchShowAllFirstPaint));
      }
    } else {
      fail('four-reading-show-all-missing', 'Hatch did not offer Show all 4 readings');
    }
    const lastHatch = page.locator('.garage-readings .garage-reading').last();
    if (await lastHatch.count()) {
      await lastHatch.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.hatchAfterScroll = await measureReadings(page);
      await shot(page, 'strict-e-hatch-last-reading-390');
      await lastHatch.getByRole('button', { name: 'Edit', exact: true }).click({ timeout: 5000 }).catch((error) => note('hatchEditClickError', { message: String(error) }));
      await page.waitForTimeout(300);
      report.rows.hatchEdit = {
        heading: await page.locator('h3').allInnerTexts(),
        value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
        date: await page.locator('#garage-reading-date').inputValue().catch(() => null),
        dateFields: await dateFieldAudit(page),
        formText: await page.locator('form[data-editing="reading"]').innerText().catch(() => ''),
      };
      await shot(page, 'strict-e-hatch-edit-390');
      if (await page.locator('#garage-reading-value').count()) await visibleCancel(page);
    }

    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    report.rows.hatchHistory390 = await dateAudit(page);
    await shot(page, 'strict-e-hatch-history-390');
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
      await shot(page, 'strict-e-hatch-history-last-390');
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
    await shot(page, 'strict-e-keyboard-probe-390');
    await visibleCancel(page);
    await context.close();
  }

  // ---------- G03 meter replacement on probe, then G07 ----------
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
    };
    await shot(page, 'strict-e-archive-preview-1280');
    note('archivePreview', report.rows.archivePreview);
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
    await shot(page, 'strict-e-archived-hatch-delete-1280');
    note('afterArchiveHatch', report.rows.afterArchiveHatch);
    if (!/Sunday, Dec 20/.test((report.rows.afterArchiveHatch.archivedNotice || []).join(' '))) {
      fail('archive-date-not-confirmed', JSON.stringify(report.rows.afterArchiveHatch.archivedNotice));
    }
    if (report.rows.afterArchiveHatch.editCount || report.rows.afterArchiveHatch.logService) {
      fail('archived-not-readonly', 'Archived hatch still offered Edit or Log service');
    }

    report.rows.deleteUi = {
      archiveText: await page.locator('.garage-archive').innerText(),
      phrase: await page.locator('#garage-delete-phrase').count(),
      remove: await page.getByRole('button', { name: 'Remove permanently' }).count(),
      hasReadingCount: /\d+\s+readings?/.test(await page.locator('.garage-archive').innerText()),
      hasVisitCount: /\d+\s+visits?/.test(await page.locator('.garage-archive').innerText()),
      hasReminderCount: /\d+\s+reminders?/.test(await page.locator('.garage-archive').innerText()),
      suggestsBackup: /backup/i.test(await page.locator('.garage-archive').innerText()),
    };
    if (!report.rows.deleteUi.hasReadingCount || !report.rows.deleteUi.hasVisitCount || !report.rows.deleteUi.hasReminderCount) {
      fail('permanent-delete-missing-counts', report.rows.deleteUi.archiveText);
    }
    if (!report.rows.deleteUi.suggestsBackup) fail('permanent-delete-no-backup', report.rows.deleteUi.archiveText);
    await page.locator('#garage-delete-phrase').fill('wrong name');
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await page.waitForTimeout(400);
    report.rows.deleteWrongPhrase = {
      error: await page.locator('.garage-error, [role="alert"]').allInnerTexts(),
      stillThere: await page.locator('#garage-vehicle-name').innerText(),
    };
    await shot(page, 'strict-e-delete-wrong-phrase-1280');
    if (report.rows.deleteWrongPhrase.stillThere !== hatchName) fail('wrong-phrase-deleted', 'Wrong phrase removed the hatch');

    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    report.rows.restorePreviewHatchBefore = await page.locator('.garage-archive').innerText();
    await page.getByRole('button', { name: 'Restore vehicle' }).click();
    await page.waitForTimeout(300);
    report.rows.restorePreviewHatch = {
      text: await page.locator('.garage-archive').innerText(),
    };
    await shot(page, 'strict-e-restore-preview-hatch-1280');
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterRestoreHatch = {
      body: await garageBody(page),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await shot(page, 'strict-e-restored-hatch-1280');

    // Probe: seed reading + reminder + visit, archive, check counts, delete
    report.rows.probeCreated = await addVehicleIfMissing(page, probeName, { zone: 'UTC', shot: 'strict-e-probe-create-1280' });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, probeName);
    await addReading(page, { date: '2026-12-12', value: '100', unit: 'mi' });
    await addReading(page, { date: '2026-12-12', value: '100', unit: 'mi' });
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    await addTireRotation(page, '100');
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
    report.rows.probeBeforeArchive = {
      readings: await page.locator('.garage-readings .garage-reading__value').allInnerTexts(),
      body: await garageBody(page),
    };

    // Meter replacement with missing closing on probe before archive
    await page.getByRole('button', { name: 'Record meter replacement' }).click();
    await page.locator('#garage-replace-opening').waitFor();
    await page.locator('#garage-replace-date').fill('2026-12-20');
    await page.locator('#garage-replace-opening').fill('10');
    await visibleSave(page, 'Save replacement');
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.probeReplacementGap = {
      body: await garageBody(page),
      gap: await page.locator('.garage-notice').allInnerTexts(),
    };
    await shot(page, 'strict-e-probe-meter-gap-1280');
    if (!(report.rows.probeReplacementGap.gap || []).some((t) => /Continuity stays unknown|meter/i.test(t))) {
      fail('meter-gap-missing', JSON.stringify(report.rows.probeReplacementGap));
    }

    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(250);
    if (await page.locator('#garage-archive-on').count()) {
      await page.locator('#garage-archive-on').fill('2026-12-20');
    }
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
        const date = page.locator('#garage-archive-on');
        if (await date.count()) await date.fill('2026-12-28');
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
    await shot(page, 'strict-e-no-active-1280');
    note('lastActiveEmpty', report.rows.lastActiveEmpty);
    if (report.rows.lastActiveEmpty.viewArchivedCount !== 1) {
      fail('duplicate-view-archived', `View archived count ${report.rows.lastActiveEmpty.viewArchivedCount}`);
    }

    const clicked = await clickViewArchived(page);
    report.rows.afterViewArchived = {
      clicked,
      body: await garageBody(page),
      links: await listLinks(page),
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
      body: await garageBody(page),
      unreadable: (await garageBody(page)).includes('No readable vehicles are available'),
    };
    await shot(page, 'strict-e-restore-first-from-archived-view-1280');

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
    };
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
      privacy: await privacyAudit(page),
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
  await writeFile(`${out}/strict-e-g03-run.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('DEFECTS', JSON.stringify(report.defects, null, 2));
  console.log('WROTE', `${out}/strict-e-g03-run.json`);
}
