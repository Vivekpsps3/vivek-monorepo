import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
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
  await page.waitForTimeout(700);
  if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  } else if (page.url().includes('/vault/setup')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByLabel('Confirm passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function go(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function openGarageForm(page) {
  await go(page, '/garage');
  const add = page.getByRole('button', { name: /Update reading|Add reading/ }).first();
  await add.waitFor({ timeout: 15000 });
  await add.click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
}

try {
  const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  await unlock(page);

  // Target measurements that screenshots suggested
  report.targets = {};
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/hub/');
  report.targets.hub390 = await page.evaluate(() => {
    const pick = (sel) => [...document.querySelectorAll(sel)].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    });
    const help = [...document.querySelectorAll('button')].filter((el) => /\?|help|shortcut/i.test((el.getAttribute('aria-label') || el.textContent || ''))).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    });
    return { week: pick('.week-day'), pixels: pick('.pixels-link'), help };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await go(page, '/finance');
  report.targets.finance1280tabs = await page.evaluate(() => [...document.querySelectorAll('a, button')].filter((el) => /^(Home|Accounts|Holdings|Activity|Calendar|Bills|Pay|Planning|Imports)$/.test((el.textContent || '').trim())).map((el) => {
    const r = el.getBoundingClientRect();
    return { name: el.textContent.trim(), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  }));
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/pixels');
  report.targets.pixelsYear390 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.year-grid button')];
    const sample = cells[0]?.getBoundingClientRect();
    return { count: cells.length, sample: sample ? { w: sample.width, h: sample.height } : null };
  });
  await page.getByLabel('Month view').selectOption({ index: 12 }).catch(async () => {
    await page.locator('select[aria-label="Month view"]').selectOption({ label: 'December' });
  });
  await page.waitForTimeout(400);
  report.targets.pixelsMonth390 = await page.evaluate(() => {
    const days = [...document.querySelectorAll('.month-days button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), name: el.getAttribute('aria-label') };
    });
    return { count: days.length, minW: Math.min(...days.map((d) => d.w)), minH: Math.min(...days.map((d) => d.h)), undersized: days.filter((d) => d.w < 44 || d.h < 44).length };
  });
  await shot(page, 'pixels-month-390');

  // Garage form remaining
  report.garage = {};
  await page.setViewportSize({ width: 390, height: 844 });
  await openGarageForm(page);
  await page.locator('#garage-reading-value').click();
  await page.waitForTimeout(300);
  report.garage.dock390 = await page.evaluate(() => ({
    dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
    label: document.querySelector('.phone-dock')?.getAttribute('aria-label'),
    inFormCancelVisible: (() => {
      const el = document.querySelector('[data-edit-cancel]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { w: r.width, h: r.height, top: r.top, display: s.display, visibility: s.visibility, opacity: s.opacity };
    })(),
  }));
  await page.setViewportSize({ width: 390, height: 420 });
  await page.locator('#garage-reading-value').focus();
  await page.waitForTimeout(300);
  report.garage.keyboard390 = await page.evaluate(() => {
    const field = document.querySelector('#garage-reading-value')?.getBoundingClientRect();
    const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
    const commit = document.querySelector('.phone-dock__commit')?.getBoundingClientRect();
    return {
      innerHeight,
      field: field ? { top: field.top, bottom: field.bottom, inView: field.bottom <= innerHeight && field.top >= 0 } : null,
      dockTop: dock?.top,
      fieldAboveDock: field && dock ? field.bottom <= dock.top + 1 : null,
      saveVisible: commit ? commit.top >= 0 && commit.bottom <= innerHeight + 1 : false,
      dockText: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
    };
  });
  await shot(page, 'garage-form-390-keyboard');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#garage-reading-value').fill('');
  await page.locator('.phone-dock__commit').click();
  await page.waitForTimeout(400);
  report.garage.errors390 = await page.evaluate(() => {
    const value = document.querySelector('#garage-reading-value');
    const date = document.querySelector('#garage-reading-date');
    return {
      valueInvalid: value?.getAttribute('aria-invalid'),
      valueDescribedBy: value?.getAttribute('aria-describedby'),
      dateInvalid: date?.getAttribute('aria-invalid'),
      dateDescribedBy: date?.getAttribute('aria-describedby'),
      errors: [...document.querySelectorAll('.ui-field__error, [role="alert"]')].map((e) => ({ id: e.id, text: e.textContent.trim() })),
      focused: document.activeElement?.id || document.activeElement?.tagName,
    };
  });
  await shot(page, 'garage-form-390-errors');

  await page.setViewportSize({ width: 1280, height: 800 });
  await openGarageForm(page);
  await page.locator('#garage-reading-date').focus();
  const order = [];
  for (let i = 0; i < 8; i += 1) {
    order.push(await page.evaluate(() => {
      const el = document.activeElement;
      const s = el ? getComputedStyle(el) : null;
      const r = el?.getBoundingClientRect();
      return { id: el?.id, tag: el?.tagName, text: (el?.textContent || '').trim().slice(0, 40), outline: s ? `${s.outlineWidth} ${s.outlineStyle}` : null, h: r?.height };
    }));
    await page.keyboard.press('Tab');
  }
  report.garage.keyboard1280 = order;
  await shot(page, 'garage-form-1280');
  await page.locator('#garage-reading-value').fill('');
  await page.locator('[data-edit-commit]').click();
  await page.waitForTimeout(400);
  report.garage.errors1280 = await page.evaluate(() => ({
    valueInvalid: document.querySelector('#garage-reading-value')?.getAttribute('aria-invalid'),
    valueDescribedBy: document.querySelector('#garage-reading-value')?.getAttribute('aria-describedby'),
    errors: [...document.querySelectorAll('.ui-field__error, [role="alert"]')].map((e) => e.textContent.trim()),
  }));
  await shot(page, 'garage-form-1280-errors');

  // Clinic form
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/town/clinic');
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(700);
  report.clinic = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"], dialog[open]');
    const fields = [...(dialog || document).querySelectorAll('input, select, textarea')].map((el) => ({
      id: el.id, labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('ui-field') || el.closest('label')),
    }));
    return {
      dialog: !!dialog,
      title: dialog?.querySelector('h1,h2')?.textContent?.trim() || null,
      fields,
      dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim() || null,
      dockLabel: document.querySelector('.phone-dock')?.getAttribute('aria-label') || null,
    };
  });
  await shot(page, 'clinic-form-390');
  const weight = page.locator('[role="dialog"] input, dialog input').first();
  if (await weight.count()) await weight.fill('');
  const save = page.locator('.phone-dock__commit, [role="dialog"] button[type="submit"]').last();
  if (await save.count()) await save.click().catch(() => {});
  await page.waitForTimeout(400);
  report.clinicErrors = await page.evaluate(() => ({
    invalid: [...document.querySelectorAll('[aria-invalid="true"]')].map((el) => ({ id: el.id, describedBy: el.getAttribute('aria-describedby') })),
    alerts: [...document.querySelectorAll('[role="alert"], .ui-field__error')].map((e) => ({ id: e.id, text: e.textContent.trim() })),
  }));
  await shot(page, 'clinic-form-390-errors');
  await page.keyboard.press('Escape');

  // Last rows after scroll
  report.lastRows = {};
  for (const [name, path] of [['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings']]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await go(page, path);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    report.lastRows[name] = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
      const nodes = [...document.querySelectorAll('#workspace-content a, #workspace-content button, #workspace-content p, #workspace-content li, #workspace-content h2, #workspace-content h3')];
      const visible = nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 55), top: r.top, bottom: r.bottom };
      }).filter((x) => x.bottom > 40 && x.top < innerHeight);
      const last = visible.sort((a, b) => b.bottom - a.bottom)[0] || null;
      return { dockTop: dock?.top, last, reachable: last && dock ? last.bottom <= dock.top + 2 : null, scrollHeight: document.documentElement.scrollHeight };
    });
    await shot(page, `${name}-390-bottom`);
  }

  // Login show + skip already known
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
    return { overflowX: document.documentElement.scrollWidth > 391, signInBottom: r?.bottom, inView: r ? r.bottom <= innerHeight && r.top >= 0 : false };
  });
  await shot(login, 'login-390-zoom200-bottom');
  await loginCtx.close();

  // 200% zoom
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
            return { name: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), bottom: r.bottom, top: r.top };
          }).filter((x) => x.bottom > 0 && x.top < innerHeight).sort((a, b) => b.bottom - a.bottom)[0];
          return { dockTop: dock?.top, last, reachable: last && dock ? last.bottom <= dock.top + 2 : null };
        });
        await shot(page, `${name}-390-zoom200-bottom`);
      }
      report.zoom200[name][key] = info;
      log('zoom', { name, key, overflow: info.overflowX });
    }
  }

  // Lock
  await page.setViewportSize({ width: 1280, height: 800 });
  await go(page, '/town/clinic');
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(400);
  const open = await page.locator('[role="dialog"], dialog[open]').count();
  await page.getByRole('button', { name: 'Lock' }).click();
  report.lockDialog = await page.evaluate(async (wasOpen) => {
    const samples = [];
    const start = performance.now();
    for (let i = 0; i < 8; i += 1) {
      samples.push({
        t: Math.round(performance.now() - start),
        dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
        exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit, .ui-overlay-motion.ui-overlay-exit').length,
        locked: /locked|Unlock/i.test(document.body.innerText),
        privateWeight: /No weight yet|Add weight|168/.test(document.body.innerText),
      });
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { wasOpen, samples };
  }, open);
  await shot(page, 'lock-dialog-1280');
  await ctx.close();

  // Dark
  const darkCtx = await context({ viewport: { width: 390, height: 844 }, theme: 'dark', colorScheme: 'dark', hasTouch: true });
  const dark = await darkCtx.newPage();
  await unlock(dark);
  report.dark = {};
  for (const [name, path] of [['hub', '/hub/'], ['finance', '/finance'], ['garage', '/garage'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['settings', '/settings'], ['login', '/auth/login']]) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await dark.setViewportSize({ width: w, height: h });
      if (name === 'login') {
        await dark.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
        await dark.waitForTimeout(500);
      } else {
        await go(dark, path);
      }
      await dark.evaluate(() => { document.body.focus(); });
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
  await dark.setViewportSize({ width: 390, height: 844 });
  await go(dark, '/garage');
  await dark.getByRole('button', { name: /Add reading|Update reading/ }).first().click();
  await dark.locator('#garage-reading-value').click();
  report.dark.garageForm = await dark.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
  }));
  await shot(dark, 'garage-form-390-dark');
  await darkCtx.close();

  // Reduced motion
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
    return { idleAnim: s?.animationName || null, idleDur: s?.animationDuration || null, dataMotion: document.documentElement.getAttribute('data-motion') };
  });
  await shot(motion, 'town-1280-reduced');
  await go(motion, '/settings');
  const game = motion.getByRole('link', { name: /^Game/ }).first();
  if (await game.count()) {
    await game.click();
    await motion.waitForTimeout(500);
    report.reducedMotion.gameText = (await motion.locator('main, #workspace-content').innerText()).slice(0, 400);
    await shot(motion, 'settings-game-1280');
  }
  await motionCtx.close();
} catch (error) {
  report.errors.push(String(error?.stack || error));
  console.error(error);
}

report.finishedAt = new Date().toISOString();
await writeFile(`${out}/strict-a11y-finish.json`, JSON.stringify(report, null, 2));
console.log('WROTE finish', report.errors);
await browser.close();
