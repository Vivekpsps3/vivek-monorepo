import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString(), errors: [] };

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
  if (opts.theme) await ctx.addInitScript((theme) => { try { localStorage.setItem('suite-theme', theme); } catch {} }, opts.theme);
  return ctx;
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
}

async function unlock(page) {
  await page.goto(base + '/hub/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function go(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
}

try {
  const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  await unlock(page);

  report.hubPins = await (async () => {
    await go(page, '/hub/');
    return page.evaluate(() => [...document.querySelectorAll('a')].filter((a) => /Holdings|Trips|Library/.test(a.textContent || '')).map((a) => {
      const r = a.getBoundingClientRect();
      return { name: a.textContent.trim(), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    }));
  })();

  await go(page, '/town/clinic');
  const addWeight = page.getByRole('button', { name: 'Add weight' });
  report.clinicHasAdd = await addWeight.count();
  if (report.clinicHasAdd) {
    await addWeight.click();
    await page.waitForTimeout(800);
    report.clinic = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"], dialog[open]');
      const root = dialog || document;
      const fields = [...root.querySelectorAll('input, select, textarea')].map((el) => ({
        id: el.id,
        type: el.getAttribute('type'),
        labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('ui-field') || el.closest('label')),
      }));
      return {
        dialog: !!dialog,
        title: dialog?.querySelector('h1, h2')?.textContent?.trim() || null,
        fields,
        dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim() || null,
        dockLabel: document.querySelector('.phone-dock')?.getAttribute('aria-label') || null,
        dockRect: (() => { const d = document.querySelector('.phone-dock'); if (!d) return null; const r = d.getBoundingClientRect(); const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { top: r.top, h: r.height, coveredBy: topEl ? (topEl.closest('[role="dialog"], dialog') ? 'dialog' : topEl.tagName + '.' + topEl.className) : null }; })(),
        dialogActions: [...(dialog || document).querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent.trim(), w: r.width, h: r.height, top: r.top }; }),
        body: document.body.innerText.slice(0, 400),
      };
    });
    await shot(page, 'clinic-form-390');
    const dialogSave = page.locator('[role="dialog"], dialog[open]').getByRole('button', { name: 'Save' }).first();
    if (await dialogSave.count()) await dialogSave.click();
    else await page.locator('.phone-dock__commit').click({ force: true });
    await page.waitForTimeout(400);
    report.clinicErrors = await page.evaluate(() => ({
      invalid: [...document.querySelectorAll('[aria-invalid="true"]')].map((el) => ({ id: el.id, describedBy: el.getAttribute('aria-describedby') })),
      alerts: [...document.querySelectorAll('[role="alert"], .ui-field__error')].map((e) => ({ id: e.id, text: e.textContent.trim() })),
    }));
    await shot(page, 'clinic-form-390-errors');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/pixels');
  await page.locator('select[aria-label="Month view"]').selectOption({ label: 'December' });
  await page.waitForTimeout(400);
  await page.locator('.month-days').scrollIntoViewIfNeeded().catch(() => {});
  report.pixelsMonthVisible = await page.evaluate(() => {
    const days = [...document.querySelectorAll('.month-days button')];
    const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
    return {
      count: days.length,
      first: days[0] ? days[0].getBoundingClientRect() : null,
      last: days.at(-1) ? ((r) => ({ top: r.top, bottom: r.bottom, w: r.width, h: r.height }))(days.at(-1).getBoundingClientRect()) : null,
      dockTop: dock?.top,
    };
  });
  await shot(page, 'pixels-month-390-scrolled');

  report.lastRows = {};
  for (const [name, path] of [['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings']]) {
    await go(page, path);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    report.lastRows[name] = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
      const nodes = [...document.querySelectorAll('#workspace-content a, #workspace-content button, #workspace-content p, #workspace-content li')];
      const visible = nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 55), top: Math.round(r.top), bottom: Math.round(r.bottom) };
      }).filter((x) => x.bottom > 40 && x.top < innerHeight);
      const last = visible.sort((a, b) => b.bottom - a.bottom)[0] || null;
      return { dockTop: dock ? Math.round(dock.top) : null, last, reachable: last && dock ? last.bottom <= dock.top + 2 : null };
    });
    await shot(page, `${name}-390-bottom`);
  }

  const loginCtx = await context({ cookies: false, viewport: { width: 390, height: 844 } });
  const login = await loginCtx.newPage();
  await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await login.waitForTimeout(500);
  report.showPassword = await login.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /show/i.test(b.getAttribute('aria-label') || b.textContent || ''));
    const r = btn?.getBoundingClientRect();
    return r ? { w: r.width, h: r.height, label: btn.getAttribute('aria-label') || btn.textContent.trim() } : null;
  });
  await login.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await login.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  report.loginZoom = await login.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /sign in/i.test(b.textContent || ''));
    const r = btn?.getBoundingClientRect();
    return { overflowX: document.documentElement.scrollWidth > 391, inView: r ? r.bottom <= innerHeight && r.top >= 0 : false, bottom: r?.bottom };
  });
  await shot(login, 'login-390-zoom200-bottom');
  await loginCtx.close();

  report.zoom200 = {};
  for (const [name, path] of [['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings']]) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await go(page, path);
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await page.waitForTimeout(300);
      const info = await page.evaluate(() => ({
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      await shot(page, `${name}-${key}-zoom200`);
      if (w === 390) {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        info.last = await page.evaluate(() => {
          const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
          const last = [...document.querySelectorAll('#workspace-content a, #workspace-content button, #workspace-content p')].map((el) => {
            const r = el.getBoundingClientRect();
            return { name: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), bottom: Math.round(r.bottom), top: Math.round(r.top) };
          }).filter((x) => x.bottom > 0 && x.top < innerHeight).sort((a, b) => b.bottom - a.bottom)[0];
          return { dockTop: dock ? Math.round(dock.top) : null, last, reachable: last && dock ? last.bottom <= dock.top + 2 : null };
        });
      }
      report.zoom200[name][key] = info;
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await go(page, '/town/clinic');
  if (await page.getByRole('button', { name: 'Add weight' }).count()) {
    await page.getByRole('button', { name: 'Add weight' }).click();
    await page.waitForTimeout(400);
  }
  const open = await page.locator('[role="dialog"], dialog[open]').count();
  const lockBtn = page.getByRole('button', { name: 'Lock' });
  report.lockPresent = await lockBtn.count();
  if (report.lockPresent) {
    await lockBtn.click();
    report.lockDialog = await page.evaluate(async (wasOpen) => {
      const samples = [];
      const start = performance.now();
      for (let i = 0; i < 8; i += 1) {
        samples.push({
          t: Math.round(performance.now() - start),
          dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
          exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit, .ui-overlay-motion.ui-overlay-exit').length,
          locked: /locked|Unlock/i.test(document.body.innerText),
          clinicOpen: /Add weight|No weight yet/.test(document.body.innerText),
        });
        await new Promise((r) => requestAnimationFrame(r));
      }
      return { wasOpen, samples };
    }, open);
    await shot(page, 'lock-dialog-1280');
  }
  await ctx.close();

  const darkCtx = await context({ viewport: { width: 390, height: 844 }, theme: 'dark', colorScheme: 'dark', hasTouch: true });
  const dark = await darkCtx.newPage();
  await unlock(dark);
  report.dark = {};
  for (const [name, path] of [['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings']]) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await dark.setViewportSize({ width: w, height: h });
      await go(dark, path);
      await dark.keyboard.press('Tab');
      report.dark[name][key] = await dark.evaluate(() => {
        const el = document.activeElement;
        const s = el ? getComputedStyle(el) : null;
        return {
          theme: document.documentElement.getAttribute('data-theme'),
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          first: (el?.textContent || '').trim().slice(0, 40),
          outline: s ? `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}` : null,
        };
      });
      await shot(dark, `${name}-${key}-dark`);
    }
  }
  const loginDark = await context({ cookies: false, theme: 'dark', colorScheme: 'dark', viewport: { width: 390, height: 844 } });
  const ld = await loginDark.newPage();
  await ld.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await ld.waitForTimeout(500);
  await ld.keyboard.press('Tab');
  report.dark.login = await ld.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    first: (document.activeElement?.textContent || '').trim(),
    outline: getComputedStyle(document.activeElement).outline,
  }));
  await shot(ld, 'login-390-dark');
  await ld.setViewportSize({ width: 1280, height: 800 });
  await shot(ld, 'login-1280-dark');
  await loginDark.close();

  await dark.setViewportSize({ width: 390, height: 844 });
  await go(dark, '/garage');
  const reading = dark.getByRole('button', { name: /Add reading|Update reading/ }).first();
  if (await reading.count()) {
    await reading.click();
    await dark.locator('#garage-reading-value').click();
    report.dark.garageForm = await dark.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
    }));
    await shot(dark, 'garage-form-390-dark');
  }
  await darkCtx.close();

  const motionCtx = await context({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true });
  const motion = await motionCtx.newPage();
  await unlock(motion);
  await go(motion, '/hub/');
  await motion.getByRole('button', { name: 'Apps' }).click();
  await motion.waitForTimeout(30);
  report.reducedMotion = {};
  report.reducedMotion.apps = await motion.evaluate(() => {
    const sheet = document.querySelector('.app-switcher__menu');
    const s = sheet ? getComputedStyle(sheet) : null;
    return { prefers: matchMedia('(prefers-reduced-motion: reduce)').matches, open: !!sheet, animationName: s?.animationName, animationDuration: s?.animationDuration, transform: s?.transform };
  });
  await shot(motion, 'hub-390-reduced-apps');
  await motion.setViewportSize({ width: 1280, height: 800 });
  await go(motion, '/hub/');
  await motion.getByRole('button', { name: 'Search' }).click();
  await motion.waitForTimeout(30);
  report.reducedMotion.search = await motion.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"], dialog[open]');
    const surface = dialog?.querySelector('.ui-overlay-motion') || dialog;
    const s = surface ? getComputedStyle(surface) : null;
    return { open: !!dialog, animationName: s?.animationName, animationDuration: s?.animationDuration, transform: s?.transform, transitionDuration: s?.transitionDuration };
  });
  await shot(motion, 'search-1280-reduced');
  await motion.keyboard.press('Escape');
  await go(motion, '/town');
  report.reducedMotion.town = await motion.evaluate(() => {
    const idle = document.querySelector('.idle-mark');
    const s = idle ? getComputedStyle(idle) : null;
    return { idleAnim: s?.animationName || null, idleDur: s?.animationDuration || null };
  });
  await shot(motion, 'town-1280-reduced');

  // Compare travel with motion allowed
  await motionCtx.close();
  const motionOn = await context({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference', hasTouch: true });
  const on = await motionOn.newPage();
  await unlock(on);
  await go(on, '/hub/');
  await on.getByRole('button', { name: 'Apps' }).click();
  await on.waitForTimeout(30);
  report.motionOn = await on.evaluate(() => {
    const sheet = document.querySelector('.app-switcher__menu');
    const s = sheet ? getComputedStyle(sheet) : null;
    return { animationName: s?.animationName, animationDuration: s?.animationDuration, transform: s?.transform };
  });
  await motionOn.close();
} catch (error) {
  report.errors.push(String(error?.stack || error));
  console.error(error);
}

report.finishedAt = new Date().toISOString();
await writeFile(`${out}/strict-a11y-final.json`, JSON.stringify(report, null, 2));
console.log('WROTE final', JSON.stringify({ errors: report.errors, keys: Object.keys(report) }));
await browser.close();
