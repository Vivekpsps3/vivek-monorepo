import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'Synthetic wagon';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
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
  });
  await context.addCookies(cookies());
  await context.addInitScript((choice) => {
    localStorage.setItem('suite-theme', choice);
  }, theme);
  const page = await context.newPage();
  page.dialogMode = 'accept-discard';
  page.on('pageerror', (error) => note('pageerror', { message: error.message }));
  page.on('dialog', async (dialog) => {
    const entry = { type: dialog.type(), message: dialog.message(), mode: page.dialogMode };
    report.dialogs.push(entry);
    note('dialog', entry);
    if (dialog.message() === 'Discard this reading draft?') {
      if (page.dialogMode === 'dismiss-discard') await dialog.dismiss();
      else await dialog.accept();
      return;
    }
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
    return {
      present: !!overlay,
      text: text.replace(/\s+/g, ' ').trim().slice(0, 400),
    };
  });
}

async function dismissOverlay(page) {
  const before = await overlayState(page);
  if (!before.present) return before;
  note('vite-overlay', before);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const after = await overlayState(page);
  if (after.present) {
    await page.evaluate(() => {
      document.querySelector('vite-error-overlay')?.remove();
    });
  }
  return { before, afterDismiss: await overlayState(page) };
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
  await page.locator('main.garage, main.page, #workspace-content').first().waitFor({ timeout: 10000 }).catch(() => {});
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

async function openWagon(page) {
  const state = await unlockIfNeeded(page);
  const body = await page.locator('main.garage').innerText();
  if (!body.includes(vehicleName)) {
    throw new Error(`Synthetic wagon missing. state=${state} body=${body.slice(0, 400)}`);
  }
  const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
  return {
    state: await page.locator('[data-garage-state]').getAttribute('data-garage-state'),
    url: page.url(),
    title: await page.title(),
    name: await page.locator('#garage-vehicle-name').innerText(),
  };
}

function overlap(a, b) {
  if (!a || !b) return null;
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function measure(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hit = (r.width > 0 && r.height > 0) ? document.elementFromPoint(cx, cy) : null;
    const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
    return {
      selector: sel,
      tag: el.tagName,
      id: el.id,
      text: (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      className: String(el.className).slice(0, 80),
      disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
      tabIndex: el.tabIndex,
      ariaHidden: el.getAttribute('aria-hidden'),
      x: r.x, y: r.y, width: r.width, height: r.height,
      top: r.top, bottom: r.bottom, left: r.left, right: r.right,
      display: style.display,
      visibility: style.visibility,
      clip: style.clip,
      position: style.position,
      background: style.backgroundColor,
      inViewport: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
      fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
      covered,
      hitTag: hit ? hit.tagName : null,
      hitClass: hit ? String(hit.className).slice(0, 80) : null,
      hitText: hit ? (hit.innerText || hit.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
    };
  }, selector);
}

async function lastReadingReach(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('.garage-reading')];
    const last = rows[rows.length - 1] || null;
    const dock = document.querySelector('.phone-dock');
    const dockBox = dock ? dock.getBoundingClientRect() : null;
    const buttons = last ? [...last.querySelectorAll('button, ui-button')] : [];
    const measureEl = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return {
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        top: r.top, bottom: r.bottom, left: r.left, right: r.right,
        width: r.width, height: r.height,
        fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
        fullyAboveDock: dockBox ? r.bottom <= dockBox.top + 0.5 : true,
        hitTag: hit ? hit.tagName : null,
        hitText: hit ? (hit.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40) : null,
        hitIsSelf: !!(hit && (el === hit || el.contains(hit) || hit.contains(el))),
      };
    };
    const edit = buttons.find((el) => (el.innerText || '').trim() === 'Edit') || last?.querySelector('ui-button');
    const remove = buttons.find((el) => (el.innerText || '').trim() === 'Remove');
    return {
      scrollY: window.scrollY,
      inner: { w: innerWidth, h: innerHeight },
      readingCount: rows.length,
      lastRow: measureEl(last),
      lastValue: last?.querySelector('.garage-reading__value')?.textContent.trim() || null,
      lastDate: last?.querySelector('.garage-list__meta')?.textContent.trim() || null,
      edit: measureEl(edit),
      remove: measureEl(remove),
      dock: dockBox ? {
        label: dock.getAttribute('aria-label'),
        top: dockBox.top, bottom: dockBox.bottom, height: dockBox.height,
        display: getComputedStyle(dock).display,
        buttons: [...dock.querySelectorAll('a,button')].map((el) => el.textContent.trim()),
      } : null,
      padBottom: getComputedStyle(document.querySelector('main.garage') || document.body).paddingBottom,
      vehiclePad: getComputedStyle(document.querySelector('.garage-vehicle') || document.body).paddingBottom,
    };
  });
}

async function chromeState(page) {
  const data = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const form = document.querySelector('form.garage-form--reading');
    const field = document.querySelector('#garage-reading-value');
    const cancel = form?.querySelector('[data-edit-cancel]');
    const save = form?.querySelector('[data-edit-commit]');
    const commit = form?.querySelector('.garage-commit');
    const commitStyle = commit ? getComputedStyle(commit) : null;
    const vv = window.visualViewport;
    return {
      url: location.href,
      title: document.title,
      theme: document.documentElement.getAttribute('data-theme'),
      zoom: document.documentElement.style.zoom || getComputedStyle(document.documentElement).zoom,
      inner: { w: innerWidth, h: innerHeight },
      visualViewport: vv ? { height: vv.height, width: vv.width, offsetTop: vv.offsetTop } : null,
      keyboardInsetHtml: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      keyboardInsetHost: getComputedStyle(document.querySelector('suite-private-layout') || document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      dockLabel: dock?.getAttribute('aria-label') || null,
      dockEditing: !!document.querySelector('.phone-dock.is-editing'),
      dockButtons: dock ? [...dock.querySelectorAll('a,button')].map((el) => el.textContent.trim()) : [],
      formMounted: !!form,
      fieldValue: field ? field.value : null,
      fieldFocused: document.activeElement === field,
      activeId: document.activeElement?.id || null,
      activeTag: document.activeElement?.tagName || null,
      activeText: (document.activeElement?.innerText || document.activeElement?.value || '').toString().slice(0, 40),
      cancelTabIndex: cancel ? cancel.tabIndex : null,
      saveTabIndex: save ? save.tabIndex : null,
      cancelAriaHidden: cancel ? cancel.getAttribute('aria-hidden') : null,
      saveAriaHidden: save ? save.getAttribute('aria-hidden') : null,
      commitClip: commitStyle?.clip || null,
      commitWidth: commitStyle?.width || null,
      commitHeight: commitStyle?.height || null,
      lastContext: document.querySelector('#garage-last-reading')?.textContent || null,
      odometerHelp: [...document.querySelectorAll('.garage-odometer .garage-help')].map((el) => el.textContent.trim()),
      lastGauge: document.querySelector('.garage-odometer__last')?.textContent.trim() || null,
      lastDate: document.querySelector('.garage-odometer__date')?.textContent.trim() || null,
      vehicleName: document.querySelector('#garage-vehicle-name')?.textContent.trim() || null,
      error: document.querySelector('.garage-form--reading .garage-error')?.textContent.trim() || null,
      fieldError: document.querySelector('#garage-reading-value')?.closest('ui-field')?.innerText || null,
      corrections: [...document.querySelectorAll('.garage-corrections button, .garage-corrections ui-button')].map((el) => el.textContent.trim()),
      facts: [...document.querySelectorAll('.garage-facts dt')].map((el) => el.textContent.trim()),
      secrets: [...document.querySelectorAll('.garage-secret')].map((el) => el.innerText.replace(/\s+/g, ' ').trim()),
    };
  });
  data.field = await measure(page, '#garage-reading-value');
  data.cancel = await measure(page, 'form.garage-form--reading [data-edit-cancel]');
  data.save = await measure(page, 'form.garage-form--reading [data-edit-commit]');
  data.dock = await measure(page, '.phone-dock');
  data.dockCancel = await measure(page, '.phone-dock.is-editing button:not(.phone-dock__commit)');
  data.dockSave = await measure(page, '.phone-dock.is-editing .phone-dock__commit');
  data.fieldCoveredByDock = overlap(data.field, data.dock);
  data.fieldFullyAboveDock = data.field && data.dock ? data.field.bottom <= data.dock.top + 0.5 : null;
  return data;
}

async function applyKeyboardInset(page, px) {
  await page.evaluate((inset) => {
    const value = `${inset}px`;
    document.documentElement.style.setProperty('--keyboard-inset', value);
    const host = document.querySelector('suite-private-layout');
    if (host) host.style.setProperty('--keyboard-inset', value);
  }, px);
  await page.waitForTimeout(250);
}

async function privacy(page, extraNeedles = []) {
  const url = page.url();
  const title = await page.title();
  const needles = [vehicleName, 'wagon', 'VIN', 'plate', ...extraNeedles].filter(Boolean);
  const hay = `${url} ${title}`.toLowerCase();
  return {
    url,
    title,
    leaked: needles.filter((n) => hay.includes(String(n).toLowerCase())),
  };
}

async function ensureReading(page) {
  const last = await page.locator('.garage-odometer__last').count();
  if (last) return { added: false, last: await page.locator('.garage-odometer__last').innerText() };
  await page.getByRole('button', { name: /Add reading|Update reading/ }).click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
  await page.locator('#garage-reading-value').fill('12450');
  await page.locator('#garage-reading-value').press('Enter');
  await page.waitForTimeout(1500);
  return { added: true, last: await page.locator('.garage-odometer__last').innerText().catch(() => null) };
}

async function openUpdate(page) {
  await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
  await page.waitForTimeout(350);
}

async function cancelOpen(page) {
  const dockCancel = page.locator('.phone-dock.is-editing button').first();
  if (await dockCancel.count() && await dockCancel.isVisible().catch(() => false)) {
    await dockCancel.click();
  } else if (await page.locator('form.garage-form--reading [data-edit-cancel]').count()) {
    await page.locator('form.garage-form--reading [data-edit-cancel]').click();
  }
  await page.waitForTimeout(300);
}

try {
  // --- Desktop unlock, gauge, decrease, keyboard, zoom, dark, lock ---
  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    report.rows.desktopOverlayOnLoad = await overlayState(page);
    await shot(page, 'rereview-overlay-1280');
    const lockedState = await waitSettled(page);
    report.rows.desktopLocked = {
      state: lockedState,
      overlay: await overlayState(page),
      body: (await page.locator('main.garage').innerText()).slice(0, 300),
      ...(await privacy(page)),
    };
    await shot(page, 'rereview-lock-1280');

    const opened = await openWagon(page);
    report.rows.unlockOpen = opened;
    report.rows.desktopPrivacyOpen = await privacy(page);
    await shot(page, 'rereview-vehicle-1280');

    report.rows.ensureReadingDesktop = await ensureReading(page);
    await page.locator('#garage-vehicle-name').waitFor({ timeout: 10000 });
    await shot(page, 'rereview-gauge-1280');
    report.rows.gaugeDesktop = {
      lastGauge: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      lastDate: await page.locator('.garage-odometer__date').innerText().catch(() => null),
      help: await page.locator('.garage-odometer .garage-help').allTextContents(),
      facts: await page.locator('.garage-facts dt').allTextContents(),
    };

    await openUpdate(page);
    report.rows.desktopFocus = await chromeState(page);
    await shot(page, 'rereview-reading-1280');

    await page.locator('#garage-reading-value').fill('1');
    await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(500);
    report.rows.desktopDecrease = await chromeState(page);
    report.rows.desktopDecreaseFocus = await page.evaluate(() => document.activeElement?.id || null);
    await shot(page, 'rereview-decrease-1280');

    const changeDate = page.getByRole('button', { name: 'Change the date' });
    if (await changeDate.count()) {
      await changeDate.click();
      report.rows.desktopCorrectDate = await page.evaluate(() => document.activeElement?.id || null);
    }
    const prior = page.getByRole('button', { name: 'Correct the prior reading' });
    if (await prior.count()) {
      await prior.click();
      await page.waitForTimeout(300);
      report.rows.desktopCorrectPrior = {
        heading: await page.locator('form.garage-form--reading h3').innerText().catch(() => null),
        value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
      };
      await shot(page, 'rereview-correct-prior-1280');
      await cancelOpen(page);
    }
    if (await page.locator('#garage-reading-value').count()) await cancelOpen(page);

    await openUpdate(page);
    await page.locator('#garage-reading-date').focus();
    const desktopTabs = [];
    for (let i = 0; i < 12; i += 1) {
      desktopTabs.push(await page.evaluate(() => ({
        id: document.activeElement?.id || '',
        tag: document.activeElement?.tagName || '',
        text: (document.activeElement?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        tabIndex: document.activeElement?.tabIndex ?? null,
      })));
      await page.keyboard.press('Tab');
    }
    report.rows.desktopTab = desktopTabs;
    report.rows.desktopTabReachedCancel = desktopTabs.some((row) => row.text === 'Cancel');
    report.rows.desktopTabReachedSave = desktopTabs.some((row) => /Save reading/.test(row.text));
    await shot(page, 'rereview-keyboard-1280');

    await page.locator('#garage-reading-value').fill('99999');
    page.dialogMode = 'dismiss-discard';
    const dialogsBeforeDismiss = report.dialogs.length;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.rows.desktopEscapeDismiss = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
      value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
      newDialogs: report.dialogs.slice(dialogsBeforeDismiss),
    };
    page.dialogMode = 'accept-discard';
    const dialogsBeforeAccept = report.dialogs.length;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    report.rows.desktopEscapeAccept = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
      newDialogs: report.dialogs.slice(dialogsBeforeAccept),
    };
    await shot(page, 'rereview-escape-1280');

    const lastText = await page.locator('.garage-odometer__last').innerText();
    const lastNumber = Number(String(lastText).replace(/[^\d.]/g, ''));
    const nextValue = String(Math.floor(lastNumber) + 2);
    await openUpdate(page);
    await page.locator('#garage-reading-value').fill(nextValue);
    await page.locator('#garage-reading-value').press('Enter');
    await page.waitForTimeout(1500);
    report.rows.desktopEnterSave = {
      formOpen: await page.locator('#garage-reading-value').count(),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      nextValue,
      lastBefore: lastText,
    };
    await shot(page, 'rereview-enter-save-1280');

    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await page.waitForTimeout(200);
    report.rows.desktopZoomBeforeOpen = await page.evaluate(() => ({
      zoom: document.documentElement.style.zoom,
      inner: { w: innerWidth, h: innerHeight },
    }));
    await shot(page, 'rereview-zoom-vehicle-1280');
    await openUpdate(page);
    const desktopZoomOpen = await chromeState(page);
    await shot(page, 'rereview-zoom-1280');
    await page.locator('form.garage-form--reading [data-edit-commit]').scrollIntoViewIfNeeded().catch(() => {});
    const desktopZoomSave = await chromeState(page);
    await shot(page, 'rereview-zoom-save-1280');
    await page.locator('#garage-reading-value').scrollIntoViewIfNeeded().catch(() => {});
    const desktopZoomField = await chromeState(page);
    await shot(page, 'rereview-zoom-field-1280');
    report.rows.desktopZoom = { desktopZoomOpen, desktopZoomSave, desktopZoomField };
    await page.evaluate(() => { document.documentElement.style.zoom = ''; });
    await cancelOpen(page);

    await openUpdate(page);
    await page.locator('#garage-reading-value').fill('55555');
    await page.locator('.lock-toggle').click();
    await page.waitForTimeout(800);
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    const desktopLocked = await waitSettled(page);
    const desktopLockedBody = await page.locator('main.garage').innerText();
    report.rows.desktopLock = {
      desktopLocked,
      hasDraftField: await page.locator('#garage-reading-value').count(),
      hasVehicleName: desktopLockedBody.includes(vehicleName),
      hasDraftValue: desktopLockedBody.includes('55555'),
      ...(await privacy(page)),
      body: desktopLockedBody.slice(0, 400),
    };
    await shot(page, 'rereview-lock-after-draft-1280');
    await unlockIfNeeded(page);
    await openWagon(page);
    report.rows.desktopUnlockAfterLock = {
      formOpen: await page.locator('#garage-reading-value').count(),
      bodyHasDraft: (await page.locator('main.garage').innerText()).includes('55555'),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
    };
    await shot(page, 'rereview-unlock-after-lock-1280');
    await context.close();
  }

  // --- Desktop dark ---
  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'dark');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await ensureReading(page);
    await openUpdate(page);
    report.rows.desktopDark = await chromeState(page);
    await shot(page, 'rereview-dark-1280');
    await page.locator('#garage-reading-value').fill('1');
    await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(400);
    report.rows.desktopDarkDecrease = await chromeState(page);
    await shot(page, 'rereview-dark-decrease-1280');
    await cancelOpen(page);
    await context.close();
  }

  // --- Phone 390 first paint, dock, keyboard, zoom, dark, lock ---
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    report.rows.phoneOverlayOnLoad = await overlayState(page);
    await shot(page, 'rereview-overlay-390');
    await openWagon(page);
    report.rows.phoneEnsure = await ensureReading(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    report.rows.phoneFirstPaint = await lastReadingReach(page);
    report.rows.phonePrivacy = await privacy(page);
    report.rows.phoneIdle = await chromeState(page);
    await shot(page, 'rereview-vehicle-firstpaint-390');

    await page.evaluate(() => {
      const last = document.querySelector('.garage-reading:last-child');
      last?.scrollIntoView({ block: 'end' });
    });
    await page.waitForTimeout(200);
    report.rows.phoneLastRowScrolled = await lastReadingReach(page);
    await shot(page, 'rereview-last-row-scrolled-390');
    await page.evaluate(() => window.scrollTo(0, 0));

    await openUpdate(page);
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(400);
    report.rows.phoneFocus = await chromeState(page);
    report.rows.phoneRealKeyboardProbe = await page.evaluate(() => ({
      innerHeight,
      visualHeight: window.visualViewport?.height ?? null,
      visualOffsetTop: window.visualViewport?.offsetTop ?? null,
      keyboardInset: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      active: document.activeElement?.id || null,
    }));
    await shot(page, 'rereview-focus-390');

    const formCancel = await page.evaluate(() => {
      const cancel = document.querySelector('form.garage-form--reading [data-edit-cancel]');
      const save = document.querySelector('form.garage-form--reading [data-edit-commit]');
      return {
        cancelTabIndex: cancel?.tabIndex ?? null,
        saveTabIndex: save?.tabIndex ?? null,
        cancelAriaHidden: cancel?.getAttribute('aria-hidden'),
        saveAriaHidden: save?.getAttribute('aria-hidden'),
      };
    });
    report.rows.phoneClippedControls = formCancel;

    await page.locator('#garage-reading-date').focus();
    const phoneTabs = [];
    for (let i = 0; i < 14; i += 1) {
      phoneTabs.push(await page.evaluate(() => {
        const el = document.activeElement;
        const clipped = !!(el && el.closest('form.garage-form--reading .garage-commit'));
        return {
          id: el?.id || '',
          tag: el?.tagName || '',
          text: (el?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40),
          tabIndex: el?.tabIndex ?? null,
          ariaHidden: el?.getAttribute('aria-hidden'),
          clippedFormAction: clipped,
          dock: document.querySelector('.phone-dock')?.getAttribute('aria-label') || null,
        };
      }));
      await page.keyboard.press('Tab');
    }
    report.rows.phoneTab = phoneTabs;
    await shot(page, 'rereview-tab-390');

    await page.locator('#garage-reading-value').fill('1');
    await page.locator('.phone-dock.is-editing .phone-dock__commit').click();
    await page.waitForTimeout(500);
    report.rows.phoneDecrease = await chromeState(page);
    await shot(page, 'rereview-decrease-390');

    await page.locator('#garage-reading-value').fill('88888');
    page.dialogMode = 'dismiss-discard';
    const phoneDialogsBeforeDismiss = report.dialogs.length;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.rows.phoneEscapeDismiss = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
      value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
      newDialogs: report.dialogs.slice(phoneDialogsBeforeDismiss),
    };
    page.dialogMode = 'accept-discard';
    const phoneDialogsBeforeAccept = report.dialogs.length;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    report.rows.phoneEscapeAccept = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
      dockButtons: await page.locator('.phone-dock a, .phone-dock button').allTextContents(),
      newDialogs: report.dialogs.slice(phoneDialogsBeforeAccept),
    };
    await shot(page, 'rereview-escape-390');

    await openUpdate(page);
    await page.locator('#garage-reading-value').fill('77777');
    const dockCancelDialogs = report.dialogs.length;
    await page.locator('.phone-dock.is-editing button').first().click();
    await page.waitForTimeout(400);
    report.rows.phoneDockCancel = {
      formOpen: await page.locator('#garage-reading-value').count(),
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
      dockButtons: await page.locator('.phone-dock a, .phone-dock button').allTextContents(),
      newDialogs: report.dialogs.slice(dockCancelDialogs),
    };
    await shot(page, 'rereview-after-cancel-390');

    await openUpdate(page);
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(200);
    await applyKeyboardInset(page, 280);
    report.rows.phoneKeyboardInset = await chromeState(page);
    report.rows.phoneKeyboardInsetApplied = await page.evaluate(() => ({
      html: getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      host: getComputedStyle(document.querySelector('suite-private-layout') || document.documentElement).getPropertyValue('--keyboard-inset').trim(),
      dockBottom: document.querySelector('.phone-dock')?.getBoundingClientRect().bottom ?? null,
      innerHeight,
    }));
    await shot(page, 'rereview-keyboard-inset-390');
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('--keyboard-inset');
      document.querySelector('suite-private-layout')?.style.removeProperty('--keyboard-inset');
    });
    await cancelOpen(page);

    const phoneLastText = await page.locator('.garage-odometer__last').innerText();
    const phoneLastNumber = Number(String(phoneLastText).replace(/[^\d.]/g, ''));
    const phoneNext = String(Math.floor(phoneLastNumber) + 1);
    await openUpdate(page);
    await page.locator('#garage-reading-value').fill(phoneNext);
    await page.locator('#garage-reading-value').press('Enter');
    await page.waitForTimeout(1500);
    report.rows.phoneEnterSave = {
      formOpen: await page.locator('#garage-reading-value').count(),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      nextValue: phoneNext,
      lastBefore: phoneLastText,
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
    };
    await shot(page, 'rereview-enter-save-390');

    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await page.waitForTimeout(200);
    report.rows.phoneZoomBeforeOpen = await page.evaluate(() => ({
      zoom: document.documentElement.style.zoom,
      inner: { w: innerWidth, h: innerHeight },
    }));
    await shot(page, 'rereview-zoom-vehicle-390');
    await openUpdate(page);
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(350);
    const phoneZoomOpen = await chromeState(page);
    await shot(page, 'rereview-zoom-390');
    await page.locator('.phone-dock.is-editing .phone-dock__commit').scrollIntoViewIfNeeded().catch(() => {});
    const phoneZoomDock = await chromeState(page);
    report.rows.phoneZoom = { phoneZoomOpen, phoneZoomDock };
    await page.evaluate(() => { document.documentElement.style.zoom = ''; });
    await cancelOpen(page);

    const lastEdit = page.locator('.garage-reading').last().getByRole('button', { name: 'Edit' });
    if (await lastEdit.count()) {
      await lastEdit.click();
      await page.waitForTimeout(300);
      report.rows.phoneEditLast = await chromeState(page);
      await shot(page, 'rereview-edit-390');
      await cancelOpen(page);
    }
    const lastRemove = page.locator('.garage-reading').last().getByRole('button', { name: 'Remove' });
    if (await lastRemove.count()) {
      const beforeRemove = report.dialogs.length;
      await lastRemove.click();
      await page.waitForTimeout(300);
      report.rows.phoneRemoveConfirm = {
        newDialogs: report.dialogs.slice(beforeRemove),
        last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      };
    }

    await context.close();
  }

  // --- Phone dark ---
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'dark');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await ensureReading(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    report.rows.phoneDarkFirstPaint = await lastReadingReach(page);
    await shot(page, 'rereview-dark-vehicle-390');
    await openUpdate(page);
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(350);
    report.rows.phoneDarkFocus = await chromeState(page);
    await shot(page, 'rereview-dark-390');
    await cancelOpen(page);
    await context.close();
  }

  // --- Phone lock ---
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await ensureReading(page);
    await openUpdate(page);
    await page.locator('#garage-reading-value').fill('44444');
    await page.goto(base + '/settings/finance', { waitUntil: 'networkidle', timeout: 60000 });
    const lockBtn = page.getByRole('button', { name: /Lock Finance/ }).first();
    await lockBtn.waitFor({ timeout: 15000 });
    await lockBtn.click();
    await page.waitForTimeout(800);
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    const phoneLocked = await waitSettled(page);
    const phoneLockedBody = await page.locator('main.garage').innerText();
    report.rows.phoneLock = {
      phoneLocked,
      hasDraftField: await page.locator('#garage-reading-value').count(),
      hasVehicleName: phoneLockedBody.includes(vehicleName),
      hasDraftValue: phoneLockedBody.includes('44444'),
      ...(await privacy(page)),
      body: phoneLockedBody.slice(0, 400),
    };
    await shot(page, 'rereview-lock-390');
    await unlockIfNeeded(page);
    await openWagon(page);
    report.rows.phoneUnlockAfterLock = {
      formOpen: await page.locator('#garage-reading-value').count(),
      bodyHasDraft: (await page.locator('main.garage').innerText()).includes('44444'),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
    };
    await shot(page, 'rereview-unlock-after-lock-390');
    report.rows.phonePrivacyAfter = await privacy(page);
    const facts = await page.locator('.garage-facts').innerText().catch(() => '');
    report.rows.phoneFacts = facts.slice(0, 500);
    await context.close();
  }
} catch (error) {
  report.error = { message: error.message, stack: error.stack };
  note('error', report.error);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/rereview-g03-run.json`, JSON.stringify(report, null, 2));
  await browser.close();
  if (report.error) {
    console.error(report.error);
    process.exitCode = 1;
  }
}
