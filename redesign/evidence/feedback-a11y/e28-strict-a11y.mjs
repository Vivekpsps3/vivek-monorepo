import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const api = 'http://127.0.0.1:8000';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const TEXT_ZOOM_METHOD = 'document.documentElement.style.fontSize = "200%" (html font-size 200%; not CSS zoom, not deviceScaleFactor)';

const report = {
  startedAt: new Date().toISOString(),
  display: process.env.DISPLAY || '',
  textZoomMethod: TEXT_ZOOM_METHOD,
  errors: [],
};

const save = () => writeFile(`${out}/e28-strict-a11y.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/e28-${name}.png`, fullPage: false });
const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));

function round1(n) {
  return Math.round(n * 10) / 10;
}

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
});

async function newContext(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  if (opts.cookies !== false) {
    await context.addCookies([
      { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
      { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
    ]);
  }
  if (opts.theme) {
    await context.addInitScript((theme) => {
      try { localStorage.setItem('suite-theme', theme); } catch {}
    }, opts.theme);
  }
  return context;
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
  await page.getByText('Net worth').first().waitFor({ timeout: 25000 }).catch(() => {});
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('h1, h2').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1400);
}

async function applyText200(page) {
  const before = await page.evaluate(() => ({
    htmlFont: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
    zoom: document.documentElement.style.zoom || '',
    transform: getComputedStyle(document.documentElement).transform,
  }));
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({
    htmlFont: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
    inline: document.documentElement.style.fontSize,
    zoom: document.documentElement.style.zoom || '',
    transform: getComputedStyle(document.documentElement).transform,
    devicePixelRatio: window.devicePixelRatio,
  }));
  return { method: TEXT_ZOOM_METHOD, before, after };
}

function measureBox(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return {
    w: Math.round(r.width * 10) / 10,
    h: Math.round(r.height * 10) / 10,
    x: Math.round(r.x * 10) / 10,
    y: Math.round(r.y * 10) / 10,
    right: Math.round(r.right * 10) / 10,
    bottom: Math.round(r.bottom * 10) / 10,
    display: s.display,
    visibility: s.visibility,
    overflow: s.overflow,
    text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    tag: el.tagName.toLowerCase(),
    id: el.id || '',
    className: String(el.className || '').slice(0, 80),
  };
}

async function skipCheck(page) {
  await page.keyboard.press('Tab');
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const el = document.activeElement;
    const s = el ? getComputedStyle(el) : null;
    const r = el ? el.getBoundingClientRect() : null;
    return {
      tag: el?.tagName || '',
      className: el?.className || '',
      text: (el?.textContent || '').trim(),
      href: el?.getAttribute?.('href') || '',
      outline: s ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : '',
      outlineOffset: s?.outlineOffset || '',
      visible: !!(r && r.width > 0 && r.height > 0 && r.bottom > 0),
      box: r ? { w: r.width, h: r.height, x: r.x, y: r.y } : null,
    };
  });
}

async function dockState(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('.phone-nav, nav.phone-dock, [data-phone-nav], .suite-phone-nav');
    const candidates = [...document.querySelectorAll('nav, [role="navigation"]')];
    const phone = candidates.find((n) => /Hub/.test(n.textContent || '') && /Sections/.test(n.textContent || ''))
      || dock;
    const editing = candidates.find((n) => /Cancel/.test(n.textContent || '') && /(Save|Add|Unlock|Log|Create|Update)/.test(n.textContent || ''));
    const labels = phone ? [...phone.querySelectorAll('a, button')].map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
    const editingLabels = editing ? [...editing.querySelectorAll('a, button')].map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
    const box = phone ? phone.getBoundingClientRect() : null;
    const editBox = editing ? editing.getBoundingClientRect() : null;
    return {
      labels,
      editingLabels,
      dockVisible: !!(box && box.height > 0 && getComputedStyle(phone).visibility !== 'hidden' && getComputedStyle(phone).display !== 'none'),
      editingVisible: !!(editBox && editBox.height > 0 && getComputedStyle(editing).display !== 'none'),
      dockTop: box ? Math.round(box.top * 10) / 10 : null,
      dockH: box ? Math.round(box.height * 10) / 10 : null,
      viewport: { w: innerWidth, h: innerHeight },
    };
  });
}

async function lastRowVsDock(page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav, [role="navigation"]')].find((n) =>
      /Hub/.test(n.textContent || '') && /Sections/.test(n.textContent || ''),
    ) || [...document.querySelectorAll('nav, [role="navigation"]')].find((n) => /Cancel/.test(n.textContent || ''));
    const dockBox = dock ? dock.getBoundingClientRect() : null;
    const dockTop = dockBox && dockBox.height > 0 ? dockBox.top : innerHeight;
    const main = document.querySelector('#workspace-content, #main-content, main, #hub-main') || document.body;
    const candidates = [...main.querySelectorAll('a[href], button, input, select, textarea, [role="button"], li, p, h2, h3, td')].filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.width > 0;
    });
    const last = candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (!last) return { ok: false, reason: 'no last element' };
    const r = last.getBoundingClientRect();
    return {
      name: (last.getAttribute('aria-label') || last.textContent || last.tagName).replace(/\s+/g, ' ').trim().slice(0, 100),
      bottom: Math.round(r.bottom * 10) / 10,
      top: Math.round(r.top * 10) / 10,
      dockTop: Math.round(dockTop * 10) / 10,
      covered: r.bottom > dockTop + 1 && r.top < innerHeight,
      fullyAboveDock: r.bottom <= dockTop + 1,
      lastMainText: (main.innerText || '').trim().split('\n').filter(Boolean).slice(-4),
    };
  });
}

async function overflowX(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    bodyScroll: document.body.scrollWidth,
  }));
}

async function lockMeasure(page) {
  return page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button, a, ui-button')];
    const lock = buttons.find((el) => (el.textContent || '').replace(/\s+/g, ' ').trim() === 'Lock' && el.closest('header, .masthead, .suite-header, app-private-layout, .private-header'));
    const anyLock = lock || buttons.find((el) => (el.textContent || '').replace(/\s+/g, ' ').trim() === 'Lock');
    if (!anyLock) return { found: false };
    const inner = anyLock.matches('button, a') ? anyLock : (anyLock.querySelector('button, a') || anyLock);
    const r = inner.getBoundingClientRect();
    const s = getComputedStyle(inner);
    const text = (inner.textContent || '').replace(/\s+/g, ' ').trim();
    const clipped = r.right > innerWidth + 0.5 || r.left < -0.5 || r.width < 8;
    const labelClipped = inner.scrollWidth > inner.clientWidth + 1 || text !== 'Lock';
    return {
      found: true,
      text,
      visibleText: text,
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      right: Math.round(r.right * 10) / 10,
      viewport: innerWidth,
      clipped,
      labelClipped,
      overflow: s.overflow,
      fontSize: s.fontSize,
      display: s.display,
      inMasthead: !!anyLock.closest('header, .masthead, .suite-header, .private-header'),
    };
  });
}

try {
  const me = await fetch(api + '/api/auth/me', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  report.session = { status: me.status, body: await me.text().then((t) => t.slice(0, 200)).catch(() => '') };

  const ctx = await newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('dialog', async (d) => { report.nativeDialog = d.message(); await d.accept(); });

  // Login skip without cookies
  const loginCtx = await newContext({ cookies: false, viewport: { width: 390, height: 844 } });
  const login = await loginCtx.newPage();
  await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await login.waitForTimeout(800);
  report.login390Skip = await skipCheck(login);
  await shot(login, 'login-390-skip-focused');
  report.loginRequired = await login.evaluate(() => {
    const fields = [...document.querySelectorAll('ui-field, .ui-field, label')];
    return [...document.querySelectorAll('input')].map((input) => {
      const id = input.id;
      const label = id ? document.querySelector(`label[for="${id}"]`) : input.closest('label');
      const labelledBy = input.getAttribute('aria-labelledby');
      const aria = input.getAttribute('aria-label');
      const name = aria || (labelledBy ? labelledBy.split(/\s+/).map((i) => document.getElementById(i)?.textContent || '').join(' ') : '') || label?.textContent || '';
      const requiredMark = label?.querySelector('[aria-hidden="true"], .required, .ui-field__required');
      return {
        id,
        name: name.replace(/\s+/g, ' ').trim(),
        required: input.required || input.getAttribute('aria-required') === 'true',
        nameHasRequired: /\(required\)/i.test(name),
        labelText: (label?.textContent || '').replace(/\s+/g, ' ').trim(),
        requiredMarkOutside: requiredMark ? !label.contains(requiredMark) || requiredMark.getAttribute('aria-hidden') === 'true' : null,
        requiredMarkHtml: requiredMark ? requiredMark.outerHTML.slice(0, 160) : null,
      };
    });
  });
  await login.setViewportSize({ width: 1280, height: 800 });
  await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await login.waitForTimeout(600);
  report.login1280Skip = await skipCheck(login);
  await shot(login, 'login-1280-skip-focused');
  await loginCtx.close();

  await unlock(page);
  report.unlockedUrl = page.url();

  // Viewport meta
  report.viewportMeta = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '');

  // ---- 390 phone pass ----
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub');
  report.hub390Skip = await skipCheck(page);
  await shot(page, 'hub-390-skip-focused');
  await page.keyboard.press('Escape');
  report.hub390Dock = await dockState(page);
  report.hub390Overflow = await overflowX(page);
  report.hub390Pins = await page.evaluate(() => {
    return [...document.querySelectorAll('a, button')].filter((el) => /Holdings|Trips|Library/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 20).slice(0, 6).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    });
  });
  await shot(page, 'hub-390');
  report.hub390Last = await lastRowVsDock(page);
  await shot(page, 'hub-390-bottom');

  // Hub 200% week labels
  await settle(page, '/hub');
  report.hub390Text200 = await applyText200(page);
  report.hub390Week200 = await page.evaluate(() => {
    const days = [...document.querySelectorAll('.week-ruler .week-day, nav[aria-label="Seven-day ruler"] a.week-day')];
    const boxes = days.map((el) => {
      const r = el.getBoundingClientRect();
      const span = el.querySelector('span:not(.soundings-cut)') || el;
      const sr = span.getBoundingClientRect();
      return {
        text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
        aria: el.getAttribute('aria-label'),
        x: Math.round(r.x * 10) / 10,
        y: Math.round(r.y * 10) / 10,
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        span: { x: Math.round(sr.x * 10) / 10, right: Math.round(sr.right * 10) / 10, w: Math.round(sr.width * 10) / 10, h: Math.round(sr.height * 10) / 10, text: (span.textContent || '').trim() },
        overflow: getComputedStyle(el).overflow,
        whiteSpace: getComputedStyle(span).whiteSpace,
      };
    });
    const collisions = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i].span;
        const b = boxes[j].span;
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const oy = Math.min(boxes[i].y + boxes[i].h, boxes[j].y + boxes[j].h) - Math.max(boxes[i].y, boxes[j].y);
        if (ox > 1 && oy > 1) collisions.push({ a: boxes[i].text, b: boxes[j].text, ox: Math.round(ox * 10) / 10, oy: Math.round(oy * 10) / 10 });
      }
    }
    const fractured = boxes.filter((b) => {
      const t = b.span.text;
      return t.includes('\n') || (b.span.h > 28 && t.length <= 8);
    });
    return { count: boxes.length, boxes, collisions, fractured, htmlFont: getComputedStyle(document.documentElement).fontSize };
  });
  await shot(page, 'hub-390-text200');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // Finance 390 targets
  await settle(page, '/finance');
  report.finance390 = await page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, text: (el.textContent || '').replace(/\s+/g, ' ').trim() };
    };
    const days = [...document.querySelectorAll('button.month-plot__day')].map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) };
    });
    const undersizedDays = days.filter((d) => d.w < 44 || d.h < 44);
    return {
      activity: box('a.month-plot__activity'),
      close: box('a.month-plot__close'),
      dayCount: days.length,
      daysMin: days.length ? { w: Math.min(...days.map((d) => d.w)), h: Math.min(...days.map((d) => d.h)) } : null,
      undersizedDays,
      days,
    };
  });
  await shot(page, 'finance-390');
  const activity = page.locator('a.month-plot__activity').first();
  if (await activity.count()) {
    await activity.scrollIntoViewIfNeeded();
    await shot(page, 'finance-390-activity-link');
  }
  report.finance390Last = await lastRowVsDock(page);
  await shot(page, 'finance-390-bottom');
  report.finance390Overflow = await overflowX(page);

  // Finance 1280 targets
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/finance');
  report.finance1280 = await page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, text: (el.textContent || '').replace(/\s+/g, ' ').trim() };
    };
    const days = [...document.querySelectorAll('button.month-plot__day')].map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) };
    });
    return {
      activity: box('a.month-plot__activity'),
      close: box('a.month-plot__close'),
      dayCount: days.length,
      daysMin: days.length ? { w: Math.min(...days.map((d) => d.w)), h: Math.min(...days.map((d) => d.h)) } : null,
      undersizedDays: days.filter((d) => d.w < 44 || d.h < 44),
      sampleDays: days.slice(0, 8),
    };
  });
  await shot(page, 'finance-1280');
  const plot = page.locator('.month-plot').first();
  if (await plot.count()) {
    await plot.scrollIntoViewIfNeeded();
    await shot(page, 'finance-1280-plot');
  }
  report.finance1280Skip = await skipCheck(page);

  // Pixels year vs month
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/pixels');
  report.pixelsYear390 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.year-grid button[id^="pixel-day-"], button[id^="pixel-day-"]')];
    const sizes = cells.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, role: el.getAttribute('role') };
    });
    const sample = document.querySelector('#pixel-day-2026-01-01') || cells[0];
    const sr = sample ? sample.getBoundingClientRect() : null;
    return {
      count: cells.length,
      sample: sr ? { id: sample.id, w: Math.round(sr.width * 10) / 10, h: Math.round(sr.height * 10) / 10, x: Math.round(sr.x * 10) / 10, y: Math.round(sr.y * 10) / 10 } : null,
      min: sizes.length ? { w: Math.min(...sizes.map((s) => s.w)), h: Math.min(...sizes.map((s) => s.h)) } : null,
      max: sizes.length ? { w: Math.max(...sizes.map((s) => s.w)), h: Math.max(...sizes.map((s) => s.h)) } : null,
      under24: sizes.filter((s) => s.w < 24 || s.h < 24).length,
      under44: sizes.filter((s) => s.w < 44 || s.h < 44).length,
      monthPicker: !!document.querySelector('.month-picker, select[aria-label="Month view"]'),
      monthDaysVisible: document.querySelectorAll('.month-days button').length,
    };
  });
  await shot(page, 'pixels-390-year');

  const monthSelect = page.locator('select[aria-label="Month view"]');
  if (await monthSelect.count()) {
    await monthSelect.selectOption({ label: 'October' }).catch(async () => {
      await monthSelect.selectOption({ index: 10 });
    });
    await page.waitForTimeout(500);
  }
  report.pixelsMonth390 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.month-days button')];
    const sizes = cells.map((el) => {
      const r = el.getBoundingClientRect();
      return { date: el.getAttribute('data-month-date'), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, text: (el.textContent || '').trim().slice(0, 12) };
    });
    return {
      count: cells.length,
      min: sizes.length ? { w: Math.min(...sizes.map((s) => s.w)), h: Math.min(...sizes.map((s) => s.h)) } : null,
      under44: sizes.filter((s) => s.w < 44 || s.h < 44),
      sample: sizes[0] || null,
    };
  });
  await shot(page, 'pixels-390-october');
  report.pixels390Last = await lastRowVsDock(page);
  await shot(page, 'pixels-390-bottom');

  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/pixels');
  report.pixelsYear1280 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.year-grid button[id^="pixel-day-"], button[id^="pixel-day-"]')];
    const sizes = cells.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    });
    const sample = document.querySelector('#pixel-day-2026-01-01') || cells[0];
    const sr = sample ? sample.getBoundingClientRect() : null;
    return {
      count: cells.length,
      sample: sr ? { id: sample.id, w: Math.round(sr.width * 10) / 10, h: Math.round(sr.height * 10) / 10 } : null,
      min: sizes.length ? { w: Math.min(...sizes.map((s) => s.w)), h: Math.min(...sizes.map((s) => s.h)) } : null,
      max: sizes.length ? { w: Math.max(...sizes.map((s) => s.w)), h: Math.max(...sizes.map((s) => s.h)) } : null,
      under24: sizes.filter((s) => s.w < 24 || s.h < 24).length,
      under44: sizes.filter((s) => s.w < 44 || s.h < 44).length,
    };
  });
  await shot(page, 'pixels-1280-year');

  // Town 390 last rows + 1280 districts at 200%
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/town');
  report.town390Last = await lastRowVsDock(page);
  await shot(page, 'town-390-bottom');
  await shot(page, 'town-390');
  report.town390Dock = await dockState(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/town');
  report.town1280Text200 = await applyText200(page);
  report.town200Districts = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.districts button, .districts .ui-btn, .districts ui-button')];
    const seen = new Set();
    const items = [];
    for (const el of buttons) {
      const btn = el.matches('button') ? el : (el.querySelector('button') || el);
      if (seen.has(btn)) continue;
      seen.add(btn);
      const r = btn.getBoundingClientRect();
      const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      const range = document.createRange();
      range.selectNodeContents(btn);
      const rects = [...range.getClientRects()].filter((x) => x.width > 0 && x.height > 0);
      const lines = [];
      for (const rect of rects) {
        const line = lines.find((l) => Math.abs(l.top - rect.top) < 3);
        if (line) {
          line.left = Math.min(line.left, rect.left);
          line.right = Math.max(line.right, rect.right);
        } else {
          lines.push({ top: rect.top, left: rect.left, right: rect.right, height: rect.height });
        }
      }
      const words = text.split(/\s+/);
      const fractured = lines.length > 1 && words.some((w) => w.length >= 6);
      items.push({
        text,
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        lineCount: lines.length,
        overflowWrap: getComputedStyle(btn).overflowWrap,
        wordBreak: getComputedStyle(btn).wordBreak,
        whiteSpace: getComputedStyle(btn).whiteSpace,
        scrollW: btn.scrollWidth,
        clientW: btn.clientWidth,
        clipped: btn.scrollWidth > btn.clientWidth + 1,
        fracturedGuess: fractured,
      });
    }
    return { htmlFont: getComputedStyle(document.documentElement).fontSize, items };
  });
  await shot(page, 'town-1280-text200');
  report.town1280Lock200 = await lockMeasure(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // Masthead Lock 200% on Hub and Finance
  await settle(page, '/hub');
  report.hub1280Text200 = await applyText200(page);
  report.hub1280Lock200 = await lockMeasure(page);
  report.hub1280Overflow200 = await overflowX(page);
  await shot(page, 'hub-1280-text200');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  await settle(page, '/finance');
  report.finance1280Text200 = await applyText200(page);
  report.finance1280Lock200 = await lockMeasure(page);
  await shot(page, 'finance-1280-text200');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // Town district labels also at 390 200%
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/town');
  report.town390Text200 = await applyText200(page);
  report.town390Districts200 = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.districts button')];
    return buttons.map((btn) => {
      const r = btn.getBoundingClientRect();
      return {
        text: (btn.textContent || '').replace(/\s+/g, ' ').trim(),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        scrollW: btn.scrollWidth,
        clientW: btn.clientWidth,
        clipped: btn.scrollWidth > btn.clientWidth + 1,
      };
    });
  });
  await shot(page, 'town-390-text200');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // Clinic pieces
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/town/clinic');
  report.clinicPieces1280 = await page.evaluate(() => {
    const pieces = [...document.querySelectorAll('button.piece')];
    const boxes = pieces.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim(),
        x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom,
      };
    });
    const overlaps = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
        if (ox > 1 && oy > 1) {
          overlaps.push({
            a: a.name, b: b.name,
            overlapX: Math.round(ox * 10) / 10,
            overlapY: Math.round(oy * 10) / 10,
          });
        }
      }
    }
    return {
      count: boxes.length,
      pieces: boxes.map((b) => ({ name: b.name, w: Math.round(b.w * 10) / 10, h: Math.round(b.h * 10) / 10, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10 })),
      undersized: boxes.filter((b) => b.w < 44 || b.h < 44).map((b) => ({ name: b.name, w: Math.round(b.w * 10) / 10, h: Math.round(b.h * 10) / 10 })),
      overlaps,
    };
  });
  await shot(page, 'clinic-1280');

  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/town/clinic');
  report.clinic390Last = await lastRowVsDock(page);
  await shot(page, 'clinic-390');
  report.clinicRequired = await page.evaluate(() => {
    return [...document.querySelectorAll('input, select, textarea')].slice(0, 12).map((input) => {
      const id = input.id;
      const label = id ? document.querySelector(`label[for="${id}"]`) : input.closest('label');
      const labelledBy = input.getAttribute('aria-labelledby');
      const aria = input.getAttribute('aria-label');
      let name = aria || '';
      if (!name && labelledBy) name = labelledBy.split(/\s+/).map((i) => document.getElementById(i)?.textContent || '').join(' ');
      if (!name && label) name = label.textContent || '';
      return {
        id,
        name: name.replace(/\s+/g, ' ').trim(),
        required: input.required || input.getAttribute('aria-required') === 'true',
        nameHasRequired: /\(required\)/i.test(name),
        labelHtml: label ? label.innerHTML.slice(0, 200) : null,
      };
    });
  });

  // Clinic Add weight dialog focus return + Cancel adjacent
  const addWeight = page.getByRole('button', { name: /Add weight/i }).first();
  report.clinicAddWeight = await addWeight.count();
  if (await addWeight.count()) {
    await addWeight.click();
    await page.waitForTimeout(400);
    report.clinic390Dialog = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const buttons = dialog ? [...dialog.querySelectorAll('button')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim()) : [];
      const cancel = dialog ? [...dialog.querySelectorAll('button')].find((b) => /Cancel/.test(b.textContent || '')) : null;
      const save = dialog ? [...dialog.querySelectorAll('button')].find((b) => /Save/.test(b.textContent || '')) : null;
      const cr = cancel?.getBoundingClientRect();
      const sr = save?.getBoundingClientRect();
      return {
        open: !!dialog,
        buttons,
        cancelAdjacent: !!(cr && sr && Math.abs(cr.top - sr.top) < 24 && Math.abs(cr.right - sr.left) < 48 || (cr && sr && Math.abs(sr.right - cr.left) < 48)),
        cancel: cr ? { x: cr.x, y: cr.y, w: cr.width, h: cr.height } : null,
        save: sr ? { x: sr.x, y: sr.y, w: sr.width, h: sr.height } : null,
      };
    });
    await shot(page, 'clinic-390-dialog');
    const weightField = page.locator('[role="dialog"] input').first();
    if (await weightField.count()) {
      await weightField.click();
      await page.waitForTimeout(300);
      report.clinic390FormFocused = await dockState(page);
      await shot(page, 'clinic-390-form-focused');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.clinic390FocusReturn = await page.evaluate(() => {
      const el = document.activeElement;
      return { text: (el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), tag: el?.tagName, aria: el?.getAttribute('aria-label') };
    });
    await shot(page, 'clinic-390-after-escape');
  }

  // Desktop clinic dialog
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/town/clinic');
  const addWeight1280 = page.getByRole('button', { name: /Add weight/i }).first();
  if (await addWeight1280.count()) {
    await addWeight1280.click();
    await page.waitForTimeout(400);
    report.clinic1280Dialog = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const buttons = dialog ? [...dialog.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect();
        return { text: (b.textContent || '').replace(/\s+/g, ' ').trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      }) : [];
      const cancel = buttons.find((b) => b.text === 'Cancel');
      const save = buttons.find((b) => /Save/.test(b.text));
      return {
        open: !!dialog,
        buttons,
        cancelAdjacent: !!(cancel && save && Math.abs(cancel.y - save.y) < 20),
      };
    });
    await shot(page, 'clinic-1280-dialog');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    report.clinic1280FocusReturn = await page.evaluate(() => (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80));
  }

  // Apps sheet focus return
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub');
  const appsBtn = page.getByRole('button', { name: 'Apps', exact: true }).or(page.getByRole('link', { name: 'Apps', exact: true })).first();
  if (await appsBtn.count()) {
    await appsBtn.click();
    await page.waitForTimeout(400);
    report.appsOpen = await page.evaluate(() => {
      const expanded = document.querySelector('[aria-expanded="true"]');
      return {
        expanded: expanded ? { text: (expanded.textContent || '').trim(), tag: expanded.tagName } : null,
        dialog: !!document.querySelector('[role="dialog"]'),
      };
    });
    await shot(page, 'hub-390-apps-open');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.appsFocusReturn = await page.evaluate(() => {
      const el = document.activeElement;
      return { text: (el?.textContent || '').replace(/\s+/g, ' ').trim(), expanded: el?.getAttribute('aria-expanded'), tag: el?.tagName };
    });
  }

  // Travel / Media / Garage form dock replacement
  await settle(page, '/travel');
  report.travel390Last = await lastRowVsDock(page);
  await shot(page, 'travel-390');
  const plan = page.getByRole('link', { name: /Plan/i }).or(page.getByRole('button', { name: /Plan a trip|Add trip|New trip/i })).first();
  if (await plan.count()) {
    await plan.click();
    await page.waitForTimeout(800);
  } else {
    await settle(page, '/travel/trips/new');
  }
  const dest = page.getByLabel(/Destination/i).first();
  if (await dest.count()) {
    await dest.click();
    await page.waitForTimeout(300);
    report.travel390Form = await dockState(page);
    report.travelRequired = await page.evaluate(() => {
      const input = document.querySelector('input');
      const labels = [...document.querySelectorAll('label')].map((l) => l.textContent.replace(/\s+/g, ' ').trim());
      return { labels: labels.slice(0, 12), namesHaveRequired: labels.some((t) => /\(required\)/i.test(t) && !t.includes('required')) };
    });
    await shot(page, 'travel-390-form-focused');
  }

  await settle(page, '/media');
  report.media390Last = await lastRowVsDock(page);
  await shot(page, 'media-390');
  const addMedia = page.getByRole('button', { name: /^Add$/ }).or(page.getByRole('link', { name: /^Add$/ })).first();
  // phone dock Add
  const dockAdd = page.locator('nav, [role="navigation"]').getByRole('button', { name: 'Add', exact: true }).first();
  if (await dockAdd.count()) {
    await dockAdd.click();
    await page.waitForTimeout(400);
    const manual = page.getByRole('button', { name: /Add manually|manually/i }).first();
    if (await manual.count()) {
      await manual.click();
      await page.waitForTimeout(500);
    }
  }
  const mediaField = page.locator('input:visible, textarea:visible').first();
  if (await mediaField.count()) {
    await mediaField.click();
    await page.waitForTimeout(300);
    report.media390Form = await dockState(page);
    await shot(page, 'media-390-form-focused');
  }

  await settle(page, '/garage');
  const wagon = page.getByRole('button', { name: /Synthetic wagon/i }).or(page.getByRole('link', { name: /Synthetic wagon/i })).first();
  if (await wagon.count()) await wagon.click();
  await page.waitForTimeout(700);
  const addReading = page.locator('[data-garage-add-reading] button').first();
  if (await addReading.count()) {
    await addReading.click();
    await page.waitForTimeout(400);
    const field = page.locator('input:visible').first();
    if (await field.count()) await field.click();
    await page.waitForTimeout(300);
    report.garage390Form = await dockState(page);
    report.garageRequired = await page.evaluate(() => {
      return [...document.querySelectorAll('input, select')].map((input) => {
        const id = input.id;
        const label = id ? document.querySelector(`label[for="${id}"]`) : null;
        const name = input.getAttribute('aria-label') || label?.textContent || '';
        return { id, name: name.replace(/\s+/g, ' ').trim(), nameHasRequired: /\(required\)/i.test(name) };
      });
    });
    await shot(page, 'garage-390-form-focused');
  }
  report.garage390Last = await lastRowVsDock(page);

  await settle(page, '/settings');
  report.settings390Last = await lastRowVsDock(page);
  await shot(page, 'settings-390-bottom');

  // Remaining screens last rows
  for (const [path, key] of [['/travel', 'travel'], ['/media', 'media'], ['/garage', 'garage'], ['/settings', 'settings']]) {
    await settle(page, path);
    report[`${key}390LastRecheck`] = await lastRowVsDock(page);
  }

  await ctx.close();

  // Reduced motion
  const rmCtx = await newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const rm = await rmCtx.newPage();
  await unlock(rm);
  await settle(rm, '/town/clinic');
  const t0 = Date.now();
  const addRm = rm.getByRole('button', { name: /Add weight/i }).first();
  if (await addRm.count()) {
    await addRm.click();
    await rm.locator('[role="dialog"]').waitFor({ timeout: 5000 }).catch(() => {});
    report.reducedMotionDialogMs = Date.now() - t0;
    report.reducedMotion = await rm.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const s = dialog ? getComputedStyle(dialog) : null;
      return {
        matchMedia: matchMedia('(prefers-reduced-motion: reduce)').matches,
        dataMotion: document.documentElement.getAttribute('data-motion'),
        dialogTransition: s?.transitionDuration || '',
        dialogAnimation: s?.animationDuration || '',
        open: !!dialog,
      };
    });
    await shot(rm, 'clinic-390-reduced-motion');
  }
  await settle(rm, '/hub');
  await shot(rm, 'hub-390-reduced-motion');
  await rmCtx.close();

  // Dark theme
  const darkCtx = await newContext({ theme: 'dark', colorScheme: 'dark', viewport: { width: 390, height: 844 } });
  const dark = await darkCtx.newPage();
  await unlock(dark);
  for (const [path, key] of [
    ['/hub', 'hub'],
    ['/finance', 'finance'],
    ['/travel', 'travel'],
    ['/media', 'media'],
    ['/town', 'town'],
    ['/town/clinic', 'clinic'],
    ['/pixels', 'pixels'],
    ['/garage', 'garage'],
    ['/settings', 'settings'],
  ]) {
    await dark.setViewportSize({ width: 390, height: 844 });
    await settle(dark, path);
    report[`dark390_${key}`] = {
      theme: await dark.evaluate(() => document.documentElement.getAttribute('data-theme')),
      overflow: await overflowX(dark),
      skip: await skipCheck(dark),
      dock: await dockState(dark),
    };
    await shot(dark, `${key}-390-dark`);
    await dark.setViewportSize({ width: 1280, height: 800 });
    await settle(dark, path);
    report[`dark1280_${key}`] = {
      theme: await dark.evaluate(() => document.documentElement.getAttribute('data-theme')),
      overflow: await overflowX(dark),
      lock: await lockMeasure(dark),
    };
    await shot(dark, `${key}-1280-dark`);
  }
  await darkCtx.close();

  report.finishedAt = new Date().toISOString();
  await save();
  log('done', { errors: report.errors.length });
} catch (err) {
  report.fatal = String(err && err.stack || err);
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
