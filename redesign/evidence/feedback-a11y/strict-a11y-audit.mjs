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
  login: {},
  screens: {},
  garageForm: {},
  clinicForm: {},
  zoom200: {},
  keyboard: {},
  reducedMotion: {},
  dark: {},
  lock: {},
  browserZoom: {},
  errors: [],
};

function log(msg, extra) {
  console.log(JSON.stringify({ msg, ...(extra || {}) }));
}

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
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(400);
  if (path.startsWith('/hub')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1800);
  } else if (path.startsWith('/finance') && !path.includes('/vault')) {
    await page.getByText(/Net worth|Unlock|Set up/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1600);
  } else if (path.startsWith('/garage')) {
    await page.locator('[data-garage-state], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1200);
  } else if (path.startsWith('/town/clinic')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1600);
  } else if (path.startsWith('/town')) {
    await page.getByText('Buildings').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1200);
  } else if (path.startsWith('/pixels')) {
    await page.locator('.year-grid, [role="grid"], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1200);
  } else if (path.startsWith('/settings')) {
    await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
  } else if (path.startsWith('/auth/login')) {
    await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(600);
  } else {
    await page.waitForTimeout(1000);
  }
}

async function unlockIfNeeded(page) {
  await settle(page, '/finance');
  const url = page.url();
  if (url.includes('/vault/setup')) {
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByLabel('Confirm passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Create vault' }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  } else if (url.includes('/vault/unlock') || /Vault locked|Unlock to open/i.test(await page.locator('body').innerText())) {
    const unlock = page.getByRole('link', { name: 'Unlock' }).first();
    if (await unlock.count()) await unlock.click();
    await page.getByLabel('Vault passphrase').waitFor({ timeout: 15000 });
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

const measureFn = () => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const overflowX = doc.scrollWidth > doc.clientWidth + 1 || document.body.scrollWidth > doc.clientWidth + 1;
  const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
  const skip = document.querySelector('.skip-link, a[href="#workspace-content"], a[href*="Skip"]');
  const skipInfo = skip ? {
    text: (skip.textContent || '').trim(),
    href: skip.getAttribute('href'),
    rect: (() => { const r = skip.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })(),
  } : null;

  const interactiveSel = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
  const nodes = [...document.querySelectorAll(interactiveSel)].filter((el) => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') return false;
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
      name,
      id: el.id || null,
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      inView: r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw,
    };
  });

  const undersized = targets.filter((t) => t.w + 0.5 < 44 || t.h + 0.5 < 44);
  const overlaps = [];
  const inViewTargets = targets.filter((t) => t.inView);
  for (let i = 0; i < inViewTargets.length; i += 1) {
    for (let j = i + 1; j < inViewTargets.length; j += 1) {
      const a = inViewTargets[i];
      const b = inViewTargets[j];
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
  const dockRect = dock ? dock.getBoundingClientRect() : null;
  const dockLabel = dock?.getAttribute('aria-label') || null;
  const dockText = dock ? dock.innerText.replace(/\s+/g, ' ').trim() : null;
  const editing = !!document.querySelector('.phone-dock.is-editing, .is-editing .phone-dock');

  const lastInteractive = [...targets].sort((a, b) => (b.y + b.h) - (a.y + a.h))[0] || null;
  const main = document.querySelector('#workspace-content, main');
  const lastMainText = main ? main.innerText.trim().split('\n').filter(Boolean).slice(-3) : [];

  return {
    url: location.href,
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim() || null,
    theme: document.documentElement.getAttribute('data-theme'),
    motion: document.documentElement.getAttribute('data-motion'),
    viewport,
    overflowX,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    skip: skipInfo,
    targetCount: targets.length,
    undersized: undersized.slice(0, 40),
    undersizedCount: undersized.length,
    overlaps: overlaps.slice(0, 20),
    overlapCount: overlaps.length,
    fields,
    unlabeledFields: fields.filter((f) => !f.labelled),
    dock: dockRect ? { label: dockLabel, text: dockText, y: Math.round(dockRect.y), h: Math.round(dockRect.height), editing } : null,
    lastInteractive,
    lastMainText,
    bodySnippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 400),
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
    return {
      tag: el.tagName.toLowerCase(),
      className: el.className,
      text: (el.textContent || '').trim().slice(0, 80),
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

async function sampleFocus(page, count = 12) {
  const samples = [];
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && active !== document.body) active.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press('Tab');
    const sample = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || el === document.body) return null;
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const width = parseFloat(style.outlineWidth) || 0;
      const visibleOutline = style.outlineStyle !== 'none' && width >= 1.5;
      return {
        tag: el.tagName.toLowerCase(),
        name: (el.getAttribute('aria-label') || el.textContent || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
        outlineColor: style.outlineColor,
        outlineOffset: style.outlineOffset,
        boxShadow: style.boxShadow,
        visibleOutline,
        inView: r.bottom > 0 && r.top < innerHeight,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      };
    });
    if (sample) samples.push(sample);
  }
  return samples;
}

async function lastRowReachable(page) {
  return page.evaluate(async () => {
    const scroller = document.scrollingElement || document.documentElement;
    scroller.scrollTop = scroller.scrollHeight;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const dock = document.querySelector('.phone-dock');
    const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
    const main = document.querySelector('#workspace-content, main') || document.body;
    const candidates = [...main.querySelectorAll('a[href], button, input, select, textarea, [role="button"], li, p, h2, h3')].filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.width > 0;
    });
    const last = candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (!last) return { ok: false, reason: 'no last element' };
    const r = last.getBoundingClientRect();
    return {
      name: (last.getAttribute('aria-label') || last.textContent || last.tagName).replace(/\s+/g, ' ').trim().slice(0, 80),
      bottom: Math.round(r.bottom),
      top: Math.round(r.top),
      dockTop: Math.round(dockTop),
      covered: r.bottom > dockTop - 1 && r.top < innerHeight,
      fullyAboveDock: r.bottom <= dockTop + 1,
      visible: r.bottom > 0 && r.top < dockTop,
    };
  });
}

async function applyTextZoom(page) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.waitForTimeout(300);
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
  // Browser zoom / viewport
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
    const err = document.querySelector('#login-error');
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
      linked: fields.some((f) => f.invalid === 'true' && (f.describedBy || '').includes('login-error')),
    };
  });
  await shot(loginPage, 'login-390-errors');
  await loginPage.setViewportSize({ width: 1280, height: 800 });
  await settle(loginPage, '/auth/login');
  report.login['1280'] = await measure(loginPage);
  report.login['1280-skip'] = await firstTabSkip(loginPage);
  report.login['1280-focus'] = await sampleFocus(loginPage, 8);
  await shot(loginPage, 'login-1280');
  await applyTextZoom(loginPage);
  report.login['390-zoom'] = null;
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await applyTextZoom(loginPage);
  report.login['390-zoom'] = await measure(loginPage);
  await shot(loginPage, 'login-390-zoom200');
  await loginCtx.close();

  // Authenticated light pass
  const ctx = await newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(`app: ${e.message}`));
  await unlockIfNeeded(page);

  for (const [name, path] of screens) {
    report.screens[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page, path);
      const m = await measure(page);
      const skip = await firstTabSkip(page);
      const focus = await sampleFocus(page, 10);
      const last = w === 390 ? await lastRowReachable(page) : null;
      report.screens[name][key] = { measure: m, skip, focus, last };
      await shot(page, `${name}-${key}`);
      log('screen', { name, key, overflow: m.overflowX, undersized: m.undersizedCount, skip: skip.text, last });
    }
  }

  // Garage reading form at 390 and 1280
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/garage');
    const vehicle = page.locator('a[href*="/garage"], button, a').filter({ hasText: /wagon|vehicle|Harbor|Synthetic/i }).first();
    if (await page.locator('[data-garage-state="ready"]').count()) {
      const open = page.getByRole('link', { name: /Open|Synthetic|wagon|Harbor/i }).first();
      if (await open.count()) await open.click().catch(() => {});
      await page.waitForTimeout(800);
    }
    const add = page.getByRole('button', { name: /Update reading|Add reading/ }).first();
    if (await add.count()) {
      await add.click();
      await page.locator('#garage-reading-value').waitFor({ timeout: 10000 });
      await page.locator('#garage-reading-value').focus();
      await page.waitForTimeout(400);
    }
    const form = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock');
      const field = document.querySelector('#garage-reading-value');
      const cancel = [...document.querySelectorAll('button')].find((b) => /cancel/i.test(b.textContent || ''));
      const save = [...document.querySelectorAll('button')].find((b) => /save reading/i.test(b.textContent || ''));
      const fr = field?.getBoundingClientRect();
      const cr = cancel?.getBoundingClientRect();
      const sr = save?.getBoundingClientRect();
      const dr = dock?.getBoundingClientRect();
      const overlap = (a, b) => a && b && !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right);
      return {
        url: location.href,
        dockLabel: dock?.getAttribute('aria-label') || null,
        dockText: dock?.innerText.replace(/\s+/g, ' ').trim() || null,
        editing: !!document.querySelector('.phone-dock.is-editing, app-private-layout.is-editing, .is-editing'),
        field: fr ? { x: fr.x, y: fr.y, w: fr.width, h: fr.height, bottom: fr.bottom } : null,
        cancel: cr ? { x: cr.x, y: cr.y, w: cr.width, h: cr.height } : null,
        save: sr ? { x: sr.x, y: sr.y, w: sr.width, h: sr.height } : null,
        dock: dr ? { y: dr.y, h: dr.height, top: dr.top } : null,
        fieldCoveredByDock: !!(fr && dr && overlap(fr, dr)),
        fieldCoveredByActions: !!(fr && ((cr && overlap(fr, cr)) || (sr && overlap(fr, sr)))),
        labels: [...document.querySelectorAll('.garage-form--reading label, .garage-form--reading .ui-field__label')].map((l) => l.textContent.trim()),
      };
    });
    report.garageForm[key] = form;
    await shot(page, `garage-form-${key}`);
    log('garage-form', { key, form });

    // keyboard inset simulation: shrink height
    if (key === '390') {
      await page.setViewportSize({ width: 390, height: 420 });
      await page.locator('#garage-reading-value').focus();
      await page.waitForTimeout(300);
      report.garageForm['390-keyboard'] = await page.evaluate(() => {
        const field = document.querySelector('#garage-reading-value')?.getBoundingClientRect();
        const dock = document.querySelector('.phone-dock')?.getBoundingClientRect();
        const cancel = [...document.querySelectorAll('button, .phone-dock button')].find((b) => /cancel/i.test(b.textContent || ''))?.getBoundingClientRect();
        const save = [...document.querySelectorAll('button')].find((b) => /save reading/i.test(b.textContent || ''))?.getBoundingClientRect();
        return {
          innerHeight: innerHeight,
          field: field ? { top: field.top, bottom: field.bottom, visible: field.top >= 0 && field.bottom <= innerHeight } : null,
          dock: dock ? { top: dock.top, bottom: dock.bottom } : null,
          cancelVisible: cancel ? cancel.top >= 0 && cancel.bottom <= innerHeight + 1 : false,
          saveVisible: save ? save.top >= 0 && save.bottom <= innerHeight + 1 : false,
          fieldAboveDock: field && dock ? field.bottom <= dock.top + 1 : null,
        };
      });
      await shot(page, 'garage-form-390-keyboard');
      await page.setViewportSize({ width: 390, height: 844 });
    }

    // empty submit errors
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
        linked: !!(value && value.getAttribute('aria-invalid') === 'true' && value.getAttribute('aria-describedby')),
      };
    });
    await shot(page, `garage-form-${key}-errors`);
    const cancelBtn = page.getByRole('button', { name: 'Cancel' }).first();
    if (await cancelBtn.count()) await cancelBtn.click().catch(() => {});
  }

  // Clinic add weight form
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/town/clinic');
  const addWeight = page.getByRole('button', { name: 'Add weight' }).first();
  if (await addWeight.count()) {
    await addWeight.click();
    await page.waitForTimeout(600);
    report.clinicForm['390'] = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"], dialog[open], .ui-dialog');
      const fields = [...document.querySelectorAll('input, select, textarea')].filter((el) => el.offsetParent).map((el) => ({
        id: el.id,
        labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.id && document.querySelector(`label[for="${el.id}"]`))),
      }));
      const dock = document.querySelector('.phone-dock');
      return {
        dialog: !!dialog,
        fields,
        unlabeled: fields.filter((f) => !f.labelled),
        dockLabel: dock?.getAttribute('aria-label') || null,
        dockText: dock?.innerText.replace(/\s+/g, ' ').trim() || null,
        editing: !!document.querySelector('.phone-dock.is-editing'),
      };
    });
    await shot(page, 'clinic-form-390');
    const save = page.getByRole('button', { name: /Save|Add weight|Record/i }).last();
    if (await save.count()) await save.click().catch(() => {});
    await page.waitForTimeout(400);
    report.clinicForm['390-errors'] = await page.evaluate(() => {
      const invalid = [...document.querySelectorAll('[aria-invalid="true"]')].map((el) => ({
        id: el.id,
        describedBy: el.getAttribute('aria-describedby'),
      }));
      const alerts = [...document.querySelectorAll('[role="alert"], .ui-field__error, .form-error')].map((e) => e.textContent.trim());
      return { invalid, alerts };
    });
    await shot(page, 'clinic-form-390-errors');
    await page.keyboard.press('Escape');
  } else {
    report.clinicForm['390'] = { missingAddWeight: true, body: (await page.locator('body').innerText()).slice(0, 300) };
  }

  // 200% text zoom on all screens at 390 and 1280
  for (const [name, path] of [...screens, ['login', '/auth/login']]) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      if (name === 'login') {
        // login already partly done; still measure authenticated? login is unauthenticated. skip here.
        continue;
      }
      await page.setViewportSize({ width: w, height: h });
      await settle(page, path);
      await applyTextZoom(page);
      const m = await measure(page);
      const last = w === 390 ? await lastRowReachable(page) : null;
      report.zoom200[name][key] = { overflowX: m.overflowX, scrollWidth: m.scrollWidth, clientWidth: m.clientWidth, undersizedCount: m.undersizedCount, last, h1: m.h1 };
      await shot(page, `${name}-${key}-zoom200`);
    }
  }

  // Keyboard-only garage form at 1280
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/garage');
  const addReading = page.getByRole('button', { name: /Update reading|Add reading/ }).first();
  if (await addReading.count()) {
    await addReading.focus();
    await page.keyboard.press('Enter');
    await page.locator('#garage-reading-date').waitFor({ timeout: 8000 }).catch(() => {});
    const order = [];
    for (let i = 0; i < 10; i += 1) {
      const cur = await page.evaluate(() => {
        const el = document.activeElement;
        return el ? { id: el.id, tag: el.tagName, text: (el.textContent || '').trim().slice(0, 40) } : null;
      });
      order.push(cur);
      await page.keyboard.press('Tab');
    }
    report.keyboard.garage1280 = order;
    await shot(page, 'garage-keyboard-1280');
  }

  // Lock synchronous cut at 1280
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/finance');
  const beforeLock = await page.locator('body').innerText();
  const lockBtn = page.getByRole('button', { name: 'Lock' }).first();
  if (await lockBtn.count()) {
    const t0 = Date.now();
    await lockBtn.click();
    const cut = await page.evaluate(async () => {
      const start = performance.now();
      const samples = [];
      for (let i = 0; i < 8; i += 1) {
        samples.push({
          t: Math.round(performance.now() - start),
          dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
          overlays: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit, .ui-overlay-motion.ui-overlay-exit').length,
          textHasNet: /Net worth|\$4,200/.test(document.body.innerText),
          locked: /locked|Unlock/i.test(document.body.innerText),
        });
        await new Promise((r) => requestAnimationFrame(r));
      }
      return samples;
    });
    report.lock = {
      elapsedMs: Date.now() - t0,
      beforeHasPrivate: /Net worth|\$4,200|4200/.test(beforeLock),
      samples: cut,
      afterText: (await page.locator('body').innerText()).slice(0, 300),
    };
    await shot(page, 'lock-cut-1280');
  } else {
    report.lock = { missingLock: true, body: beforeLock.slice(0, 200) };
  }

  await ctx.close();

  // Dark theme pass
  const darkCtx = await newContext({ viewport: { width: 390, height: 844 }, theme: 'dark', colorScheme: 'dark', hasTouch: true });
  const darkPage = await darkCtx.newPage();
  await unlockIfNeeded(darkPage);
  for (const [name, path] of screens) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await darkPage.setViewportSize({ width: w, height: h });
      await settle(darkPage, path);
      const m = await measure(darkPage);
      const skip = await firstTabSkip(darkPage);
      const focus = await sampleFocus(darkPage, 6);
      report.dark[name][key] = {
        theme: m.theme,
        overflowX: m.overflowX,
        undersizedCount: m.undersizedCount,
        unlabeledFields: m.unlabeledFields,
        skip,
        focusMissing: focus.filter((f) => !f.visibleOutline).map((f) => f.name),
        dock: m.dock,
      };
      await shot(darkPage, `${name}-${key}-dark`);
    }
  }
  await darkCtx.close();

  // Reduced motion
  const motionCtx = await newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true });
  const motionPage = await motionCtx.newPage();
  await unlockIfNeeded(motionPage);
  await settle(motionPage, '/hub/');
  report.reducedMotion.hub390 = await motionPage.evaluate(() => {
    const animated = [...document.querySelectorAll('*')].slice(0, 400).map((el) => {
      const s = getComputedStyle(el);
      return {
        anim: s.animationName,
        dur: s.animationDuration,
        trans: s.transitionDuration,
        transform: s.transform,
      };
    }).filter((x) => (x.anim && x.anim !== 'none' && x.dur !== '0s') || (x.trans && x.trans !== '0s' && x.transform && x.transform !== 'none'));
    return {
      prefers: matchMedia('(prefers-reduced-motion: reduce)').matches,
      dataMotion: document.documentElement.getAttribute('data-motion'),
      moving: animated.slice(0, 20),
      movingCount: animated.length,
    };
  });
  await motionPage.getByRole('button', { name: 'Apps' }).click().catch(() => {});
  await motionPage.waitForTimeout(50);
  report.reducedMotion.appsSheet = await motionPage.evaluate(() => {
    const sheet = document.querySelector('.app-switcher__menu, .phone-add, [role="dialog"]');
    if (!sheet) return { open: false };
    const s = getComputedStyle(sheet);
    const r = sheet.getBoundingClientRect();
    return {
      open: true,
      animationName: s.animationName,
      animationDuration: s.animationDuration,
      transitionDuration: s.transitionDuration,
      transform: s.transform,
      top: r.top,
    };
  });
  await shot(motionPage, 'hub-390-reduced-motion-apps');
  await motionPage.keyboard.press('Escape');

  await motionPage.setViewportSize({ width: 1280, height: 800 });
  await settle(motionPage, '/finance');
  const search = motionPage.getByRole('button', { name: 'Search' }).first();
  if (await search.count()) {
    await search.click();
    await motionPage.waitForTimeout(40);
    report.reducedMotion.search1280 = await motionPage.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"], .suite-search, ui-dialog');
      if (!dialog) return { open: false };
      const surface = dialog.querySelector('.ui-overlay-motion, .ui-dialog, [class*="dialog"]') || dialog;
      const s = getComputedStyle(surface);
      return {
        open: true,
        animationName: s.animationName,
        animationDuration: s.animationDuration,
        transitionDuration: s.transitionDuration,
        transform: s.transform,
      };
    });
    await shot(motionPage, 'search-1280-reduced-motion');
  }

  // lock under reduced motion
  await settle(motionPage, '/finance');
  const lock2 = motionPage.getByRole('button', { name: 'Lock' }).first();
  if (await lock2.count()) {
    await lock2.click();
    report.reducedMotion.lock = await motionPage.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(r));
      return {
        dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
        exiting: document.querySelectorAll('.ui-overlay-exit, .ui-sheet-exit').length,
        locked: /locked|Unlock/i.test(document.body.innerText),
      };
    });
  }
  await motionCtx.close();
} catch (error) {
  report.errors.push(String(error?.stack || error));
  console.error(error);
}

report.finishedAt = new Date().toISOString();
await writeFile(`${out}/strict-a11y-audit.json`, JSON.stringify(report, null, 2));
console.log('WROTE', `${out}/strict-a11y-audit.json`);
await browser.close();
