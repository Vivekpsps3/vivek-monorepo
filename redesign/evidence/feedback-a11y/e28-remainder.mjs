import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString(), display: process.env.DISPLAY || '', errors: [] };
const save = () => writeFile(`${out}/e28-remainder.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/e28-${name}.png`, fullPage: false });

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function newContext(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  if (opts.theme) {
    await context.addInitScript((theme) => { try { localStorage.setItem('suite-theme', theme); } catch {} }, opts.theme);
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
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(500);
  return page.evaluate(() => ({
    htmlFont: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
    inline: document.documentElement.style.fontSize,
  }));
}

async function tabSequence(page, n = 8) {
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  const seq = [];
  for (let i = 0; i < n; i += 1) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(80);
    seq.push(await page.evaluate(() => {
      const el = document.activeElement;
      const r = el?.getBoundingClientRect();
      const s = el ? getComputedStyle(el) : null;
      return {
        tag: el?.tagName || '',
        className: String(el?.className || '').slice(0, 80),
        text: (el?.getAttribute('aria-label') || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        href: el?.getAttribute?.('href') || '',
        id: el?.id || '',
        outline: s ? `${s.outlineStyle} ${s.outlineWidth}` : '',
        visible: !!(r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight),
        box: r ? { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.y * 10) / 10 } : null,
      };
    }));
  }
  return seq;
}

async function skipDom(page) {
  return page.evaluate(() => {
    const skip = document.querySelector('.skip-link');
    if (!skip) return { found: false };
    const r = skip.getBoundingClientRect();
    const focusables = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden') return false;
        if (el.hasAttribute('disabled')) return false;
        return true;
      });
    return {
      found: true,
      text: (skip.textContent || '').trim(),
      href: skip.getAttribute('href'),
      tabIndex: skip.tabIndex,
      hidden: skip.getAttribute('aria-hidden'),
      box: { w: r.width, h: r.height, x: r.x, y: r.y },
      firstFocusable: focusables[0] ? {
        tag: focusables[0].tagName,
        className: String(focusables[0].className || '').slice(0, 80),
        text: (focusables[0].textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      } : null,
      skipIndex: focusables.indexOf(skip),
    };
  });
}

async function scrollAllToEnd(page) {
  await page.evaluate(() => {
    const nodes = [document.scrollingElement, document.documentElement, document.body, ...document.querySelectorAll('*')];
    for (const el of nodes) {
      if (!el) continue;
      const s = getComputedStyle(el);
      const oy = s.overflowY;
      if ((oy === 'auto' || oy === 'scroll' || el === document.scrollingElement || el === document.documentElement || el === document.body)
        && el.scrollHeight > el.clientHeight + 2) {
        el.scrollTop = el.scrollHeight;
      }
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page.waitForTimeout(400);
}

async function lastVsDock(page) {
  await scrollAllToEnd(page);
  return page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav, [role="navigation"]')].find((n) =>
      /Hub/.test(n.textContent || '') && /Sections/.test(n.textContent || ''),
    );
    const dockBox = dock ? dock.getBoundingClientRect() : null;
    const dockTop = dockBox && dockBox.height > 0 ? dockBox.top : innerHeight;
    const main = document.querySelector('#workspace-content, #main-content, main, #hub-main') || document.body;
    const candidates = [...main.querySelectorAll('a[href], button, input, select, textarea, [role="button"], p, h2, h3, li, td, summary')].filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.height > 8 && r.width > 8;
    });
    const visible = candidates.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight;
    });
    const lastVisible = visible.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    const lastAny = candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    const pack = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        name: (el.getAttribute('aria-label') || el.textContent || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 100),
        top: Math.round(r.top * 10) / 10,
        bottom: Math.round(r.bottom * 10) / 10,
        covered: r.bottom > dockTop + 1 && r.top < dockTop,
        fullyAboveDock: r.bottom <= dockTop + 1,
      };
    };
    const scrollers = [...document.querySelectorAll('*')].filter((el) => {
      const s = getComputedStyle(el);
      return (s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2;
    }).slice(0, 8).map((el) => ({
      tag: el.tagName,
      className: String(el.className || '').slice(0, 60),
      scrollTop: Math.round(el.scrollTop),
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    return {
      dockTop: Math.round(dockTop * 10) / 10,
      windowScrollY: Math.round(window.scrollY),
      docScrollHeight: document.documentElement.scrollHeight,
      lastVisible: pack(lastVisible),
      lastAny: pack(lastAny),
      scrollers,
      lastMainText: (main.innerText || '').trim().split('\n').filter(Boolean).slice(-5),
    };
  });
}

function wordBreaks(pageEvalResult) {
  return pageEvalResult;
}

try {
  const ctx = await newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  await unlock(page);

  // Skip link on private screens
  for (const [path, key, vp] of [
    ['/hub', 'hub390', { width: 390, height: 844 }],
    ['/hub', 'hub1280', { width: 1280, height: 800 }],
    ['/finance', 'finance390', { width: 390, height: 844 }],
    ['/finance', 'finance1280', { width: 1280, height: 800 }],
    ['/town', 'town390', { width: 390, height: 844 }],
    ['/pixels', 'pixels390', { width: 390, height: 844 }],
    ['/settings', 'settings1280', { width: 1280, height: 800 }],
  ]) {
    await page.setViewportSize(vp);
    await settle(page, path);
    report[`${key}SkipDom`] = await skipDom(page);
    report[`${key}Tabs`] = await tabSequence(page, 6);
    await shot(page, `${key}-first-tabs`);
  }

  // Last rows vs dock with inner scrollers
  await page.setViewportSize({ width: 390, height: 844 });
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
    await settle(page, path);
    report[`${key}Last`] = await lastVsDock(page);
    await shot(page, `${key}-390-bottom-remeasure`);
  }

  // Hub 200% week word boxes
  await settle(page, '/hub');
  report.hub390Text200 = await applyText200(page);
  report.hub390WeekGlyphs = await page.evaluate(() => {
    const days = [...document.querySelectorAll('.week-ruler .week-day')];
    return days.map((el) => {
      const span = el.querySelector('span:not(.soundings-cut)') || el;
      const text = span.textContent || '';
      const range = document.createRange();
      range.selectNodeContents(span);
      const rects = [...range.getClientRects()].map((r) => ({
        t: Math.round(r.top), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, textHint: text,
      }));
      // per-character lines
      const chars = [];
      for (let i = 0; i < text.length; i += 1) {
        const cr = document.createRange();
        cr.setStart(span.firstChild || span, Math.min(i, (span.firstChild?.textContent || text).length));
        try {
          if (span.firstChild && span.firstChild.nodeType === 3) {
            cr.setStart(span.firstChild, i);
            cr.setEnd(span.firstChild, i + 1);
          } else {
            continue;
          }
        } catch { continue; }
        const rr = cr.getBoundingClientRect();
        chars.push({ ch: text[i], top: Math.round(rr.top), left: Math.round(rr.left) });
      }
      const lines = {};
      for (const c of chars) {
        lines[c.top] = (lines[c.top] || '') + c.ch;
      }
      return { text: text.trim(), lineCount: Object.keys(lines).length, lines: Object.values(lines), chars };
    });
  });
  report.hub390Dock200 = await page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav, [role="navigation"]')].find((n) => /Hub/.test(n.textContent || '') && /Find/.test(n.textContent || ''));
    if (!dock) return null;
    const items = [...dock.querySelectorAll('a, button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').replace(/\s+/g, ' ').trim(), x: r.x, right: r.right, w: r.width, h: r.height, y: r.y };
    });
    const collisions = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i]; const b = items[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 1 && oy > 1) collisions.push({ a: a.text, b: b.text, ox: Math.round(ox * 10) / 10, oy: Math.round(oy * 10) / 10 });
      }
    }
    return { items, collisions };
  });
  await shot(page, 'hub-390-text200-remeasure');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // Town 390 200% districts + dock
  await settle(page, '/town');
  report.town390Text200 = await applyText200(page);
  report.town390Districts200 = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.districts button')];
    const items = buttons.map((btn) => {
      const r = btn.getBoundingClientRect();
      const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        text,
        x: Math.round(r.x * 10) / 10,
        y: Math.round(r.y * 10) / 10,
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        scrollW: btn.scrollWidth,
        clientW: btn.clientWidth,
        clipped: btn.scrollWidth > btn.clientWidth + 1,
        overflow: getComputedStyle(btn).overflow,
      };
    });
    const collisions = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i]; const b = items[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 1 && oy > 1) collisions.push({ a: a.text, b: b.text, ox: Math.round(ox * 10) / 10, oy: Math.round(oy * 10) / 10 });
      }
    }
    return { items, collisions };
  });
  report.town390Dock200 = await page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav, [role="navigation"]')].find((n) => /Hub/.test(n.textContent || '') && /Find/.test(n.textContent || ''));
    if (!dock) return null;
    const items = [...dock.querySelectorAll('a, button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').replace(/\s+/g, ' ').trim(), x: r.x, right: r.right, w: r.width };
    });
    const collisions = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const ox = Math.min(items[i].right, items[j].right) - Math.max(items[i].x, items[j].x);
        if (ox > 1) collisions.push({ a: items[i].text, b: items[j].text, ox: Math.round(ox * 10) / 10 });
      }
    }
    return { items, collisions };
  });
  await shot(page, 'town-390-text200-remeasure');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // Required marker placement
  await settle(page, '/town/clinic');
  report.requiredMarkers = await page.evaluate(() => {
    return [...document.querySelectorAll('.ui-field, ui-field')].slice(0, 8).map((field) => {
      const label = field.querySelector('label');
      const marker = field.querySelector('.ui-field__required');
      const input = field.querySelector('input, select, textarea');
      return {
        labelText: (label?.textContent || '').replace(/\s+/g, ' ').trim(),
        markerText: (marker?.textContent || '').trim(),
        markerOutsideLabel: !!(marker && label && !label.contains(marker)),
        markerAriaHidden: marker?.getAttribute('aria-hidden') || null,
        inputName: input?.getAttribute('aria-label') || label?.textContent || '',
        ariaRequired: input?.getAttribute('aria-required'),
      };
    });
  });

  // Clinic dialog Escape / focus return
  const add = page.getByRole('button', { name: /Add weight/i }).first();
  await add.click();
  await page.waitForTimeout(400);
  report.clinicDialogOpen = await page.locator('[role="dialog"]').count();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  report.clinicAfterEscape1 = await page.evaluate(() => ({
    dialog: !!document.querySelector('[role="dialog"]'),
    active: (document.activeElement?.tagName || '') + ':' + ((document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)),
  }));
  await shot(page, 'clinic-390-escape1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  report.clinicAfterEscape2 = await page.evaluate(() => ({
    dialog: !!document.querySelector('[role="dialog"]'),
    active: (document.activeElement?.tagName || '') + ':' + ((document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)),
  }));
  await shot(page, 'clinic-390-escape2');
  if (await page.locator('[role="dialog"]').count()) {
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.waitForTimeout(300);
    report.clinicAfterCancel = await page.evaluate(() => ({
      dialog: !!document.querySelector('[role="dialog"]'),
      active: (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
    }));
  }

  // Travel form: go directly to new trip, focus destination
  await settle(page, '/travel/trips/new');
  const dest = page.getByLabel(/Destination city/i).first();
  report.travelDestCount = await dest.count();
  if (await dest.count()) {
    await dest.click();
    await page.waitForTimeout(400);
    report.travelFormDock = await page.evaluate(() => {
      const navs = [...document.querySelectorAll('nav, [role="navigation"]')].map((n) => ({
        text: (n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120),
        labels: [...n.querySelectorAll('a, button')].map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean),
      }));
      const dialog = document.querySelector('[role="dialog"]');
      return {
        navs,
        dialog: !!dialog,
        dialogText: dialog ? (dialog.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '',
        active: (document.activeElement?.getAttribute('aria-label') || document.activeElement?.id || document.activeElement?.tagName),
      };
    });
    await shot(page, 'travel-390-form-remeasure');
  }

  // Media add manually
  await settle(page, '/media');
  const dockAdd = page.getByRole('button', { name: 'Add', exact: true }).last();
  if (await dockAdd.count()) {
    await dockAdd.click();
    await page.waitForTimeout(400);
    await shot(page, 'media-390-add-sheet');
    const manual = page.getByRole('button', { name: /manually/i }).or(page.getByRole('link', { name: /manually/i })).first();
    report.mediaManualCount = await manual.count();
    if (await manual.count()) {
      await manual.click();
      await page.waitForTimeout(600);
    }
  }
  const mediaField = page.locator('input:visible').first();
  if (await mediaField.count()) {
    await mediaField.click();
    await page.waitForTimeout(300);
  }
  report.mediaFormDock = await page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav, [role="navigation"]')].find((n) => /Cancel/.test(n.textContent || '') || (/Hub/.test(n.textContent || '') && /Sections/.test(n.textContent || '')));
    return {
      labels: dock ? [...dock.querySelectorAll('a, button')].map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean) : [],
      body: (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 240),
    };
  });
  await shot(page, 'media-390-form-remeasure');

  // Pixels year cell spacing at 1280
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/pixels');
  report.pixelsYear1280Spacing = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('button[id^="pixel-day-"]')];
    const boxes = cells.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
    });
    let minDx = Infinity; let minDy = Infinity;
    const byId = Object.fromEntries(boxes.map((b) => [b.id, b]));
    const jan1 = byId['pixel-day-2026-01-01'];
    const jan2 = byId['pixel-day-2026-01-02'];
    const feb1 = byId['pixel-day-2026-02-01'];
    return {
      sample: jan1 ? { w: Math.round(jan1.w * 10) / 10, h: Math.round(jan1.h * 10) / 10 } : null,
      dxJan: jan1 && jan2 ? Math.round((jan2.cx - jan1.cx) * 10) / 10 : null,
      dyJanFeb: jan1 && feb1 ? Math.round((feb1.cy - jan1.cy) * 10) / 10 : null,
      equivalentTable: !!document.querySelector('a, button') && [...document.querySelectorAll('a, button')].some((el) => /View as table/i.test(el.textContent || '')),
    };
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/pixels');
  report.pixelsYear390Spacing = await page.evaluate(() => {
    const a = document.querySelector('#pixel-day-2026-01-01');
    const b = document.querySelector('#pixel-day-2026-01-02');
    const c = document.querySelector('#pixel-day-2026-02-01');
    const ra = a?.getBoundingClientRect();
    const rb = b?.getBoundingClientRect();
    const rc = c?.getBoundingClientRect();
    return {
      sample: ra ? { w: Math.round(ra.width * 10) / 10, h: Math.round(ra.height * 10) / 10 } : null,
      dyDays: ra && rb ? Math.round(((rb.y + rb.height / 2) - (ra.y + ra.height / 2)) * 10) / 10 : null,
      dxMonths: ra && rc ? Math.round(((rc.x + rc.width / 2) - (ra.x + ra.width / 2)) * 10) / 10 : null,
      monthCells: document.querySelectorAll('.month-days button').length,
    };
  });

  // 320 sample
  await page.setViewportSize({ width: 320, height: 844 });
  await settle(page, '/hub');
  report.hub320 = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    scrollWidth: document.documentElement.scrollWidth,
    dock: [...document.querySelectorAll('nav a, nav button')].map((el) => (el.textContent || '').trim()).filter((t) => /Hub|Apps|Add|Find|Sections/.test(t)).slice(0, 8),
  }));
  await shot(page, 'hub-320');
  await settle(page, '/finance');
  report.finance320 = await page.evaluate(() => {
    const day = document.querySelector('button.month-plot__day');
    const r = day?.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      day: r ? { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 } : null,
    };
  });
  await shot(page, 'finance-320');

  // Landscape
  await page.setViewportSize({ width: 844, height: 390 });
  await settle(page, '/hub');
  report.hubLandscape = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    dockVisible: !![...document.querySelectorAll('nav')].find((n) => /Sections/.test(n.textContent || '')),
  }));
  await shot(page, 'hub-landscape');

  await ctx.close();

  // Dark skip remeasure
  const darkCtx = await newContext({ theme: 'dark', colorScheme: 'dark', viewport: { width: 1280, height: 800 } });
  const dark = await darkCtx.newPage();
  await unlock(dark);
  await settle(dark, '/hub');
  report.darkHubSkipDom = await skipDom(dark);
  report.darkHubTabs = await tabSequence(dark, 4);
  await shot(dark, 'hub-1280-dark-tabs');
  await darkCtx.close();

  report.finishedAt = new Date().toISOString();
  await save();
  console.log(JSON.stringify({ msg: 'done', errors: report.errors.length }));
} catch (err) {
  report.fatal = String(err && err.stack || err);
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
