import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
await mkdir(out, { recursive: true });

const report = { startedAt: new Date().toISOString(), errors: [] };
const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function context(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: !!opts.hasTouch,
  });
  if (opts.cookies !== false) {
    await ctx.addCookies([
      { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
      { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
    ]);
  }
  if (opts.theme) {
    await ctx.addInitScript((theme) => { try { localStorage.setItem('suite-theme', theme); } catch {} }, opts.theme);
  }
  return ctx;
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/setup')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByLabel('Confirm passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  } else if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function ensureGarageVehicle(page) {
  await go(page, '/garage');
  const state = await page.locator('[data-garage-state]').getAttribute('data-garage-state').catch(() => null);
  if (state === 'empty' || !(await page.getByText('Synthetic wagon').count())) {
    const add = page.getByRole('button', { name: 'Add vehicle' }).first();
    if (await add.count()) {
      await add.click();
      await page.getByLabel('Vehicle name').fill('Synthetic wagon');
      const miles = page.getByLabel(/Distance|Unit|Miles/i).first();
      await page.locator('#workspace-content').getByRole('button', { name: 'Save vehicle' }).click();
      await page.waitForTimeout(1500);
    }
  }
}

async function go(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  if (path.startsWith('/hub')) await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
  if (path.startsWith('/finance')) await page.getByText(/Net worth|Unlock/i).first().waitFor({ timeout: 20000 }).catch(() => {});
  if (path.startsWith('/garage')) await page.locator('[data-garage-state], h1').first().waitFor({ timeout: 20000 }).catch(() => {});
  if (path.startsWith('/town/clinic')) await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
  if (path === '/town') await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
  if (path.startsWith('/pixels')) await page.locator('.year-grid, h1').first().waitFor({ timeout: 20000 }).catch(() => {});
  if (path.startsWith('/settings')) await page.locator('h1').first().waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 0));
}

function overflowEval() {
  return {
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    theme: document.documentElement.getAttribute('data-theme'),
    motion: document.documentElement.getAttribute('data-motion'),
  };
}

try {
  const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  await unlock(page);
  await ensureGarageVehicle(page);

  // First viewports
  report.first = {};
  for (const [name, path] of [
    ['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'],
    ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings'],
  ]) {
    report.first[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await go(page, path);
      const info = await page.evaluate(() => {
        const dock = document.querySelector('.phone-dock');
        const dockTop = dock && getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect().top : innerHeight;
        const clipped = [...document.querySelectorAll('a, button, input, select, h1, h2, p, li')].filter((el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          if (s.display === 'none' || r.height < 2) return false;
          return r.top < dockTop && r.bottom > dockTop + 1 && r.top < innerHeight;
        }).slice(0, 8).map((el) => ({
          name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          top: Math.round(el.getBoundingClientRect().top),
          bottom: Math.round(el.getBoundingClientRect().bottom),
        }));
        return {
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          dockTop: Math.round(dockTop),
          clippedByDock: clipped,
          h1: document.querySelector('h1')?.textContent?.trim() || null,
        };
      });
      report.first[name][key] = info;
      await shot(page, `${name}-${key}-top`);
      log('first', { name, key, clipped: info.clippedByDock.length, overflow: info.overflowX });
    }
  }

  // Garage reading form
  report.garageForm = {};
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await go(page, '/garage');
    const vehicle = page.getByText('Synthetic wagon').first();
    if (await vehicle.count()) await vehicle.click();
    await page.waitForTimeout(600);
    const update = page.getByRole('button', { name: /Update reading|Add reading/ }).first();
    await update.waitFor({ timeout: 15000 });
    await update.click();
    await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
    await page.locator('#garage-reading-value').click();
    await page.waitForTimeout(400);
    report.garageForm[key] = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock');
      const field = document.querySelector('#garage-reading-value');
      const date = document.querySelector('#garage-reading-date');
      const cancel = document.querySelector('[data-edit-cancel], .phone-dock button');
      const save = document.querySelector('[data-edit-commit], .phone-dock__commit');
      const box = (el) => el ? (({ x, y, width, height, top, bottom }) => ({ x, y, w: width, h: height, top, bottom }))(el.getBoundingClientRect()) : null;
      const overlap = (a, b) => a && b && !(a.bottom <= b.top || a.top >= b.bottom || a.x + a.w <= b.x || a.x >= b.x + b.w);
      const fr = field?.getBoundingClientRect();
      const dr = dock?.getBoundingClientRect();
      return {
        url: location.href,
        dockLabel: dock?.getAttribute('aria-label') || null,
        dockText: dock?.innerText.replace(/\s+/g, ' ').trim() || null,
        editingClass: document.querySelector('app-private-layout')?.classList.contains('is-editing') || !!document.querySelector('.phone-dock.is-editing'),
        field: box(field),
        date: box(date),
        cancel: box(document.querySelector('.phone-dock.is-editing button, [data-edit-cancel]')),
        save: box(document.querySelector('.phone-dock__commit, [data-edit-commit]')),
        dock: box(dock),
        fieldCoveredByDock: !!(fr && dr && getComputedStyle(dock).display !== 'none' && !(fr.bottom <= dr.top || fr.top >= dr.bottom)),
        labels: [...document.querySelectorAll('.ui-field__label, label')].map((l) => l.textContent.trim()).filter(Boolean).slice(0, 8),
        dateLabelled: !!(date && (date.labels?.length || document.querySelector('label[for="garage-reading-date"]') || date.getAttribute('aria-labelledby'))),
        valueLabelled: !!(field && (field.labels?.length || document.querySelector('label[for="garage-reading-value"]') || field.closest('ui-field'))),
      };
    });
    await shot(page, `garage-form-${key}`);
    log('garage-form', report.garageForm[key]);

    if (key === '390') {
      await page.setViewportSize({ width: 390, height: 420 });
      await page.locator('#garage-reading-value').focus();
      await page.waitForTimeout(350);
      report.garageForm.keyboard = await page.evaluate(() => {
        const field = document.querySelector('#garage-reading-value')?.getBoundingClientRect();
        const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
        const commit = document.querySelector('.phone-dock__commit, [data-edit-commit]')?.getBoundingClientRect();
        const cancel = [...document.querySelectorAll('button')].find((b) => /^cancel$/i.test((b.textContent || '').trim()))?.getBoundingClientRect();
        return {
          innerHeight,
          field: field ? { top: field.top, bottom: field.bottom, inView: field.top >= 0 && field.bottom <= innerHeight } : null,
          dock: dock ? { top: dock.top, text: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim() } : null,
          fieldAboveDock: field && dock ? field.bottom <= dock.top + 1 : null,
          cancelVisible: cancel ? cancel.bottom <= innerHeight + 1 && cancel.top >= 0 : false,
          saveVisible: commit ? commit.bottom <= innerHeight + 1 && commit.top >= 0 : false,
        };
      });
      await shot(page, 'garage-form-390-keyboard');
      await page.setViewportSize({ width: 390, height: 844 });
    }

    await page.locator('#garage-reading-value').fill('');
    const saveBtn = page.locator('[data-edit-commit], .phone-dock__commit').first();
    if (await saveBtn.count()) await saveBtn.click();
    else await page.getByRole('button', { name: /Save reading/ }).click();
    await page.waitForTimeout(400);
    report.garageForm[`${key}-errors`] = await page.evaluate(() => {
      const value = document.querySelector('#garage-reading-value');
      const date = document.querySelector('#garage-reading-date');
      return {
        valueInvalid: value?.getAttribute('aria-invalid'),
        valueDescribedBy: value?.getAttribute('aria-describedby'),
        dateInvalid: date?.getAttribute('aria-invalid'),
        dateDescribedBy: date?.getAttribute('aria-describedby'),
        errors: [...document.querySelectorAll('.ui-field__error, [role="alert"]')].map((e) => ({ id: e.id, text: e.textContent.trim() })),
      };
    });
    await shot(page, `garage-form-${key}-errors`);
    await page.keyboard.press('Escape');
    const cancel = page.getByRole('button', { name: 'Cancel' }).first();
    if (await cancel.count()) await cancel.click().catch(() => {});
  }

  // Keyboard-only garage at 1280
  await page.setViewportSize({ width: 1280, height: 800 });
  await go(page, '/garage');
  await page.getByRole('button', { name: /Update reading|Add reading/ }).first().focus();
  await page.keyboard.press('Enter');
  await page.locator('#garage-reading-date').waitFor({ timeout: 8000 });
  const order = [];
  for (let i = 0; i < 8; i += 1) {
    order.push(await page.evaluate(() => {
      const el = document.activeElement;
      const s = el ? getComputedStyle(el) : null;
      return el ? {
        id: el.id, tag: el.tagName, text: (el.textContent || '').trim().slice(0, 40),
        outline: s ? `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}` : null,
      } : null;
    }));
    await page.keyboard.press('Tab');
  }
  report.keyboardGarage = order;
  await shot(page, 'garage-keyboard-1280');

  // Clinic form
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/town/clinic');
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(700);
  report.clinicForm = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"], dialog[open]');
    const fields = [...(dialog || document).querySelectorAll('input, select, textarea')].map((el) => ({
      id: el.id,
      type: el.getAttribute('type'),
      labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label') || el.closest('ui-field')),
    }));
    const dock = document.querySelector('.phone-dock');
    return {
      dialog: !!dialog,
      title: dialog?.querySelector('h1,h2')?.textContent?.trim() || null,
      fields,
      unlabeled: fields.filter((f) => !f.labelled),
      dockLabel: dock?.getAttribute('aria-label') || null,
      dockText: dock?.innerText.replace(/\s+/g, ' ').trim() || null,
      editing: !!document.querySelector('.phone-dock.is-editing'),
    };
  });
  await shot(page, 'clinic-form-390');
  const saveWeight = page.getByRole('button', { name: /Save|Add weight|Record/i }).last();
  if (await saveWeight.count()) await saveWeight.click().catch(() => {});
  await page.waitForTimeout(400);
  report.clinicFormErrors = await page.evaluate(() => ({
    invalid: [...document.querySelectorAll('[aria-invalid="true"]')].map((el) => ({ id: el.id, describedBy: el.getAttribute('aria-describedby') })),
    alerts: [...document.querySelectorAll('[role="alert"], .ui-field__error')].map((e) => ({ id: e.id, text: e.textContent.trim() })),
  }));
  await shot(page, 'clinic-form-390-errors');
  await page.keyboard.press('Escape');

  // Pixels month view targets
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/pixels');
  await page.getByLabel('Month view').selectOption({ label: 'December' }).catch(async () => {
    await page.getByLabel('Month view').selectOption('12');
  });
  await page.waitForTimeout(500);
  report.pixelsMonth = await page.evaluate(() => {
    const days = [...document.querySelectorAll('.month-days button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label'), w: r.width, h: r.height };
    });
    return {
      count: days.length,
      undersized: days.filter((d) => d.w < 44 || d.h < 44).slice(0, 8),
      undersizedCount: days.filter((d) => d.w < 44 || d.h < 44).length,
      sample: days[0] || null,
    };
  });
  await shot(page, 'pixels-month-390');

  // Town overlaps at rest
  await go(page, '/town');
  report.townRest = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
    const controls = [...document.querySelectorAll('button, a, summary')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50), r, display: getComputedStyle(el).display };
    }).filter((x) => x.r.width > 1 && x.r.height > 1 && x.r.bottom > 0 && x.r.top < innerHeight);
    const overlaps = [];
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i].r; const b = controls[j].r;
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) overlaps.push({ a: controls[i].name, b: controls[j].name, ox: Math.round(ox), oy: Math.round(oy) });
      }
    }
    const covered = dock ? controls.filter((c) => c.r.bottom > dock.top + 1 && c.r.top < dock.bottom).map((c) => c.name) : [];
    return { overlaps: overlaps.slice(0, 20), coveredByDock: covered };
  });
  await shot(page, 'town-390-rest');

  // Finance last content vs dock
  await go(page, '/finance');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  report.financeLast = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
    const last = [...document.querySelectorAll('#workspace-content a, #workspace-content button, #workspace-content p')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), top: r.top, bottom: r.bottom };
    }).filter((x) => x.bottom > 0).sort((a, b) => b.bottom - a.bottom)[0];
    return { dockTop: dock?.top, last, reachable: last && dock ? last.bottom <= dock.top + 1 : null };
  });
  await shot(page, 'finance-390-bottom');

  // Show password size
  await page.setViewportSize({ width: 390, height: 844 });
  const loginCtx = await context({ cookies: false, viewport: { width: 390, height: 844 } });
  const loginPage = await loginCtx.newPage();
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(600);
  report.showPassword = await loginPage.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /show/i.test(b.textContent || '') || /show password/i.test(b.getAttribute('aria-label') || ''));
    const r = btn?.getBoundingClientRect();
    return r ? { w: r.width, h: r.height, name: btn.getAttribute('aria-label') || btn.textContent.trim() } : null;
  });
  await loginPage.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await loginPage.waitForTimeout(200);
  report.loginZoomSignIn = await loginPage.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /sign in/i.test(b.textContent || ''));
    const r = btn?.getBoundingClientRect();
    return { overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, signIn: r ? { top: r.top, bottom: r.bottom, inView: r.bottom <= innerHeight && r.top >= 0 } : null };
  });
  await loginCtx.close();

  // 200% text zoom
  report.zoom200 = {};
  for (const [name, path] of [
    ['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'],
    ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings'],
  ]) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await go(page, path);
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await page.waitForTimeout(350);
      const info = await page.evaluate(() => ({
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      if (w === 390) {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(200);
        info.last = await page.evaluate(() => {
          const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
          const nodes = [...document.querySelectorAll('#workspace-content a, #workspace-content button, #workspace-content p, main a, main button')];
          const last = nodes.map((el) => {
            const r = el.getBoundingClientRect();
            return { name: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50), bottom: r.bottom, top: r.top };
          }).filter((x) => x.bottom > 0 && x.top < innerHeight + 200).sort((a, b) => b.bottom - a.bottom)[0];
          return { dockTop: dock?.top, last, reachable: last && dock ? last.bottom <= dock.top + 2 : null };
        });
        await shot(page, `${name}-390-zoom200-bottom`);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      report.zoom200[name][key] = info;
      await shot(page, `${name}-${key}-zoom200`);
      log('zoom', { name, key, overflow: info.overflowX });
    }
  }

  // Lock cut
  await page.setViewportSize({ width: 1280, height: 800 });
  await go(page, '/finance');
  await page.getByRole('button', { name: 'Add weight' }).count(); // noop
  // open search then lock? better: open finance dialog if any. Use Hub lock with vault figures.
  const before = await page.locator('body').innerText();
  await page.getByRole('button', { name: 'Lock' }).click();
  report.lock = await page.evaluate(async () => {
    const samples = [];
    const start = performance.now();
    for (let i = 0; i < 10; i += 1) {
      samples.push({
        t: Math.round(performance.now() - start),
        exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit, .ui-overlay-motion.ui-overlay-exit').length,
        dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
        privateFigures: /\$8,400|Net worth/.test(document.body.innerText),
        locked: /locked|Unlock/i.test(document.body.innerText),
      });
      await new Promise((r) => requestAnimationFrame(r));
    }
    return samples;
  });
  report.lockBeforeHasPrivate = /\$8,400|Net worth/.test(before);
  await shot(page, 'lock-cut-1280');

  // lock during dialog: unlock, open clinic add weight, lock
  await unlock(page);
  await go(page, '/town/clinic');
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(400);
  const dialogOpen = await page.locator('[role="dialog"], dialog[open]').count();
  await page.getByRole('button', { name: 'Lock' }).click();
  report.lockDialog = await page.evaluate(async (wasOpen) => {
    await new Promise((r) => requestAnimationFrame(r));
    return {
      wasOpen,
      dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
      exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit').length,
      weightText: /168\.4|162\.4|Add weight/.test(document.body.innerText),
      locked: /locked|Unlock/i.test(document.body.innerText),
    };
  }, dialogOpen);
  await shot(page, 'lock-dialog-1280');
  await ctx.close();

  // Dark theme
  const darkCtx = await context({ viewport: { width: 390, height: 844 }, theme: 'dark', colorScheme: 'dark', hasTouch: true });
  const dark = await darkCtx.newPage();
  await unlock(dark);
  report.dark = {};
  for (const [name, path] of [
    ['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'],
    ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings'],
  ]) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await dark.setViewportSize({ width: w, height: h });
      await go(dark, path);
      await dark.keyboard.press('Tab');
      const info = await dark.evaluate(() => {
        const el = document.activeElement;
        const s = el ? getComputedStyle(el) : null;
        return {
          theme: document.documentElement.getAttribute('data-theme'),
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          skip: (el?.textContent || '').trim(),
          outline: s ? `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}` : null,
          outlineOffset: s?.outlineOffset || null,
        };
      });
      report.dark[name][key] = info;
      await shot(dark, `${name}-${key}-dark`);
    }
  }
  // dark garage form
  await dark.setViewportSize({ width: 390, height: 844 });
  await go(dark, '/garage');
  await dark.getByRole('button', { name: /Update reading|Add reading/ }).first().click();
  await dark.locator('#garage-reading-value').click();
  await dark.waitForTimeout(300);
  report.dark.garageForm = await dark.evaluate(() => ({
    dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
    editing: !!document.querySelector('.phone-dock.is-editing'),
    theme: document.documentElement.getAttribute('data-theme'),
  }));
  await shot(dark, 'garage-form-390-dark');
  await darkCtx.close();

  // Reduced motion
  const motionCtx = await context({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true });
  const motion = await motionCtx.newPage();
  await unlock(motion);
  await go(motion, '/hub/');
  await motion.getByRole('button', { name: 'Apps' }).click();
  await motion.waitForTimeout(40);
  report.reducedMotion = {};
  report.reducedMotion.apps = await motion.evaluate(() => {
    const sheet = document.querySelector('.app-switcher__menu');
    if (!sheet) return { open: false, prefers: matchMedia('(prefers-reduced-motion: reduce)').matches };
    const s = getComputedStyle(sheet);
    return {
      open: true,
      prefers: matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationName: s.animationName,
      animationDuration: s.animationDuration,
      transform: s.transform,
      transitionDuration: s.transitionDuration,
    };
  });
  await shot(motion, 'hub-390-reduced-apps');
  await motion.keyboard.press('Escape');

  await motion.setViewportSize({ width: 1280, height: 800 });
  await go(motion, '/hub/');
  await motion.getByRole('button', { name: 'Search' }).click();
  await motion.waitForTimeout(40);
  report.reducedMotion.search = await motion.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"], dialog[open], .suite-search');
    if (!dialog) return { open: false };
    const surface = dialog.querySelector('.ui-overlay-motion') || dialog;
    const s = getComputedStyle(surface);
    return { open: true, animationName: s.animationName, animationDuration: s.animationDuration, transform: s.transform, transitionDuration: s.transitionDuration };
  });
  await shot(motion, 'search-1280-reduced');
  await motion.keyboard.press('Escape');

  // Settings reduce motion preference
  await go(motion, '/settings');
  const game = motion.getByRole('link', { name: /Game/ }).first();
  if (await game.count()) await game.click();
  await motion.waitForTimeout(600);
  report.reducedMotion.settingsGame = await motion.evaluate(() => document.body.innerText.slice(0, 500));
  await shot(motion, 'settings-game-reduced');

  // Town ambient under reduced motion
  await go(motion, '/town');
  report.reducedMotion.town = await motion.evaluate(() => {
    const idle = document.querySelector('.idle-mark, .habit-mark');
    const s = idle ? getComputedStyle(idle) : null;
    return {
      prefers: matchMedia('(prefers-reduced-motion: reduce)').matches,
      dataMotion: document.documentElement.getAttribute('data-motion'),
      idleAnim: s?.animationName || null,
      idleDur: s?.animationDuration || null,
    };
  });
  await shot(motion, 'town-1280-reduced');

  await motionCtx.close();
} catch (error) {
  report.errors.push(String(error?.stack || error));
  console.error(error);
}

report.finishedAt = new Date().toISOString();
await writeFile(`${out}/strict-a11y-remainder.json`, JSON.stringify(report, null, 2));
console.log('WROTE remainder', report.errors);
await browser.close();
