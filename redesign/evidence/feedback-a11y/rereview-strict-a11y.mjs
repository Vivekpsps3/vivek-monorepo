import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  viewportMeta: null,
  browserZoom: {},
  login: {},
  screens: {},
  garageForm: {},
  clinicForm: {},
  zoom200: {},
  keyboard: {},
  reducedMotion: {},
  dark: {},
  lock: {},
  errors: [],
};

const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
});

async function newContext(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: !!opts.hasTouch,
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
  if (opts.motion) {
    await context.addInitScript((motion) => {
      try { localStorage.setItem('suite-motion', motion); } catch {}
    }, opts.motion);
  }
  return context;
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/rereview-${name}.png`, fullPage: false });
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(350);
  if (path.startsWith('/hub')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1800);
  } else if (path.startsWith('/finance') && !path.includes('/vault')) {
    await page.getByText(/Net worth|Unlock|Set up|Vault locked/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1600);
  } else if (path.startsWith('/garage')) {
    await page.locator('[data-garage-state], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/town/clinic')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1600);
  } else if (path.startsWith('/town')) {
    await page.getByText(/Buildings|Terraria/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/pixels')) {
    await page.locator('.year-grid, [role="grid"], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/settings')) {
    await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(900);
  } else if (path.startsWith('/auth/login')) {
    await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(600);
  } else {
    await page.waitForTimeout(1000);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function unlockIfNeeded(page) {
  await settle(page, '/finance');
  const url = page.url();
  const body = await page.locator('body').innerText().catch(() => '');
  if (url.includes('/vault/setup')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByLabel('Confirm passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
  } else if (url.includes('/vault/unlock') || /Vault locked|Unlock to open|Unlock your vault/i.test(body)) {
    const unlockLink = page.getByRole('link', { name: 'Unlock' }).first();
    if (await unlockLink.count()) await unlockLink.click();
    const field = page.locator('#vault-passphrase, input[type="password"]').first();
    await field.waitFor({ timeout: 15000 });
    await field.fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  }
  await page.waitForFunction(() => !location.pathname.includes('/vault/'), { timeout: 30000 }).catch(() => {});
  await page.getByText(/Net worth|Home|Unlock your vault|That passphrase/i).first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/')) {
    throw new Error(`unlock failed at ${page.url()} :: ${(await page.locator('body').innerText()).slice(0, 240)}`);
  }
}

async function openGarageVehicle(page) {
  await settle(page, '/garage');
  const wagon = page.getByRole('link', { name: /Synthetic wagon/i }).first();
  if (await wagon.count()) {
    await wagon.click();
    await page.waitForTimeout(1000);
  } else {
    const open = page.getByRole('button', { name: /Synthetic wagon|Open/i }).first();
    if (await open.count()) {
      await open.click();
      await page.waitForTimeout(1000);
    }
  }
  await page.getByRole('button', { name: /Update reading|Add reading/ }).first().waitFor({ timeout: 15000 }).catch(() => {});
}

const measureFn = () => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const overflowX = doc.scrollWidth > doc.clientWidth + 1 || document.body.scrollWidth > doc.clientWidth + 1;
  const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
  const skip = document.querySelector('.skip-link, a[href="#workspace-content"]');
  const skipInfo = skip ? {
    text: (skip.textContent || '').trim(),
    href: skip.getAttribute('href'),
    rect: (() => { const r = skip.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })(),
  } : null;

  const action = getComputedStyle(doc).getPropertyValue('--action').trim();
  const focusRing = getComputedStyle(doc).getPropertyValue('--focus-ring').trim();

  const interactiveSel = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="gridcell"], [tabindex]:not([tabindex="-1"])';
  const nodes = [...document.querySelectorAll(interactiveSel)].filter((el) => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    if (el.disabled) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    return true;
  });

  const targets = nodes.map((el) => {
    const r = el.getBoundingClientRect();
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.getAttribute('placeholder') || el.id || el.tagName)
      .replace(/\s+/g, ' ').trim().slice(0, 80);
    return {
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute('role'),
      name,
      id: el.id || null,
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      inView: r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw,
      className: String(el.className || '').slice(0, 80),
    };
  });

  const undersized = targets.filter((t) => t.w + 0.5 < 44 || t.h + 0.5 < 44);
  const overlaps = [];
  const inViewTargets = targets.filter((t) => t.inView);
  for (let i = 0; i < inViewTargets.length; i += 1) {
    for (let j = i + 1; j < inViewTargets.length; j += 1) {
      const a = inViewTargets[i];
      const b = inViewTargets[j];
      const aEl = nodes[targets.indexOf(a)];
      const bEl = nodes[targets.indexOf(b)];
      if (aEl && bEl && (aEl.contains(bEl) || bEl.contains(aEl))) continue;
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlapX > 1 && overlapY > 1) {
        overlaps.push({ a: a.name, b: b.name, overlapX: Math.round(overlapX), overlapY: Math.round(overlapY) });
      }
    }
  }

  const fields = [...document.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter((el) => {
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }).map((el) => {
    const id = el.id;
    const labelled = !!(
      (id && document.querySelector(`label[for="${CSS.escape(id)}"]`))
      || el.closest('label')
      || el.getAttribute('aria-label')
      || el.getAttribute('aria-labelledby')
    );
    return {
      id: id || null,
      type: el.getAttribute('type') || el.tagName.toLowerCase(),
      labelled,
      ariaInvalid: el.getAttribute('aria-invalid'),
      describedBy: el.getAttribute('aria-describedby'),
      name: el.getAttribute('name'),
    };
  });

  const dock = document.querySelector('.phone-dock');
  const dockVisible = dock && getComputedStyle(dock).display !== 'none';
  const dockRect = dockVisible ? dock.getBoundingClientRect() : null;
  const dockLabel = dock?.getAttribute('aria-label') || null;
  const dockText = dockVisible ? dock.innerText.replace(/\s+/g, ' ').trim() : null;
  const editing = !!document.querySelector('.phone-dock.is-editing, .is-editing .phone-dock, app-private-layout.is-editing, .is-editing');

  return {
    url: location.href,
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim() || null,
    theme: document.documentElement.getAttribute('data-theme'),
    motion: document.documentElement.getAttribute('data-motion'),
    action,
    focusRing,
    viewport,
    overflowX,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    skip: skipInfo,
    targetCount: targets.length,
    undersized: undersized.slice(0, 50),
    undersizedCount: undersized.length,
    overlaps: overlaps.slice(0, 25),
    overlapCount: overlaps.length,
    fields,
    unlabeledFields: fields.filter((f) => !f.labelled),
    dock: dockRect ? { label: dockLabel, text: dockText, y: Math.round(dockRect.y), h: Math.round(dockRect.height), editing } : null,
    bodySnippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 500),
  };
};

async function measure(page) {
  return page.evaluate(measureFn);
}

async function firstTabSkip(page) {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && active !== document.body) active.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return { ok: false, reason: 'no active element' };
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const text = (el.textContent || '').trim();
    const isSkip = /skip/i.test(text) || el.classList.contains('skip-link') || (el.getAttribute('href') || '').includes('workspace-content');
    return {
      ok: isSkip && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && style.visibility !== 'hidden',
      tag: el.tagName.toLowerCase(),
      className: String(el.className || ''),
      text: text.slice(0, 80),
      href: el.getAttribute('href'),
      visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && style.visibility !== 'hidden',
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      outline: style.outline,
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      outlineOffset: style.outlineOffset,
    };
  });
}

function parseRgb(color) {
  const m = String(color || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
}

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '').trim();
  if (h.length !== 6) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function colorClose(a, b, tol = 18) {
  if (!a || !b) return false;
  return Math.abs(a.r - b.r) <= tol && Math.abs(a.g - b.g) <= tol && Math.abs(a.b - b.b) <= tol;
}

async function sampleFocus(page, count = 12) {
  const samples = [];
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && active !== document.body) active.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  const actionHex = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--action').trim());
  const actionRgb = hexToRgb(actionHex);
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press('Tab');
    const sample = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || el === document.body) return null;
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const width = parseFloat(style.outlineWidth) || 0;
      return {
        tag: el.tagName.toLowerCase(),
        name: (el.getAttribute('aria-label') || el.textContent || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
        outlineColor: style.outlineColor,
        outlineOffset: style.outlineOffset,
        boxShadow: style.boxShadow,
        widthPx: width,
        inView: r.bottom > 0 && r.top < innerHeight,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      };
    });
    if (!sample) continue;
    const outlineRgb = parseRgb(sample.outlineColor);
    const visibleOutline = sample.outlineStyle !== 'none' && sample.widthPx >= 1.9;
    const actionOutline = visibleOutline && colorClose(outlineRgb, actionRgb);
    samples.push({ ...sample, visibleOutline, actionOutline, actionHex });
  }
  return samples;
}

async function lastRowReachable(page) {
  await page.evaluate(() => {
    const scroller = document.scrollingElement || document.documentElement;
    scroller.scrollTop = scroller.scrollHeight;
    window.scrollTo(0, document.body.scrollHeight);
  });
  await page.waitForTimeout(250);
  return page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const dockVisible = dock && getComputedStyle(dock).display !== 'none';
    const dockTop = dockVisible ? dock.getBoundingClientRect().top : innerHeight;
    const main = document.querySelector('#workspace-content, main') || document.body;
    const candidates = [...main.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="gridcell"], li, p, h2, h3')].filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.width > 0;
    });
    const last = candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (!last) return { ok: false, reason: 'no last element' };
    const r = last.getBoundingClientRect();
    const fullyAboveDock = r.bottom <= dockTop + 1;
    const visible = r.bottom > 0 && r.top < dockTop;
    return {
      name: (last.getAttribute('aria-label') || last.textContent || last.tagName).replace(/\s+/g, ' ').trim().slice(0, 80),
      bottom: Math.round(r.bottom),
      top: Math.round(r.top),
      dockTop: Math.round(dockTop),
      fullyAboveDock,
      visible,
      reachable: fullyAboveDock && visible,
    };
  });
}

async function applyTextZoom(page) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.waitForTimeout(350);
}

async function clearTextZoom(page) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  });
}

async function openReadingForm(page) {
  const add = page.getByRole('button', { name: /Update reading|Add reading/ }).first();
  if (!(await add.count())) return false;
  await add.click();
  await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
  await page.locator('#garage-reading-value').focus();
  await page.waitForTimeout(400);
  return true;
}

async function garageFormState(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const field = document.querySelector('#garage-reading-value');
    const date = document.querySelector('#garage-reading-date');
    const unit = document.querySelector('#garage-reading-unit');
    const cancel = [...document.querySelectorAll('button')].find((b) => /^cancel$/i.test((b.textContent || '').trim()));
    const save = [...document.querySelectorAll('button')].find((b) => /save reading/i.test(b.textContent || ''));
    const labelled = (el) => !!(el && ((el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label') || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')));
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom };
    };
    const overlap = (a, b) => a && b && !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right);
    const fr = field?.getBoundingClientRect();
    const cr = cancel?.getBoundingClientRect();
    const sr = save?.getBoundingClientRect();
    const dr = dock && getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect() : null;
    return {
      url: location.href,
      dockLabel: dock?.getAttribute('aria-label') || null,
      dockText: dock ? dock.innerText.replace(/\s+/g, ' ').trim() : null,
      editing: !!document.querySelector('.phone-dock.is-editing, app-private-layout.is-editing, .is-editing'),
      field: rect(field),
      date: rect(date),
      cancel: rect(cancel),
      save: rect(save),
      dock: dr ? { y: dr.y, h: dr.height, top: dr.top, bottom: dr.bottom } : null,
      fieldCoveredByDock: !!(fr && dr && overlap(fr, dr)),
      dateLabelled: labelled(date),
      valueLabelled: labelled(field),
      unitLabelled: labelled(unit),
      cancelSizeOk: cr ? cr.width + 0.5 >= 44 && cr.height + 0.5 >= 44 : false,
      saveSizeOk: sr ? sr.width + 0.5 >= 44 && sr.height + 0.5 >= 44 : false,
    };
  });
}

const screens = [
  ['hub', '/hub/'],
  ['finance', '/finance'],
  ['garage', '/garage'],
  ['town', '/town'],
  ['clinic', '/town/clinic'],
  ['pixels', '/pixels'],
  ['settings', '/settings'],
];

try {
  const loginCtx = await newContext({ cookies: false, viewport: { width: 390, height: 844 }, hasTouch: true });
  const loginPage = await loginCtx.newPage();
  loginPage.on('pageerror', (e) => report.errors.push(`login: ${e.message}`));
  await settle(loginPage, '/auth/login');
  report.viewportMeta = await loginPage.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute('content') || null);
  report.browserZoom = {
    viewport: report.viewportMeta,
    userScalableNo: /user-scalable\s*=\s*no/i.test(report.viewportMeta || ''),
    maximumScale1: /maximum-scale\s*=\s*1(\.0)?\b/i.test(report.viewportMeta || ''),
  };
  report.login['390'] = await measure(loginPage);
  report.login['390-skip'] = await firstTabSkip(loginPage);
  report.login['390-focus'] = await sampleFocus(loginPage, 8);
  await shot(loginPage, 'login-390');
  await loginPage.getByRole('button', { name: /Sign in|Create admin account/ }).click();
  await loginPage.waitForTimeout(400);
  report.login['390-errors'] = await loginPage.evaluate(() => {
    const err = document.querySelector('#login-error, [role="alert"]');
    const fields = [...document.querySelectorAll('input')].map((el) => ({
      id: el.id,
      labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')),
      invalid: el.getAttribute('aria-invalid'),
      describedBy: el.getAttribute('aria-describedby'),
    }));
    return {
      errorText: err?.textContent?.trim() || '',
      errorId: err?.id || null,
      fields,
      linked: fields.some((f) => f.invalid === 'true' && (f.describedBy || '').length > 0) || !!(err && err.id && fields.some((f) => (f.describedBy || '').includes(err.id))),
    };
  });
  await shot(loginPage, 'login-390-errors');
  await applyTextZoom(loginPage);
  report.login['390-zoom'] = await measure(loginPage);
  report.login['390-zoom-last'] = await lastRowReachable(loginPage);
  await shot(loginPage, 'login-390-zoom200');
  await clearTextZoom(loginPage);

  await loginPage.setViewportSize({ width: 1280, height: 800 });
  await settle(loginPage, '/auth/login');
  report.login['1280'] = await measure(loginPage);
  report.login['1280-skip'] = await firstTabSkip(loginPage);
  report.login['1280-focus'] = await sampleFocus(loginPage, 8);
  await shot(loginPage, 'login-1280');
  await applyTextZoom(loginPage);
  report.login['1280-zoom'] = await measure(loginPage);
  await shot(loginPage, 'login-1280-zoom200');
  await loginCtx.close();

  const ctx = await newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(`app: ${e.message}`));
  page.on('dialog', async (dialog) => {
    report.garageForm.lastDialog = { type: dialog.type(), message: dialog.message() };
    await dialog.accept();
  });
  await unlockIfNeeded(page);
  report.unlockUrl = page.url();
  report.unlockSnippet = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 240);

  for (const [name, path] of screens) {
    report.screens[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      if (name === 'garage') await openGarageVehicle(page);
      else await settle(page, path);
      const m = await measure(page);
      const skip = await firstTabSkip(page);
      const focus = await sampleFocus(page, 12);
      const last = await lastRowReachable(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      report.screens[name][key] = { measure: m, skip, focus, last };
      await shot(page, `${name}-${key}`);
      if (key === '390') {
        await lastRowReachable(page);
        await shot(page, `${name}-390-bottom`);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      log('screen', { name, key, overflow: m.overflowX, undersized: m.undersizedCount, skip: skip.ok, last: last.reachable, h1: m.h1 });
    }
  }

  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await openGarageVehicle(page);
    const opened = await openReadingForm(page);
    report.garageForm[`${key}-opened`] = opened;
    if (opened) {
      report.garageForm[key] = await garageFormState(page);
      report.garageForm[`${key}-measure`] = await measure(page);
      report.garageForm[`${key}-focus`] = await sampleFocus(page, 8);
      await shot(page, `garage-form-${key}`);

      if (key === '390') {
        await page.setViewportSize({ width: 390, height: 420 });
        await page.locator('#garage-reading-value').focus();
        await page.waitForTimeout(350);
        report.garageForm['390-keyboard'] = await page.evaluate(() => {
          const field = document.querySelector('#garage-reading-value')?.getBoundingClientRect();
          const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
          const cancel = [...document.querySelectorAll('button')].find((b) => /^cancel$/i.test((b.textContent || '').trim()))?.getBoundingClientRect();
          const save = [...document.querySelectorAll('button')].find((b) => /save reading/i.test(b.textContent || ''))?.getBoundingClientRect();
          const inset = getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset');
          return {
            innerHeight: innerHeight,
            keyboardInset: inset,
            field: field ? { top: field.top, bottom: field.bottom, visible: field.top >= 0 && field.bottom <= innerHeight } : null,
            dock: dock ? { top: dock.top, bottom: dock.bottom, text: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim() } : null,
            cancelVisible: cancel ? cancel.top >= 0 && cancel.bottom <= innerHeight + 1 && cancel.height >= 40 : false,
            saveVisible: save ? save.top >= 0 && save.bottom <= innerHeight + 1 && save.height >= 40 : false,
            fieldAboveDock: field && dock ? field.bottom <= dock.top + 1 : null,
          };
        });
        await shot(page, 'garage-form-390-keyboard');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#garage-reading-value').focus();
      }

      await page.locator('#garage-reading-value').fill('');
      const saveBtn = page.getByRole('button', { name: /Save reading/ }).first();
      if (await saveBtn.count()) await saveBtn.click();
      await page.waitForTimeout(400);
      report.garageForm[`${key}-errors`] = await page.evaluate(() => {
        const value = document.querySelector('#garage-reading-value');
        const date = document.querySelector('#garage-reading-date');
        const errors = [...document.querySelectorAll('.ui-field__error, [role="alert"]')].map((e) => ({
          id: e.id, text: e.textContent.trim(),
        }));
        return {
          valueInvalid: value?.getAttribute('aria-invalid'),
          valueDescribedBy: value?.getAttribute('aria-describedby'),
          dateInvalid: date?.getAttribute('aria-invalid'),
          dateDescribedBy: date?.getAttribute('aria-describedby'),
          errors,
          linked: !!(value && value.getAttribute('aria-invalid') === 'true' && (value.getAttribute('aria-describedby') || '').includes('error')),
          focused: document.activeElement?.id || document.activeElement?.tagName,
        };
      });
      await shot(page, `garage-form-${key}-errors`);

      await page.locator('#garage-reading-value').fill('99999');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      report.garageForm[`${key}-escape`] = await page.evaluate(() => ({
        formOpen: !!document.querySelector('#garage-reading-value'),
        dialog: !!document.querySelector('[role="dialog"], [role="alertdialog"]'),
        body: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 240),
      }));
      const stillOpen = await page.locator('#garage-reading-value').count();
      if (stillOpen) {
        const cancelBtn = page.getByRole('button', { name: 'Cancel' }).first();
        if (await cancelBtn.count()) await cancelBtn.click().catch(() => {});
        await page.waitForTimeout(300);
      }
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/town/clinic');
  const addWeight = page.getByRole('button', { name: 'Add weight' }).first();
  report.clinicForm.hasAdd = await addWeight.count();
  if (await addWeight.count()) {
    await addWeight.click();
    await page.waitForTimeout(500);
    const weight = page.getByLabel(/Weight|Pounds|Kilograms/i).first();
    if (await weight.count()) await weight.focus();
    await page.waitForTimeout(300);
    report.clinicForm['390'] = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock');
      const fields = [...document.querySelectorAll('input, select, textarea')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => ({
        id: el.id,
        labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')),
      }));
      const dialog = document.querySelector('[role="dialog"]');
      return {
        dialog: !!dialog,
        title: dialog?.querySelector('h1,h2')?.textContent?.trim() || null,
        fields,
        dock: dock ? dock.innerText.replace(/\s+/g, ' ').trim() : null,
        dockLabel: dock?.getAttribute('aria-label') || null,
        editing: !!document.querySelector('.is-editing, .phone-dock.is-editing'),
      };
    });
    await shot(page, 'clinic-form-390');
    const save = page.getByRole('button', { name: /^Save$/ }).first();
    if (await save.count()) await save.click();
    await page.waitForTimeout(400);
    report.clinicForm['390-errors'] = await page.evaluate(() => {
      const fields = [...document.querySelectorAll('input')].map((el) => ({
        id: el.id,
        invalid: el.getAttribute('aria-invalid'),
        describedBy: el.getAttribute('aria-describedby'),
      }));
      const alerts = [...document.querySelectorAll('[role="alert"], .ui-field__error')].map((e) => ({ id: e.id, text: e.textContent.trim() }));
      return { fields, alerts, linked: fields.some((f) => f.invalid === 'true' && f.describedBy) };
    });
    await shot(page, 'clinic-form-390-errors');
    await page.setViewportSize({ width: 390, height: 420 });
    const weightField = page.locator('#health-weight, input[type="text"]').first();
    if (await weightField.count()) await weightField.focus();
    await page.waitForTimeout(300);
    report.clinicForm['390-keyboard'] = await page.evaluate(() => {
      const field = document.querySelector('#health-weight') || document.querySelector('[role="dialog"] input');
      const fr = field?.getBoundingClientRect();
      const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
      const saveBtn = [...document.querySelectorAll('button')].find((b) => /^save$/i.test((b.textContent || '').trim()))?.getBoundingClientRect();
      return {
        innerHeight: innerHeight,
        field: fr ? { top: fr.top, bottom: fr.bottom, visible: fr.top >= 0 && fr.bottom <= innerHeight } : null,
        saveVisible: saveBtn ? saveBtn.top >= 0 && saveBtn.bottom <= innerHeight + 1 : false,
        fieldAboveDock: fr && dock ? fr.bottom <= dock.top + 1 : null,
      };
    });
    await shot(page, 'clinic-form-390-keyboard');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: 390, height: 844 });
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/town/clinic');
  const addWeight1280 = page.getByRole('button', { name: 'Add weight' }).first();
  if (await addWeight1280.count()) {
    await addWeight1280.click();
    await page.waitForTimeout(400);
    report.clinicForm['1280'] = await measure(page);
    await shot(page, 'clinic-form-1280');
    await page.keyboard.press('Escape');
  }

  for (const [name, path] of screens) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      if (name === 'garage') await openGarageVehicle(page);
      else await settle(page, path);
      await applyTextZoom(page);
      const m = await measure(page);
      const last = key === '390' ? await lastRowReachable(page) : null;
      report.zoom200[name][key] = { measure: { overflowX: m.overflowX, scrollWidth: m.scrollWidth, clientWidth: m.clientWidth, undersizedCount: m.undersizedCount, undersized: m.undersized.slice(0, 20), overlapCount: m.overlapCount, dock: m.dock, h1: m.h1 }, last };
      await page.evaluate(() => window.scrollTo(0, 0));
      await applyTextZoom(page);
      await shot(page, `${name}-${key}-zoom200`);
      await clearTextZoom(page);
      log('zoom', { name, key, overflow: m.overflowX, last: last?.reachable });
    }
  }

  report.keyboard.hub390 = {};
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub/');
  report.keyboard.hub390.skip = await firstTabSkip(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  report.keyboard.hub390.afterSkip = await page.evaluate(() => ({
    activeId: document.activeElement?.id || null,
    activeTag: document.activeElement?.tagName || null,
  }));
  report.keyboard.hub390.focus = await sampleFocus(page, 16);

  await page.setViewportSize({ width: 1280, height: 800 });
  await openGarageVehicle(page);
  await openReadingForm(page);
  report.keyboard.garage1280 = [];
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press('Tab');
    report.keyboard.garage1280.push(await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement)) return null;
      const style = getComputedStyle(el);
      return {
        id: el.id,
        tag: el.tagName,
        text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        outline: `${style.outlineWidth} ${style.outlineStyle}`,
        outlineColor: style.outlineColor,
        h: Math.round(el.getBoundingClientRect().height),
      };
    }));
  }
  await page.locator('#garage-reading-value').fill('1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  const motionCtx = await newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: 'reduce',
    motion: 'reduce',
  });
  const motionPage = await motionCtx.newPage();
  motionPage.on('pageerror', (e) => report.errors.push(`motion: ${e.message}`));
  await unlockIfNeeded(motionPage);
  report.reducedMotion.screens = {};
  for (const [name, path] of [['hub', '/hub/'], ['town', '/town'], ['pixels', '/pixels'], ['clinic', '/town/clinic']]) {
    await settle(motionPage, path);
    report.reducedMotion.screens[name] = await motionPage.evaluate(() => {
      const html = document.documentElement;
      const samples = [...document.querySelectorAll('button, a, .phone-dock, [role="dialog"], canvas, svg')].slice(0, 12).map((el) => {
        const s = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          transition: s.transitionDuration,
          animation: s.animationDuration,
          animationName: s.animationName,
        };
      });
      const moving = samples.filter((s) => {
        const td = s.transition.split(',').some((p) => parseFloat(p) > 0.01);
        const ad = s.animation.split(',').some((p) => parseFloat(p) > 0.01) && s.animationName !== 'none';
        return td || ad;
      });
      return {
        prefers: matchMedia('(prefers-reduced-motion: reduce)').matches,
        dataMotion: html.getAttribute('data-motion'),
        samples,
        moving,
      };
    });
    await shot(motionPage, `${name}-390-reduced-motion`);
  }
  await settle(motionPage, '/town/clinic');
  const addW = motionPage.getByRole('button', { name: 'Add weight' }).first();
  if (await addW.count()) {
    await addW.click();
    await motionPage.waitForTimeout(50);
    report.reducedMotion.dialogImmediate = await motionPage.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return { open: false };
      const s = getComputedStyle(dialog);
      return {
        open: true,
        opacity: s.opacity,
        transform: s.transform,
        transition: s.transitionDuration,
        animation: s.animationDuration,
      };
    });
    await shot(motionPage, 'clinic-dialog-reduced-motion');
    await motionPage.keyboard.press('Escape');
  }
  await motionCtx.close();

  const darkCtx = await newContext({
    viewport: { width: 1280, height: 800 },
    theme: 'dark',
    colorScheme: 'dark',
    hasTouch: true,
  });
  const darkPage = await darkCtx.newPage();
  darkPage.on('pageerror', (e) => report.errors.push(`dark: ${e.message}`));
  await unlockIfNeeded(darkPage);
  report.dark.screens = {};
  for (const [name, path] of screens) {
    report.dark.screens[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await darkPage.setViewportSize({ width: w, height: h });
      if (name === 'garage') await openGarageVehicle(darkPage);
      else await settle(darkPage, path);
      const m = await measure(darkPage);
      const skip = await firstTabSkip(darkPage);
      const focus = await sampleFocus(darkPage, 8);
      report.dark.screens[name][key] = {
        theme: m.theme,
        overflowX: m.overflowX,
        skip: skip.ok,
        undersizedCount: m.undersizedCount,
        undersized: m.undersized.slice(0, 12),
        focusFails: focus.filter((f) => !f.visibleOutline || !f.actionOutline).slice(0, 8),
        h1: m.h1,
      };
      await shot(darkPage, `${name}-${key}-dark`);
    }
  }
  await darkCtx.close();

  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/finance');
  await page.getByText('Net worth').first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  const beforeLock = await page.evaluate(() => document.body.innerText);
  report.lock.beforeHasPrivate = /\$|Net worth|4,200|4200/.test(beforeLock);
  report.lock.beforeSnippet = beforeLock.replace(/\s+/g, ' ').trim().slice(0, 300);
  await shot(page, 'finance-1280-before-lock');
  const lockBtn = page.getByRole('button', { name: 'Lock' }).first();
  report.lock.lockCount = await lockBtn.count();
  if (await lockBtn.count()) {
    await lockBtn.click();
    const samples = [];
    const t0 = Date.now();
    for (const wait of [0, 16, 50, 120, 250]) {
      const elapsed = Date.now() - t0;
      if (wait > elapsed) await page.waitForTimeout(wait - elapsed);
      samples.push(await page.evaluate((t) => {
        const text = document.body.innerText;
        return {
          t,
          figures: /\$\s*[\d,]+\.\d{2}|Net worth/.test(text),
          locked: /Vault locked|Unlock to open|Unlock/.test(text),
          snippet: text.replace(/\s+/g, ' ').trim().slice(0, 220),
        };
      }, Date.now() - t0));
    }
    report.lock.samples = samples;
    await shot(page, 'finance-1280-after-lock');
  }

  await settle(page, '/garage');
  report.lock.garageAfter = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 300);
  await shot(page, 'garage-1280-after-lock');

  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/settings');
  const settingsLock = page.getByRole('button', { name: /Lock/ }).first();
  report.lock.settingsLockCount = await settingsLock.count();
  await shot(page, 'settings-390-locked');

  await ctx.close();
} catch (err) {
  report.errors.push(String(err && err.stack ? err.stack : err));
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/rereview-strict-a11y.json`, JSON.stringify(report, null, 2));
  await browser.close();
  log('done', { errors: report.errors.length, finishedAt: report.finishedAt });
}
