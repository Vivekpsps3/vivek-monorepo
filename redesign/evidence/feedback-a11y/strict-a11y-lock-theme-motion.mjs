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
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: false });

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(900);
  if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}
async function go(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1400);
}

try {
  const ctx = await context({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  await unlock(page);

  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await go(page, '/hub/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(300);
  report.zoomDock = await page.evaluate(() => {
    const dock = [...document.querySelectorAll('.phone-dock a, .phone-dock button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent.trim(), x: r.x, w: r.width, h: r.height, right: r.right };
    });
    const overlaps = [];
    for (let i = 0; i < dock.length; i += 1) {
      for (let j = i + 1; j < dock.length; j += 1) {
        const a = dock[i]; const b = dock[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        if (ox > 1) overlaps.push({ a: a.name, b: b.name, ox });
      }
    }
    const pins = [...document.querySelectorAll('a')].filter((a) => /Holdings|Trips|Library|Quick add/.test(a.textContent || '')).slice(0, 6).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height, right: r.right };
    });
    return { dock, overlaps, pins };
  });
  await shot(page, 'hub-390-zoom200-remeasure');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await go(page, '/finance');
  await page.getByText('Net worth').first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(400);
  await shot(page, 'finance-390-zoom200-loaded');
  report.financeZoomLoaded = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > 391,
    text: document.body.innerText.slice(0, 250),
  }));

  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await go(page, '/finance');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  report.financePlotLast = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
    const days = [...document.querySelectorAll('button')].filter((b) => /Dec \d+, in/.test(b.getAttribute('aria-label') || b.textContent || ''));
    const last = days.at(-1);
    const r = last?.getBoundingClientRect();
    const close = [...document.querySelectorAll('a,button')].find((el) => /Close month/.test(el.textContent || ''));
    const cr = close?.getBoundingClientRect();
    return {
      dayCount: days.length,
      last: last ? { name: last.getAttribute('aria-label') || last.textContent.trim(), top: r.top, bottom: r.bottom, w: r.width, h: r.height } : null,
      close: cr ? { top: cr.top, bottom: cr.bottom, w: cr.width, h: cr.height } : null,
      dockTop: dock?.top,
    };
  });
  await shot(page, 'finance-390-plot-bottom');

  await go(page, '/pixels');
  await page.locator('select[aria-label="Month view"]').selectOption({ label: 'December' });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  report.pixelsMonthLast = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
    const days = [...document.querySelectorAll('.month-days button')];
    const last = days.at(-1)?.getBoundingClientRect();
    return { lastBottom: last?.bottom, lastTop: last?.top, dockTop: dock?.top, reachable: last && dock ? last.bottom <= dock.top + 2 : null };
  });
  await shot(page, 'pixels-month-390-bottom');

  // Lock from finance home
  await page.setViewportSize({ width: 1280, height: 800 });
  await go(page, '/finance');
  await page.getByText(/Net worth|\$/).first().waitFor({ timeout: 15000 }).catch(() => {});
  const before = await page.locator('body').innerText();
  await page.getByRole('button', { name: 'Lock' }).click();
  report.lockHome = await page.evaluate(async () => {
    const samples = [];
    const start = performance.now();
    for (let i = 0; i < 10; i += 1) {
      samples.push({
        t: Math.round(performance.now() - start),
        dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
        exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit, .ui-overlay-motion.ui-overlay-exit').length,
        figures: /\$4,200|\$8,400|Net worth/.test(document.body.innerText),
        locked: /locked|Unlock/i.test(document.body.innerText),
      });
      await new Promise((r) => requestAnimationFrame(r));
    }
    return samples;
  });
  report.lockHomeBefore = /Net worth|\$4,200|\$8,400/.test(before);
  await shot(page, 'lock-cut-1280');

  // Lock while clinic dialog open: close not possible via masthead; use keyboard? try Settings lock after reopen
  await unlock(page);
  await go(page, '/town/clinic');
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(400);
  report.lockDialogAttempt = await page.evaluate(() => {
    const lock = document.querySelector('.lock-toggle');
    const dialog = document.querySelector('[role="dialog"], dialog[open]');
    return {
      dialog: !!dialog,
      lockVisible: !!lock,
      lockCovered: lock ? document.elementFromPoint(lock.getBoundingClientRect().left + 8, lock.getBoundingClientRect().top + 8)?.closest('[role="dialog"], .ui-dialog-backdrop, dialog') != null : null,
    };
  });
  // Force the same lock path the button uses by clicking via DOM after noting coverage
  await page.evaluate(() => document.querySelector('.lock-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  report.lockDuringDialog = await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(r));
    return {
      dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
      exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit').length,
      locked: /locked|Unlock/i.test(document.body.innerText),
      addWeight: /Add weight/.test(document.body.innerText),
    };
  });
  await shot(page, 'lock-dialog-1280');
  await ctx.close();

  // Dark
  const darkCtx = await context({ theme: 'dark', colorScheme: 'dark', viewport: { width: 390, height: 844 }, hasTouch: true });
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
  await dark.setViewportSize({ width: 390, height: 844 });
  await go(dark, '/garage');
  const reading = dark.getByRole('button', { name: /Add reading|Update reading/ }).first();
  if (await reading.count()) {
    await reading.click();
    await dark.locator('#garage-reading-value').click();
    report.dark.garageForm = await dark.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
      outline: getComputedStyle(document.querySelector('#garage-reading-value')).outline,
    }));
    await shot(dark, 'garage-form-390-dark');
  }
  await darkCtx.close();

  const loginDark = await context({ cookies: false, theme: 'dark', colorScheme: 'dark', viewport: { width: 1280, height: 800 } });
  const ld = await loginDark.newPage();
  await ld.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await ld.waitForTimeout(500);
  await ld.keyboard.press('Tab');
  report.dark.login1280 = await ld.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    first: (document.activeElement?.textContent || '').trim(),
    outline: getComputedStyle(document.activeElement).outline,
    skip: !!document.querySelector('.skip-link'),
  }));
  await shot(ld, 'login-1280-dark');
  await ld.setViewportSize({ width: 390, height: 844 });
  await shot(ld, 'login-390-dark');
  await loginDark.close();

  // Reduced motion
  const motionCtx = await context({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true });
  const motion = await motionCtx.newPage();
  await unlock(motion);
  await go(motion, '/hub/');
  await motion.getByRole('button', { name: 'Apps' }).click();
  await motion.waitForTimeout(20);
  report.reducedMotion = { apps: await motion.evaluate(() => {
    const sheet = document.querySelector('.app-switcher__menu');
    const s = sheet ? getComputedStyle(sheet) : null;
    return { prefers: matchMedia('(prefers-reduced-motion: reduce)').matches, open: !!sheet, animationName: s?.animationName, animationDuration: s?.animationDuration, transform: s?.transform };
  }) };
  await shot(motion, 'hub-390-reduced-apps');
  await motion.setViewportSize({ width: 1280, height: 800 });
  await go(motion, '/hub/');
  await motion.getByRole('button', { name: 'Search' }).click();
  await motion.waitForTimeout(20);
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
  await motionCtx.close();

  const onCtx = await context({ reducedMotion: 'no-preference', viewport: { width: 390, height: 844 }, hasTouch: true });
  const on = await onCtx.newPage();
  await unlock(on);
  await go(on, '/hub/');
  await on.getByRole('button', { name: 'Apps' }).click();
  await on.waitForTimeout(20);
  report.motionOn = await on.evaluate(() => {
    const sheet = document.querySelector('.app-switcher__menu');
    const s = sheet ? getComputedStyle(sheet) : null;
    return { animationName: s?.animationName, animationDuration: s?.animationDuration, transform: s?.transform };
  });
  await onCtx.close();
} catch (error) {
  report.errors.push(String(error?.stack || error));
  console.error(error);
}

report.finishedAt = new Date().toISOString();
await writeFile(`${out}/strict-a11y-lock-theme-motion.json`, JSON.stringify(report, null, 2));
console.log('WROTE', JSON.stringify({ errors: report.errors, lock: report.lockHome?.[0], darkHub: report.dark?.hub, reduced: report.reducedMotion, zoomDock: report.zoomDock?.overlaps, financePlot: report.financePlotLast, pixelsMonth: report.pixelsMonthLast }));
await browser.close();
