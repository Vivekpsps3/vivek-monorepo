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
  if (theme === 'dark') {
    await context.addInitScript(() => {
      localStorage.setItem('suite-theme', 'dark');
    });
  } else {
    await context.addInitScript(() => {
      localStorage.setItem('suite-theme', 'light');
    });
  }
  const page = await context.newPage();
  page.on('pageerror', (error) => note('pageerror', { message: error.message }));
  page.on('dialog', async (dialog) => {
    note('dialog', { type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  });
  return { context, page };
}

async function garageState(page) {
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function waitSettled(page, timeout = 30000) {
  await page.locator('[data-garage-state]').waitFor({ timeout });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout });
  return garageState(page);
}

async function shot(page, name) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url(), title: await page.title() });
}

async function dismissToasts(page) {
  const close = page.locator('.toast-host button, .toast button, [data-toast] button').filter({ hasText: /×|Dismiss|Close/i });
  const count = await close.count();
  for (let i = 0; i < Math.min(count, 6); i += 1) {
    await close.nth(0).click({ timeout: 800 }).catch(() => {});
  }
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
    state: await garageState(page),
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
    const hit = document.elementFromPoint(cx, cy);
    const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
    return {
      selector: sel,
      tag: el.tagName,
      id: el.id,
      text: (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      className: el.className,
      disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
      x: r.x, y: r.y, width: r.width, height: r.height,
      top: r.top, bottom: r.bottom, left: r.left, right: r.right,
      minHeight: style.minHeight,
      display: style.display,
      visibility: style.visibility,
      background: style.backgroundColor,
      color: style.color,
      opacity: style.opacity,
      inViewport: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
      fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
      covered,
      hitTag: hit ? hit.tagName : null,
      hitClass: hit ? String(hit.className).slice(0, 80) : null,
      hitText: hit ? (hit.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
    };
  }, selector);
}

async function inspectReadingChrome(page, label) {
  const data = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const editing = document.querySelector('.phone-dock.is-editing');
    const form = document.querySelector('form.garage-form--reading');
    const field = document.querySelector('#garage-reading-value');
    const cancel = form?.querySelector('[data-edit-cancel], button.btn-secondary');
    const save = form?.querySelector('[data-edit-commit], button[type="submit"]');
    const nativeBtns = [...(form?.querySelectorAll('button.btn') || [])].map((el) => ({
      text: el.textContent.trim(),
      className: el.className,
      dataCancel: el.hasAttribute('data-edit-cancel'),
      dataCommit: el.hasAttribute('data-edit-commit'),
      type: el.getAttribute('type'),
    }));
    const uiButtons = [...(form?.querySelectorAll('ui-button') || [])].map((el) => el.textContent.trim());
    const commit = form?.querySelector('.garage-commit');
    const commitStyle = commit ? getComputedStyle(commit) : null;
    const toasts = [...document.querySelectorAll('.toast, .toast-host *, [role="status"]')]
      .filter((el) => el.getBoundingClientRect().height > 0)
      .slice(0, 12)
      .map((el) => ({
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        className: String(el.className).slice(0, 60),
      }));
    return {
      url: location.href,
      title: document.title,
      theme: document.documentElement.getAttribute('data-theme'),
      zoom: document.documentElement.style.zoom || getComputedStyle(document.documentElement).zoom,
      inner: { w: innerWidth, h: innerHeight },
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dockLabel: dock?.getAttribute('aria-label') || null,
      dockEditing: !!editing,
      dockButtons: dock ? [...dock.querySelectorAll('a,button')].map((el) => el.textContent.trim()) : [],
      formMounted: !!form,
      fieldValue: field ? field.value : null,
      fieldFocused: document.activeElement === field,
      activeId: document.activeElement?.id || null,
      activeTag: document.activeElement?.tagName || null,
      activeText: (document.activeElement?.innerText || document.activeElement?.value || '').toString().slice(0, 40),
      nativeBtns,
      uiButtons,
      commitPosition: commitStyle?.position || null,
      saveClass: save?.className || null,
      saveDisabled: save ? save.disabled : null,
      saveText: save?.textContent.trim() || null,
      cancelText: cancel?.textContent.trim() || null,
      lastContext: document.querySelector('#garage-last-reading')?.textContent || null,
      odometerHelp: [...document.querySelectorAll('.garage-odometer .garage-help')].map((el) => el.textContent.trim()),
      lastGauge: document.querySelector('.garage-odometer__last')?.textContent.trim() || null,
      lastDate: document.querySelector('.garage-odometer__date')?.textContent.trim() || null,
      vehicleName: document.querySelector('#garage-vehicle-name')?.textContent.trim() || null,
      error: document.querySelector('.garage-form--reading .garage-error, [data-field-invalid="true"]')?.textContent.trim() || null,
      fieldError: document.querySelector('#garage-reading-value')?.closest('ui-field')?.textContent || null,
      corrections: [...document.querySelectorAll('.garage-corrections button, .garage-corrections ui-button')].map((el) => el.textContent.trim()),
      toasts,
    };
  });
  data.field = await measure(page, '#garage-reading-value');
  data.cancel = await measure(page, 'form.garage-form--reading [data-edit-cancel]');
  data.save = await measure(page, 'form.garage-form--reading [data-edit-commit]');
  data.dock = await measure(page, '.phone-dock');
  data.dockCancel = await measure(page, '.phone-dock.is-editing button:not(.phone-dock__commit)');
  data.dockSave = await measure(page, '.phone-dock.is-editing .phone-dock__commit');
  data.fieldCoveredByDock = overlap(data.field, data.dock);
  data.cancelCoveredByDock = overlap(data.cancel, data.dock);
  data.saveCoveredByDock = overlap(data.save, data.dock);
  data.fieldCoveredByFormActions = overlap(data.field, data.cancel) || overlap(data.field, data.save);
  note(label, data);
  return data;
}

async function privacy(page, extraNeedles = []) {
  const url = page.url();
  const title = await page.title();
  const needles = [vehicleName, 'wagon', 'VIN', 'plate', ...extraNeedles].filter(Boolean);
  const hay = `${url} ${title}`.toLowerCase();
  const leaked = needles.filter((n) => hay.includes(String(n).toLowerCase()));
  const secrets = await page.evaluate(() => {
    const plate = document.querySelector('.garage-secret')?.innerText || '';
    return {
      plateHidden: /Hidden/.test(document.body.innerText),
      facts: [...document.querySelectorAll('.garage-facts dt')].map((el) => el.textContent.trim()),
    };
  });
  return { url, title, leaked, opaque: /\/garage\?v=gar_[A-Za-z0-9_-]{22}$/.test(url) || url.endsWith('/garage'), secrets };
}

async function tabOrder(page) {
  const seen = [];
  await page.locator('#garage-reading-date').focus();
  for (let i = 0; i < 12; i += 1) {
    const current = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        id: el?.id || '',
        tag: el?.tagName || '',
        text: (el?.innerText || el?.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        type: el?.getAttribute('type') || '',
      };
    });
    seen.push(current);
    await page.keyboard.press('Tab');
  }
  return seen;
}

async function lockDesktop(page) {
  const lock = page.getByRole('button', { name: 'Lock', exact: true });
  if (await lock.count()) {
    await lock.click();
    return 'header-lock';
  }
  await page.goto(base + '/settings/finance', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Lock Finance/ }).click();
  return 'settings-lock';
}

async function lockPhone(page) {
  await page.goto(base + '/settings', { waitUntil: 'networkidle' });
  const finance = page.getByRole('link', { name: /Finance/ }).first();
  if (await finance.count()) await finance.click();
  else await page.goto(base + '/settings/finance', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Lock Finance/ }).first().click();
  return 'settings-lock';
}

try {
  // ---------- Desktop 1280 light ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    const opened = await openWagon(page);
    await dismissToasts(page);
    await shot(page, 'strict-g03-vehicle-1280');

    const layout = await page.evaluate(() => {
      const odo = document.querySelector('.garage-odometer');
      const facts = document.querySelector('.garage-facts');
      const name = document.querySelector('#garage-vehicle-name');
      const last = document.querySelector('.garage-odometer__last');
      const date = document.querySelector('.garage-odometer__date');
      const help = [...document.querySelectorAll('.garage-odometer .garage-help')].map((el) => el.textContent.trim());
      const update = [...document.querySelectorAll('button, ui-button')].find((el) => /Update reading|Add reading/.test(el.textContent || ''));
      const odoBox = odo?.getBoundingClientRect();
      const factsBox = facts?.getBoundingClientRect();
      const nameBox = name?.getBoundingClientRect();
      return {
        name: name?.textContent.trim() || null,
        last: last?.textContent.trim() || null,
        date: date?.textContent.trim() || null,
        help,
        updateText: update?.textContent.trim() || null,
        updateTag: update?.tagName || null,
        odoTop: odoBox?.top ?? null,
        factsTop: factsBox?.top ?? null,
        nameTop: nameBox?.top ?? null,
        gaugeBeforeFacts: odoBox && factsBox ? odoBox.top < factsBox.top : null,
        bodyHasContext: document.body.innerText.includes('not a new observation'),
        draftPrefillProbe: document.querySelector('#garage-reading-value')?.value ?? null,
      };
    });
    const priv = await privacy(page);
    report.rows.unlockOpen = { opened, layout, priv };
    await shot(page, 'strict-g03-gauge-1280');

    // Update reading desktop
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    const prefill = await page.locator('#garage-reading-value').inputValue();
    await page.locator('#garage-reading-value').focus();
    const desktopFocus = await inspectReadingChrome(page, 'desktop-focus');
    desktopFocus.prefill = prefill;
    report.rows.desktopUpdate = desktopFocus;
    await shot(page, 'strict-g03-reading-1280');

    const desktopTargets = await page.evaluate(() => {
      const nodes = [
        ...document.querySelectorAll('form.garage-form--reading input, form.garage-form--reading select, form.garage-form--reading button, form.garage-form--reading ui-button, .garage-odometer button, .garage-odometer ui-button, .garage-reading button, .garage-reading ui-button, .garage-list__link'),
      ];
      return nodes.map((el) => {
        const inner = el.tagName === 'UI-BUTTON' ? el.querySelector('button, a') : el;
        const target = inner || el;
        const r = target.getBoundingClientRect();
        return {
          tag: el.tagName,
          text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
          w: r.width,
          h: r.height,
          pass: r.width >= 44 && r.height >= 44,
        };
      });
    });
    report.rows.desktopTargets = desktopTargets;
    await shot(page, 'strict-g03-targets-1280');

    // Keyboard tab
    const tabs = await tabOrder(page);
    report.rows.desktopTab = tabs;
    await shot(page, 'strict-g03-keyboard-1280');

    // Escape
    await page.locator('#garage-reading-value').fill('99999');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const afterEscape = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
      value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
    };
    report.rows.desktopEscape = afterEscape;
    await shot(page, 'strict-g03-escape-1280');

    // Cancel
    if (await page.locator('#garage-reading-value').count()) {
      await page.locator('form.garage-form--reading [data-edit-cancel]').click();
      await page.waitForTimeout(300);
    }
    const afterCancel = {
      formOpen: await page.locator('#garage-reading-value').count(),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
    };
    report.rows.desktopCancel = afterCancel;

    // Decrease
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    const lastBefore = await page.locator('.garage-odometer__last').innerText();
    await page.locator('#garage-reading-value').fill('1');
    await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(500);
    const decrease = await inspectReadingChrome(page, 'desktop-decrease');
    decrease.lastBefore = lastBefore;
    decrease.firstInvalid = await page.evaluate(() => ({
      activeId: document.activeElement?.id || null,
      invalid: document.querySelector('[data-field-invalid="true"]')?.id || document.querySelector('[data-field-invalid="true"]')?.tagName || null,
    }));
    decrease.saveLooksPrimary = await page.evaluate(() => {
      const save = document.querySelector('form.garage-form--reading [data-edit-commit]');
      if (!save) return null;
      const style = getComputedStyle(save);
      return {
        className: save.className,
        disabled: save.disabled,
        background: style.backgroundColor,
        opacity: style.opacity,
        text: save.textContent.trim(),
      };
    });
    report.rows.desktopDecrease = decrease;
    await shot(page, 'strict-g03-decrease-1280');

    // Correction buttons reachable?
    const correctionBoxes = [];
    const corr = page.locator('.garage-corrections button, .garage-corrections ui-button button');
    const corrCount = await corr.count();
    for (let i = 0; i < corrCount; i += 1) {
      correctionBoxes.push(await corr.nth(i).boundingBox());
    }
    report.rows.desktopCorrectionBoxes = correctionBoxes;

    // Cancel decrease, then valid Enter save
    await page.locator('form.garage-form--reading [data-edit-cancel]').click();
    await page.locator('#garage-reading-value').waitFor({ state: 'detached', timeout: 10000 });

    const lastText = await page.locator('.garage-odometer__last').innerText();
    const lastNumber = Number(String(lastText).replace(/[^\d.]/g, ''));
    const nextValue = String(Math.floor(lastNumber) + 7);
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').fill(nextValue);
    await page.locator('#garage-reading-value').press('Enter');
    await page.waitForTimeout(1500);
    const afterEnter = {
      formOpen: await page.locator('#garage-reading-value').count(),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      nextValue,
      lastBefore: lastText,
    };
    report.rows.desktopEnterSave = afterEnter;
    await shot(page, 'strict-g03-enter-save-1280');

    // 200% zoom
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').focus();
    const zoom = await inspectReadingChrome(page, 'desktop-zoom200');
    zoom.overflow = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    report.rows.desktopZoom = zoom;
    await shot(page, 'strict-g03-zoom-1280');
    await page.locator('form.garage-form--reading [data-edit-cancel]').click().catch(() => {});
    await page.evaluate(() => { document.documentElement.style.zoom = ''; });

    // Lock with dirty draft
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').fill('55555');
    const beforeLock = {
      value: await page.locator('#garage-reading-value').inputValue(),
      url: page.url(),
      title: await page.title(),
    };
    const lockHow = await lockDesktop(page);
    await page.waitForTimeout(800);
    await page.goto(base + '/garage', { waitUntil: 'networkidle' });
    const lockedState = await waitSettled(page);
    const lockedBody = await page.locator('main.garage, body').innerText();
    const afterLock = {
      lockHow,
      lockedState,
      url: page.url(),
      title: await page.title(),
      hasDraftField: await page.locator('#garage-reading-value').count(),
      hasVehicleName: lockedBody.includes(vehicleName),
      hasDraftValue: lockedBody.includes('55555'),
      body: lockedBody.slice(0, 500),
    };
    report.rows.desktopLock = { beforeLock, afterLock };
    await shot(page, 'strict-g03-lock-1280');

    // Re-unlock and confirm draft gone
    await unlockIfNeeded(page);
    await openWagon(page);
    const afterUnlock = {
      formOpen: await page.locator('#garage-reading-value').count(),
      bodyHasDraft: (await page.locator('main.garage').innerText()).includes('55555'),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
    };
    report.rows.desktopUnlockAfterLock = afterUnlock;
    await context.close();
  }

  // ---------- Desktop dark ----------
  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'dark');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await dismissToasts(page);
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').focus();
    const dark = await inspectReadingChrome(page, 'desktop-dark');
    dark.themeAttr = theme;
    report.rows.desktopDark = dark;
    await shot(page, 'strict-g03-dark-1280');
    await page.locator('#garage-reading-value').fill('1');
    await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(400);
    report.rows.desktopDarkDecrease = await inspectReadingChrome(page, 'desktop-dark-decrease');
    await shot(page, 'strict-g03-dark-decrease-1280');
    await context.close();
  }

  // ---------- Phone 390 light ----------
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    const opened = await openWagon(page);
    await dismissToasts(page);
    const priv = await privacy(page);
    report.rows.phoneOpen = { opened, priv };
    await shot(page, 'strict-g03-vehicle-390');

    const dockIdle = await page.evaluate(() => ({
      label: document.querySelector('.phone-dock')?.getAttribute('aria-label'),
      buttons: [...document.querySelectorAll('.phone-dock a, .phone-dock button')].map((el) => el.textContent.trim()),
      headerLockVisible: !!document.querySelector('.lock-toggle') && getComputedStyle(document.querySelector('.lock-toggle')).display !== 'none',
    }));
    report.rows.phoneDockIdle = dockIdle;

    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    // Focus may already be on odometer from openReadingEditor
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(400);
    const phoneFocus = await inspectReadingChrome(page, 'phone-focus');
    report.rows.phoneFocus = phoneFocus;
    await shot(page, 'strict-g03-focus-390');

    const phoneTargets = await page.evaluate(() => {
      const nodes = [
        ...document.querySelectorAll('form.garage-form--reading input, form.garage-form--reading select, form.garage-form--reading button, form.garage-form--reading ui-button button, .phone-dock button, .phone-dock a, .garage-odometer button, .garage-reading ui-button button, .garage-list__link'),
      ];
      return nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          tag: el.tagName,
          text: (el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          pass: r.width + 0.5 >= 44 && r.height + 0.5 >= 44,
        };
      });
    });
    report.rows.phoneTargets = phoneTargets;

    // Duplicate Cancel/Save?
    report.rows.phoneDuplicateActions = await page.evaluate(() => ({
      formCancel: [...document.querySelectorAll('form.garage-form--reading button')].map((el) => el.textContent.trim()),
      dock: [...document.querySelectorAll('.phone-dock button')].map((el) => el.textContent.trim()),
      formCancelVisible: (() => {
        const el = document.querySelector('form.garage-form--reading [data-edit-cancel]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && r.height > 0;
      })(),
    }));

    // Decrease on phone
    await page.locator('#garage-reading-value').fill('1');
    const dockSave = page.locator('.phone-dock.is-editing .phone-dock__commit');
    if (await dockSave.count()) await dockSave.click();
    else await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(500);
    const phoneDecrease = await inspectReadingChrome(page, 'phone-decrease');
    report.rows.phoneDecrease = phoneDecrease;
    await shot(page, 'strict-g03-decrease-390');

    // Keyboard on phone
    const phoneTabs = await tabOrder(page);
    report.rows.phoneTab = phoneTabs;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.rows.phoneEscape = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
    };

    // Cancel via dock if editing, else form
    if (await page.locator('.phone-dock.is-editing').count()) {
      await page.locator('.phone-dock.is-editing button').first().click();
    } else if (await page.locator('form.garage-form--reading [data-edit-cancel]').count()) {
      await page.locator('form.garage-form--reading [data-edit-cancel]').click();
    }
    await page.waitForTimeout(400);
    report.rows.phoneCancel = {
      formOpen: await page.locator('#garage-reading-value').count(),
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
    };
    await shot(page, 'strict-g03-after-cancel-390');

    // 200% zoom phone
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(300);
    report.rows.phoneZoom = await inspectReadingChrome(page, 'phone-zoom200');
    await shot(page, 'strict-g03-zoom-390');
    await page.evaluate(() => { document.documentElement.style.zoom = ''; });
    if (await page.locator('form.garage-form--reading [data-edit-cancel]').count()) {
      await page.locator('form.garage-form--reading [data-edit-cancel]').click().catch(() => {});
    }

    // Lock draft on phone
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').fill('44444');
    const phoneLockHow = await lockPhone(page);
    await page.waitForTimeout(800);
    await page.goto(base + '/garage', { waitUntil: 'networkidle' });
    const phoneLocked = await waitSettled(page);
    const phoneLockedBody = await page.locator('body').innerText();
    report.rows.phoneLock = {
      phoneLockHow,
      phoneLocked,
      hasDraftField: await page.locator('#garage-reading-value').count(),
      hasVehicleName: phoneLockedBody.includes(vehicleName),
      hasDraftValue: phoneLockedBody.includes('44444'),
      url: page.url(),
      title: await page.title(),
      body: phoneLockedBody.slice(0, 400),
    };
    await shot(page, 'strict-g03-lock-390');
    await unlockIfNeeded(page);
    await openWagon(page);
    report.rows.phoneUnlockAfterLock = {
      formOpen: await page.locator('#garage-reading-value').count(),
      bodyHasDraft: (await page.locator('main.garage').innerText()).includes('44444'),
    };
    await context.close();
  }

  // ---------- Phone dark ----------
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'dark');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await dismissToasts(page);
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(300);
    report.rows.phoneDark = await inspectReadingChrome(page, 'phone-dark');
    await shot(page, 'strict-g03-dark-390');
    await context.close();
  }

  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.crash = String(error && error.stack ? error.stack : error);
  note('crash', { error: report.crash });
} finally {
  await writeFile(`${out}/strict-g03-run.json`, JSON.stringify(report, null, 2));
  await browser.close();
}

console.log('WROTE', `${out}/strict-g03-run.json`);
if (report.crash) process.exit(1);
