import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'Synthetic wagon';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });
const report = { startedAt: new Date().toISOString(), steps: [], rows: {} };

function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });

async function newPage(viewport, theme = 'light') {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  await context.addInitScript((choice) => {
    localStorage.setItem('suite-theme', choice);
  }, theme);
  const page = await context.newPage();
  page.on('pageerror', (error) => note('pageerror', { message: error.message }));
  page.on('dialog', async (dialog) => {
    note('dialog', { type: dialog.type(), message: dialog.message() });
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
  if (state === 'locked' || state === 'absent') {
    const link = state === 'absent' ? 'Set up vault' : 'Unlock';
    await page.getByRole('link', { name: link }).click();
    if (state === 'absent') {
      await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
      await page.getByLabel('Confirm passphrase', { exact: true }).fill(passphrase);
      await page.getByRole('button', { name: 'Create vault' }).click();
    } else {
      await page.locator('#vault-passphrase').fill(passphrase);
      await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    }
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    state = await waitSettled(page);
  }
  return state;
}

async function openWagon(page) {
  await unlockIfNeeded(page);
  const body = await page.locator('main.garage').innerText();
  if (!body.includes(vehicleName)) throw new Error(`wagon missing: ${body.slice(0, 300)}`);
  const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
}

function overlap(a, b) {
  if (!a || !b) return null;
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function box(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
    const cy = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 0), innerHeight - 1);
    const hit = document.elementFromPoint(cx, cy);
    const covered = !hit || !(el === hit || el.contains(hit) || hit.contains(el));
    return {
      selector: sel,
      text: (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      x: r.x, y: r.y, width: r.width, height: r.height,
      top: r.top, bottom: r.bottom,
      inViewport: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
      fullyInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
      covered,
      hitText: hit ? (hit.innerText || hit.tagName || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
    };
  }, selector);
}

async function chromeState(page) {
  const data = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const form = document.querySelector('form.garage-form--reading');
    return {
      url: location.href,
      title: document.title,
      theme: document.documentElement.getAttribute('data-theme'),
      zoom: document.documentElement.style.zoom || '1',
      inner: { w: innerWidth, h: innerHeight },
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      dockLabel: dock?.getAttribute('aria-label') || null,
      dockEditing: !!document.querySelector('.phone-dock.is-editing'),
      dockButtons: dock ? [...dock.querySelectorAll('a,button')].map((el) => el.textContent.trim()) : [],
      dockDisplay: dock ? getComputedStyle(dock).display : null,
      formMounted: !!form,
      fieldValue: document.querySelector('#garage-reading-value')?.value ?? null,
      activeId: document.activeElement?.id || null,
      lastGauge: document.querySelector('.garage-odometer__last')?.textContent.trim() || null,
      lastContext: document.querySelector('#garage-last-reading')?.textContent || null,
      vehicleName: document.querySelector('#garage-vehicle-name')?.textContent.trim() || null,
      formText: form?.innerText || null,
      corrections: [...document.querySelectorAll('.garage-corrections ui-button button')].map((el) => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim(), w: r.width, h: r.height, top: r.top, bottom: r.bottom, fullyInViewport: r.top >= 0 && r.bottom <= innerHeight };
      }),
      saveClass: document.querySelector('form.garage-form--reading [data-edit-commit]')?.className || null,
      saveDisabled: document.querySelector('form.garage-form--reading [data-edit-commit]')?.disabled ?? null,
      nativeBtns: [...(form?.querySelectorAll('button.btn') || [])].map((el) => el.textContent.trim()),
      uiButtons: [...(form?.querySelectorAll('ui-button') || [])].map((el) => el.textContent.trim()),
      commitPosition: form?.querySelector('.garage-commit') ? getComputedStyle(form.querySelector('.garage-commit')).position : null,
      formCancelVisible: (() => {
        const el = document.querySelector('form.garage-form--reading [data-edit-cancel]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return getComputedStyle(el).display !== 'none' && r.height > 0;
      })(),
      headerLockDisplay: document.querySelector('.lock-toggle') ? getComputedStyle(document.querySelector('.lock-toggle')).display : null,
    };
  });
  data.field = await box(page, '#garage-reading-value');
  data.cancel = await box(page, 'form.garage-form--reading [data-edit-cancel]');
  data.save = await box(page, 'form.garage-form--reading [data-edit-commit]');
  data.dock = await box(page, '.phone-dock');
  data.dockCancel = await box(page, '.phone-dock.is-editing button:not(.phone-dock__commit)');
  data.dockSave = await box(page, '.phone-dock.is-editing .phone-dock__commit');
  data.fieldCoveredByDock = overlap(data.field, data.dock);
  data.cancelCoveredByDock = overlap(data.cancel, data.dock);
  data.saveCoveredByDock = overlap(data.save, data.dock);
  data.fieldCoveredByFormActions = overlap(data.field, data.cancel) || overlap(data.field, data.save);
  data.fieldCoveredByDockCancel = overlap(data.field, data.dockCancel);
  data.fieldCoveredByDockSave = overlap(data.field, data.dockSave);
  return data;
}

async function targets(page) {
  return page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll([
        'form.garage-form--reading input',
        'form.garage-form--reading select',
        'form.garage-form--reading button',
        'form.garage-form--reading ui-button button',
        '.phone-dock button',
        '.phone-dock a',
        '.garage-odometer ui-button button',
        '.garage-reading ui-button button',
        '.garage-list__link',
        '.garage-corrections ui-button button',
      ].join(',')),
    ];
    return nodes.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName,
        text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        pass: r.width + 0.5 >= 44 && r.height + 0.5 >= 44,
      };
    });
  });
}

try {
  // Desktop lock remainder
  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);

    const cdp = await context.newCDPSession(page);
    let pageScaleError = null;
    try {
      await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    } catch (error) {
      pageScaleError = String(error);
    }
    report.rows.desktopPageScaleOpen = {
      pageScaleError,
      updateCovered: await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((el) => /Update reading/.test(el.textContent || ''));
        if (!btn) return { missing: true };
        const r = btn.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return {
          box: { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom },
          hit: hit ? (hit.id || hit.className || hit.tagName) : null,
          covered: !hit || !(btn === hit || btn.contains(hit)),
        };
      }),
    };
    await shot(page, 'strict-g03-pagescale-vehicle-1280');
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }).catch(() => {});

    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').fill('55555');
    const beforeLock = {
      value: await page.locator('#garage-reading-value').inputValue(),
      url: page.url(),
      title: await page.title(),
    };
    await page.getByRole('button', { name: 'Lock', exact: true }).click();
    await page.waitForTimeout(800);
    const afterClick = {
      url: page.url(),
      title: await page.title(),
      state: await page.locator('[data-garage-state]').getAttribute('data-garage-state').catch(() => null),
      hasDraftField: await page.locator('#garage-reading-value').count(),
      body: await page.locator('main.garage').innerText().catch(() => ''),
    };
    await page.goto(base + '/garage', { waitUntil: 'networkidle' });
    const lockedState = await waitSettled(page);
    const lockedMain = await page.locator('main.garage').innerText();
    report.rows.desktopLock = {
      beforeLock,
      afterClick: { ...afterClick, body: afterClick.body.slice(0, 400) },
      lockedState,
      url: page.url(),
      title: await page.title(),
      hasDraftField: await page.locator('#garage-reading-value').count(),
      hasVehicleName: lockedMain.includes(vehicleName),
      hasDraftValue: lockedMain.includes('55555'),
      body: lockedMain.slice(0, 500),
    };
    await shot(page, 'strict-g03-lock-1280');
    await unlockIfNeeded(page);
    await openWagon(page);
    report.rows.desktopUnlockAfterLock = {
      formOpen: await page.locator('#garage-reading-value').count(),
      bodyHasDraft: (await page.locator('main.garage').innerText()).includes('55555'),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      url: page.url(),
      title: await page.title(),
    };
    await shot(page, 'strict-g03-unlock-after-lock-1280');
    await context.close();
  }

  // Desktop dark
  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'dark');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').focus();
    report.rows.desktopDark = await chromeState(page);
    report.rows.desktopDarkTargets = await targets(page);
    await shot(page, 'strict-g03-dark-1280');
    await page.locator('#garage-reading-value').fill('1');
    await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.getByText('lower than').waitFor({ timeout: 10000 });
    report.rows.desktopDarkDecrease = await chromeState(page);
    await shot(page, 'strict-g03-dark-decrease-1280');
    await context.close();
  }

  // Phone 390 light
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'light');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    const phoneTitle = await page.title();
    report.rows.phoneOpen = {
      url: page.url(),
      title: phoneTitle,
      leaked: ['Synthetic wagon', 'wagon', 'VIN', 'plate'].filter((n) => `${page.url()} ${phoneTitle}`.toLowerCase().includes(n.toLowerCase())),
    };
    report.rows.phoneIdle = await chromeState(page);
    report.rows.phoneVehicleTargets = await targets(page);
    await shot(page, 'strict-g03-vehicle-390');

    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(400);
    report.rows.phoneFocus = await chromeState(page);
    report.rows.phoneFocusTargets = await targets(page);
    await shot(page, 'strict-g03-focus-390');

    await page.locator('#garage-reading-date').focus();
    const tabs = [];
    for (let i = 0; i < 10; i += 1) {
      tabs.push(await page.evaluate(() => ({
        id: document.activeElement?.id || '',
        tag: document.activeElement?.tagName || '',
        text: (document.activeElement?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        dock: document.querySelector('.phone-dock')?.getAttribute('aria-label') || null,
      })));
      await page.keyboard.press('Tab');
    }
    report.rows.phoneTab = tabs;
    await page.locator('#garage-reading-value').fill('99999');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.rows.phoneEscape = {
      formStillOpen: await page.locator('#garage-reading-value').count(),
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
    };

    await page.locator('#garage-reading-value').fill('1');
    const usedDock = await page.locator('.phone-dock.is-editing .phone-dock__commit').count();
    if (usedDock) await page.locator('.phone-dock.is-editing .phone-dock__commit').click();
    else await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(600);
    report.rows.phoneDecrease = await chromeState(page);
    report.rows.phoneDecreaseUsedDock = usedDock;
    report.rows.phoneDecreaseTargets = await targets(page);
    await shot(page, 'strict-g03-decrease-390');

    if (await page.locator('.phone-dock.is-editing').count()) {
      await page.locator('.phone-dock.is-editing button').first().click();
    } else {
      await page.locator('form.garage-form--reading [data-edit-cancel]').click();
    }
    await page.waitForTimeout(400);
    report.rows.phoneCancel = {
      formOpen: await page.locator('#garage-reading-value').count(),
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
      dockButtons: await page.locator('.phone-dock a, .phone-dock button').allTextContents(),
    };
    await shot(page, 'strict-g03-after-cancel-390');

    const lastText = await page.locator('.garage-odometer__last').innerText();
    const lastNumber = Number(String(lastText).replace(/[^\d.]/g, ''));
    const nextValue = String(Math.floor(lastNumber) + 3);
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(300);
    report.rows.phoneFocusBeforeSave = await chromeState(page);
    await page.locator('#garage-reading-value').fill(nextValue);
    await page.locator('#garage-reading-value').press('Enter');
    await page.waitForTimeout(1500);
    report.rows.phoneEnterSave = {
      formOpen: await page.locator('#garage-reading-value').count(),
      last: await page.locator('.garage-odometer__last').innerText().catch(() => null),
      nextValue,
      lastBefore: lastText,
      dockLabel: await page.locator('.phone-dock').getAttribute('aria-label'),
    };
    await shot(page, 'strict-g03-enter-save-390');

    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(300);
    const phoneZoom = await chromeState(page);
    await shot(page, 'strict-g03-zoom-390');
    await page.locator('#garage-reading-value').scrollIntoViewIfNeeded();
    const phoneZoomField = await chromeState(page);
    report.rows.phoneZoom = { phoneZoom, phoneZoomField };
    await page.evaluate(() => { document.documentElement.style.zoom = ''; });
    if (await page.locator('.phone-dock.is-editing').count()) {
      await page.locator('.phone-dock.is-editing button').first().click().catch(() => {});
    } else if (await page.locator('form.garage-form--reading [data-edit-cancel]').count()) {
      await page.locator('form.garage-form--reading [data-edit-cancel]').click().catch(() => {});
    }

    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').fill('44444');
    await page.goto(base + '/settings/finance', { waitUntil: 'networkidle' });
    const lockBtn = page.getByRole('button', { name: /Lock Finance/ }).first();
    await lockBtn.waitFor({ timeout: 15000 });
    await lockBtn.click();
    await page.waitForTimeout(800);
    await page.goto(base + '/garage', { waitUntil: 'networkidle' });
    const phoneLocked = await waitSettled(page);
    const phoneLockedBody = await page.locator('main.garage').innerText();
    report.rows.phoneLock = {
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

  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'dark');
    await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
    await openWagon(page);
    await page.getByRole('button', { name: /Update reading|Add reading/ }).click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(300);
    report.rows.phoneDark = await chromeState(page);
    report.rows.phoneDarkTargets = await targets(page);
    await shot(page, 'strict-g03-dark-390');
    await context.close();
  }

  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.crash = String(error && error.stack ? error.stack : error);
  note('crash', { error: report.crash });
} finally {
  await writeFile(`${out}/strict-g03-phone.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
console.log('WROTE phone', report.crash || 'ok');
if (report.crash) process.exit(1);
