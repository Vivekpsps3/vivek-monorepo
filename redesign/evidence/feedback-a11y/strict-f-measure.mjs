import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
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
  softwareKeyboard: 'unproven: DISPLAY is empty',
  textZoomMethod: TEXT_ZOOM_METHOD,
  errors: [],
};

const save = () => writeFile(`${out}/strict-f-measure.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/strict-f-${name}.png`, fullPage: false });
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
  return context;
}

async function clickInner(locator) {
  const inner = locator.locator('button, a').first();
  if (await inner.count()) {
    await inner.click();
    return 'inner';
  }
  await locator.click();
  return 'host';
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    const unlockBtn = page.locator('ui-button').filter({ hasText: /^Unlock$/ }).first();
    if (await unlockBtn.count()) await clickInner(unlockBtn);
    else await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
  await page.getByText('Net worth').first().waitFor({ timeout: 25000 }).catch(() => {});
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('h1, h2').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1500);
}

async function applyText200(page) {
  const before = await page.evaluate(() => ({
    htmlFont: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
    zoom: document.documentElement.style.zoom || '',
  }));
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({
    htmlFont: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
    inline: document.documentElement.style.fontSize,
    zoom: document.documentElement.style.zoom || '',
    devicePixelRatio: window.devicePixelRatio,
  }));
  return { method: TEXT_ZOOM_METHOD, before, after };
}

async function sessionCheck() {
  const res = await fetch(api + '/api/auth/me', {
    headers: { cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

function boxPack(el) {
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return {
    w: Math.round(r.width * 10) / 10,
    h: Math.round(r.height * 10) / 10,
    x: Math.round(r.x * 10) / 10,
    y: Math.round(r.y * 10) / 10,
    right: Math.round(r.right * 10) / 10,
    bottom: Math.round(r.bottom * 10) / 10,
    minWidth: s.minWidth,
    minHeight: s.minHeight,
    overflow: s.overflow,
    overflowX: s.overflowX,
    whiteSpace: s.whiteSpace,
    fontSize: s.fontSize,
    text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100),
    tag: el.tagName.toLowerCase(),
    id: el.id || '',
    className: String(el.className || '').slice(0, 90),
    name: el.getAttribute('aria-label') || '',
  };
}

async function skipAndTabs(page, n = 10) {
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  const seq = [];
  for (let i = 0; i < n; i += 1) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(90);
    seq.push(await page.evaluate(() => {
      const el = document.activeElement;
      const r = el?.getBoundingClientRect();
      const s = el ? getComputedStyle(el) : null;
      const labelled = el?.getAttribute?.('aria-labelledby');
      let name = el?.getAttribute?.('aria-label') || '';
      if (!name && labelled) {
        name = labelled.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
      }
      if (!name && el?.id) {
        const lab = document.querySelector(`label[for="${el.id}"]`);
        if (lab) name = (lab.textContent || '').trim();
      }
      if (!name) name = (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        tag: el?.tagName || '',
        className: String(el?.className || '').slice(0, 90),
        id: el?.id || '',
        name: name.slice(0, 90),
        href: el?.getAttribute?.('href') || '',
        outline: s ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : '',
        outlineOffset: s?.outlineOffset || '',
        boxShadow: s?.boxShadow || '',
        visible: !!(r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight),
        box: r ? { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10 } : null,
      };
    }));
  }
  return seq;
}

async function pageOverflow(page) {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    htmlFont: getComputedStyle(document.documentElement).fontSize,
  }));
}

async function targetScan(page, opts = {}) {
  return page.evaluate((opts) => {
    const skipYearOrientation = !!opts.skipYearOrientation;
    const nodes = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="option"], [role="gridcell"], [role="tab"], [role="switch"], summary')];
    const vis = [];
    for (const el of nodes) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
      if (el.closest('[hidden], [aria-hidden="true"]')) continue;
      if (el.matches('.skip-link') && (el.getBoundingClientRect().bottom < 0 || el.getBoundingClientRect().top < -20)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const yearCell = el.matches('.year-grid button.pixel, .year-grid .pixel[data-day]');
      if (skipYearOrientation && yearCell) continue;
      vis.push({
        tag: el.tagName.toLowerCase(),
        id: el.id || '',
        className: String(el.className || '').slice(0, 80),
        name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        x: Math.round(r.x * 10) / 10,
        y: Math.round(r.y * 10) / 10,
        under44: r.width + 0.05 < 44 || r.height + 0.05 < 44,
        yearCell,
      });
    }
    const undersized = vis.filter((v) => v.under44);
    const overlaps = [];
    for (let i = 0; i < vis.length; i += 1) {
      for (let j = i + 1; j < vis.length; j += 1) {
        const a = vis[i];
        const b = vis[j];
        const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        if (ix > 1 && iy > 1) {
          overlaps.push({ a: a.name || a.className, b: b.name || b.className, ix: Math.round(ix * 10) / 10, iy: Math.round(iy * 10) / 10 });
        }
      }
    }
    return {
      count: vis.length,
      undersizedCount: undersized.length,
      undersized: undersized.slice(0, 40),
      overlapCount: overlaps.length,
      overlaps: overlaps.slice(0, 20),
    };
  }, opts);
}

async function nameScan(page) {
  return page.evaluate(() => {
    function accName(el) {
      const aria = el.getAttribute('aria-label');
      if (aria && aria.trim()) return aria.trim();
      const labelled = el.getAttribute('aria-labelledby');
      if (labelled) {
        const t = labelled.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
        if (t) return t;
      }
      if (el.id) {
        const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lab) return (lab.textContent || '').replace(/\s+/g, ' ').trim();
      }
      const wrap = el.closest('label');
      if (wrap) return (wrap.textContent || '').replace(/\s+/g, ' ').trim();
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) return text;
      const title = el.getAttribute('title');
      if (title) return title;
      const img = el.querySelector('img[alt]');
      if (img?.getAttribute('alt')) return img.getAttribute('alt');
      return '';
    }
    const nodes = [...document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"]')];
    const unnamed = [];
    const named = [];
    for (const el of nodes) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const name = accName(el);
      const row = {
        tag: el.tagName.toLowerCase(),
        id: el.id || '',
        className: String(el.className || '').slice(0, 70),
        name: name.slice(0, 90),
        placeholder: el.getAttribute('placeholder') || '',
      };
      if (!name) unnamed.push(row);
      else named.push(row);
    }
    return { namedCount: named.length, unnamedCount: unnamed.length, unnamed: unnamed.slice(0, 30), sample: named.slice(0, 12) };
  });
}

async function dockMeasure(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('nav.phone-dock[aria-label="Phone"]');
    const editing = document.querySelector('nav.phone-dock[aria-label="Editing"]');
    const packNav = (nav) => {
      if (!nav) return null;
      const s = getComputedStyle(nav);
      const r = nav.getBoundingClientRect();
      const items = [...nav.querySelectorAll('a, button')].map((el) => {
        const ir = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const tr = range.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
          w: Math.round(ir.width * 10) / 10,
          h: Math.round(ir.height * 10) / 10,
          x: Math.round(ir.x * 10) / 10,
          right: Math.round(ir.right * 10) / 10,
          y: Math.round(ir.y * 10) / 10,
          textW: Math.round(tr.width * 10) / 10,
          textX: Math.round(tr.x * 10) / 10,
          textRight: Math.round(tr.right * 10) / 10,
          overflow: cs.overflow,
          whiteSpace: cs.whiteSpace,
          fontSize: cs.fontSize,
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
          textOverflowsControl: tr.left < ir.left - 0.5 || tr.right > ir.right + 0.5 || el.scrollWidth > el.clientWidth + 1,
        };
      });
      const collisions = [];
      for (let i = 0; i < items.length; i += 1) {
        for (let j = i + 1; j < items.length; j += 1) {
          const a = items[i];
          const b = items[j];
          const textOverlap = Math.max(0, Math.min(a.textRight, b.textRight) - Math.max(a.textX, b.textX));
          const boxOverlap = Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x));
          if (textOverlap > 1) collisions.push({ a: a.text, b: b.text, textOverlap: Math.round(textOverlap * 10) / 10 });
          if (boxOverlap > 1) collisions.push({ a: a.text, b: b.text, boxOverlap: Math.round(boxOverlap * 10) / 10 });
        }
      }
      return {
        display: s.display,
        visibility: s.visibility,
        labels: items.map((i) => i.text),
        items,
        collisions,
        box: { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.y * 10) / 10, top: Math.round(r.top * 10) / 10 },
        visible: s.display !== 'none' && s.visibility !== 'hidden' && r.height > 0,
      };
    };
    return { phone: packNav(dock), editing: packNav(editing) };
  });
}

async function weekGlyphs(page) {
  return page.evaluate(() => {
    const days = [...document.querySelectorAll('.week-ruler .week-day')];
    return days.map((el) => {
      const r = el.getBoundingClientRect();
      const num = el.querySelector('.week-day__num');
      const dow = el.querySelector('.week-day__dow');
      const parts = [num, dow].filter(Boolean);
      const partInfo = parts.map((span) => {
        const text = span.textContent || '';
        const chars = [];
        if (span.firstChild && span.firstChild.nodeType === 3) {
          for (let i = 0; i < text.length; i += 1) {
            const cr = document.createRange();
            cr.setStart(span.firstChild, i);
            cr.setEnd(span.firstChild, i + 1);
            const rr = cr.getBoundingClientRect();
            chars.push({ ch: text[i], top: Math.round(rr.top), left: Math.round(rr.left * 10) / 10, w: Math.round(rr.width * 10) / 10 });
          }
        }
        const lines = {};
        for (const c of chars) lines[c.top] = (lines[c.top] || '') + c.ch;
        const sr = span.getBoundingClientRect();
        return {
          text,
          lineCount: Object.keys(lines).length,
          lines: Object.values(lines),
          box: { w: Math.round(sr.width * 10) / 10, h: Math.round(sr.height * 10) / 10, x: Math.round(sr.x * 10) / 10, right: Math.round(sr.right * 10) / 10 },
          scrollW: span.scrollWidth,
          clientW: span.clientWidth,
        };
      });
      const whole = document.createRange();
      whole.selectNodeContents(el);
      const wr = whole.getBoundingClientRect();
      return {
        aria: el.getAttribute('aria-label'),
        text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
        box: { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x * 10) / 10, right: Math.round(r.right * 10) / 10 },
        textBox: { w: Math.round(wr.width * 10) / 10, x: Math.round(wr.x * 10) / 10, right: Math.round(wr.right * 10) / 10 },
        textOverflows: wr.left < r.left - 0.5 || wr.right > r.right + 0.5,
        parts: partInfo,
        fractured: partInfo.some((p) => p.lineCount > 1 || (p.lines.join('') !== p.text && p.lineCount > 1)),
      };
    });
  });
}

async function townDistricts(page) {
  return page.evaluate(() => {
    const group = document.querySelector('[aria-label="Town districts"]');
    if (!group) return { found: false };
    const buttons = [...group.querySelectorAll('ui-button button, ui-button a, button, a')].filter((el, idx, arr) => arr.indexOf(el) === idx);
    const items = buttons.map((el) => {
      const r = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const tr = range.getBoundingClientRect();
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      const chars = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const t = node.textContent || '';
        for (let i = 0; i < t.length; i += 1) {
          const cr = document.createRange();
          cr.setStart(node, i);
          cr.setEnd(node, i + 1);
          const rr = cr.getBoundingClientRect();
          if (rr.width || rr.height) chars.push({ ch: t[i], top: Math.round(rr.top), left: Math.round(rr.left * 10) / 10 });
        }
      }
      const lines = {};
      for (const c of chars) lines[c.top] = (lines[c.top] || '') + c.ch;
      return {
        text,
        name: el.getAttribute('aria-label') || text,
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        x: Math.round(r.x * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        y: Math.round(r.y * 10) / 10,
        textW: Math.round(tr.width * 10) / 10,
        textX: Math.round(tr.x * 10) / 10,
        textRight: Math.round(tr.right * 10) / 10,
        scrollW: el.scrollWidth,
        clientW: el.clientWidth,
        overflow: getComputedStyle(el).overflow,
        whiteSpace: getComputedStyle(el).whiteSpace,
        clipped: el.scrollWidth > el.clientWidth + 1 || tr.left < r.left - 0.5 || tr.right > r.right + 0.5,
        lineCount: Object.keys(lines).length,
        lines: Object.values(lines),
      };
    });
    const collisions = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i];
        const b = items[j];
        const textOverlapX = Math.max(0, Math.min(a.textRight, b.textRight) - Math.max(a.textX, b.textX));
        const textOverlapY = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        if (textOverlapX > 1 && textOverlapY > 1 && (a.clipped || b.clipped || a.textRight > a.right + 0.5 || b.textX < b.x - 0.5)) {
          collisions.push({ a: a.text, b: b.text, textOverlapX: Math.round(textOverlapX * 10) / 10 });
        }
      }
    }
    return { found: true, items, collisions };
  });
}

async function pixelsYear(page) {
  return page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.year-grid button.pixel')];
    const sample = document.querySelector('#pixel-day-2026-01-01') || buttons[0];
    const boxes = buttons.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, w: r.width, h: r.height, x: r.x, y: r.y };
    });
    const minW = boxes.length ? Math.min(...boxes.map((b) => b.w)) : null;
    const minH = boxes.length ? Math.min(...boxes.map((b) => b.h)) : null;
    const maxW = boxes.length ? Math.max(...boxes.map((b) => b.w)) : null;
    const maxH = boxes.length ? Math.max(...boxes.map((b) => b.h)) : null;
    const under = boxes.filter((b) => b.w + 0.05 < 44 || b.h + 0.05 < 44);
    const scroller = document.querySelector('.year-scroll');
    const frame = document.querySelector('.year-frame');
    const sr = scroller?.getBoundingClientRect();
    const monthBtns = [...document.querySelectorAll('.month-days button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label'), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    });
    const first = sample ? sample.getBoundingClientRect() : null;
    let spacing = null;
    const jan1 = document.querySelector('#pixel-day-2026-01-01');
    const jan2 = document.querySelector('#pixel-day-2026-01-02');
    const feb1 = document.querySelector('#pixel-day-2026-02-01');
    if (jan1 && jan2) {
      const a = jan1.getBoundingClientRect();
      const b = jan2.getBoundingClientRect();
      spacing = { dx: Math.round((b.x - a.x) * 10) / 10, gapX: Math.round((b.x - a.right) * 10) / 10 };
    }
    if (jan1 && feb1 && spacing) {
      const a = jan1.getBoundingClientRect();
      const b = feb1.getBoundingClientRect();
      spacing.dy = Math.round((b.y - a.y) * 10) / 10;
      spacing.gapY = Math.round((b.y - a.bottom) * 10) / 10;
    }
    return {
      count: buttons.length,
      sample: sample ? {
        id: sample.id,
        name: sample.getAttribute('aria-label'),
        w: first ? Math.round(first.width * 10) / 10 : null,
        h: first ? Math.round(first.height * 10) / 10 : null,
        x: first ? Math.round(first.x * 10) / 10 : null,
        y: first ? Math.round(first.y * 10) / 10 : null,
      } : null,
      min: minW == null ? null : { w: Math.round(minW * 10) / 10, h: Math.round(minH * 10) / 10 },
      max: maxW == null ? null : { w: Math.round(maxW * 10) / 10, h: Math.round(maxH * 10) / 10 },
      under44: under.length,
      underSample: under.slice(0, 5).map((b) => ({ id: b.id, w: Math.round(b.w * 10) / 10, h: Math.round(b.h * 10) / 10 })),
      spacing,
      scroller: scroller ? {
        clientW: scroller.clientWidth,
        clientH: scroller.clientHeight,
        scrollW: scroller.scrollWidth,
        scrollH: scroller.scrollHeight,
        overflowX: getComputedStyle(scroller).overflowX,
        overflowY: getComputedStyle(scroller).overflowY,
        maxWidth: scroller.style.maxWidth || '',
        box: sr ? { w: Math.round(sr.width * 10) / 10, h: Math.round(sr.height * 10) / 10 } : null,
      } : null,
      frameOverflow: frame ? getComputedStyle(frame).overflow : null,
      monthCells: {
        count: monthBtns.length,
        min: monthBtns.length ? {
          w: Math.min(...monthBtns.map((b) => b.w)),
          h: Math.min(...monthBtns.map((b) => b.h)),
        } : null,
        under44: monthBtns.filter((b) => b.w < 44 || b.h < 44).length,
      },
    };
  });
}

async function financeDays(page) {
  return page.evaluate(() => {
    const days = [...document.querySelectorAll('button.month-plot__day')];
    const boxes = days.map((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        name: el.getAttribute('aria-label'),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        x: Math.round(r.x * 10) / 10,
        minWidth: s.minWidth,
        minHeight: s.minHeight,
      };
    });
    const tracks = document.querySelector('.month-plot__tracks');
    const posted = document.querySelector('.month-plot__posted');
    const activity = document.querySelector('a.month-plot__activity');
    const close = document.querySelector('a.month-plot__close');
    const pack = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, text: (el.textContent || '').trim() };
    };
    return {
      count: days.length,
      minW: boxes.length ? Math.min(...boxes.map((b) => b.w)) : null,
      minH: boxes.length ? Math.min(...boxes.map((b) => b.h)) : null,
      maxW: boxes.length ? Math.max(...boxes.map((b) => b.w)) : null,
      first: boxes[0] || null,
      last: boxes[boxes.length - 1] || null,
      under44: boxes.filter((b) => b.w < 44 || b.h < 44),
      tracks: tracks ? {
        clientW: tracks.clientWidth,
        scrollW: tracks.scrollWidth,
        scrollLeft: Math.round(tracks.scrollLeft),
        overflowX: getComputedStyle(tracks).overflowX,
        canScroll: tracks.scrollWidth > tracks.clientWidth + 1,
      } : null,
      posted: posted ? {
        clientW: posted.clientWidth,
        scrollW: posted.scrollWidth,
        cols: getComputedStyle(posted).gridAutoColumns,
      } : null,
      activity: pack(activity),
      close: pack(close),
    };
  });
}

async function runAxe(page, key) {
  try {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    return {
      violationCount: results.violations.length,
      seriousCritical: serious.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.slice(0, 6).map((n) => ({
          target: n.target,
          html: n.html.slice(0, 180),
          failure: (n.failureSummary || '').slice(0, 240),
        })),
      })),
      other: results.violations.filter((v) => v.impact !== 'serious' && v.impact !== 'critical').map((v) => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length })),
    };
  } catch (err) {
    report.errors.push(`axe ${key}: ${err.message}`);
    return { error: String(err.message || err) };
  }
}

async function fieldInfo(page, selector) {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return { found: false, selector };
    const r = el.getBoundingClientRect();
    const id = el.id;
    const lab = id ? document.querySelector(`label[for="${id}"]`) : el.closest('label');
    const labelledBy = el.getAttribute('aria-labelledby');
    return {
      found: true,
      selector,
      id,
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type'),
      name: el.getAttribute('name'),
      ariaLabel: el.getAttribute('aria-label'),
      labelledBy,
      labelText: lab ? (lab.textContent || '').replace(/\s+/g, ' ').trim() : '',
      required: el.required || el.getAttribute('aria-required'),
      box: { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10 },
      visible: r.width > 0 && r.height > 0,
    };
  }, selector);
}

try {
  report.session = await sessionCheck();
  log('session', report.session);

  // ----- 1280 pass -----
  {
    const ctx = await newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(e.message));
    await unlock(page);
    report.unlockedUrl = page.url();

    await settle(page, '/hub');
    report.hub1280 = {
      overflow: await pageOverflow(page),
      tabs: await skipAndTabs(page, 8),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'hub-1280');
    await page.keyboard.press('Tab');
    report.hub1280SkipShot = true;
    await shot(page, 'hub-1280-skip');
    report.axeHub1280 = await runAxe(page, 'hub1280');

    await settle(page, '/finance');
    await page.locator('button.month-plot__day').first().waitFor({ timeout: 20000 }).catch(() => {});
    report.finance1280 = {
      overflow: await pageOverflow(page),
      days: await financeDays(page),
      tabs: await skipAndTabs(page, 8),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    const tracks = page.locator('.month-plot__tracks');
    if (await tracks.count()) {
      await tracks.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
      await page.waitForTimeout(200);
      report.finance1280.daysAfterScroll = await financeDays(page);
    }
    await shot(page, 'finance-1280-plot');
    report.axeFinance1280 = await runAxe(page, 'finance1280');

    await settle(page, '/pixels');
    await page.locator('.year-grid button.pixel').first().waitFor({ timeout: 20000 }).catch(() => {});
    const jan = page.locator('#pixel-day-2026-01-01');
    if (await jan.count()) await jan.scrollIntoViewIfNeeded().catch(() => {});
    report.pixels1280 = {
      overflow: await pageOverflow(page),
      year: await pixelsYear(page),
      tabs: await skipAndTabs(page, 8),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'pixels-1280-year');
    report.axePixels1280 = await runAxe(page, 'pixels1280');

    await settle(page, '/town');
    await page.locator('[aria-label="Town districts"]').waitFor({ timeout: 20000 }).catch(() => {});
    report.town1280 = {
      overflow: await pageOverflow(page),
      districts: await townDistricts(page),
      tabs: await skipAndTabs(page, 8),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'town-1280');
    report.axeTown1280 = await runAxe(page, 'town1280');

    await settle(page, '/town/clinic');
    await page.locator('#health-clinic-weight').waitFor({ timeout: 20000 }).catch(() => {});
    report.clinic1280 = {
      overflow: await pageOverflow(page),
      weight: await fieldInfo(page, '#health-clinic-weight'),
      date: await fieldInfo(page, '#health-clinic-date'),
      names: await nameScan(page),
      targets: await targetScan(page),
      tabs: await skipAndTabs(page, 10),
    };
    if (await page.locator('#health-clinic-weight').count()) {
      await page.locator('#health-clinic-weight').focus();
      await page.waitForTimeout(200);
      report.clinic1280.weightFocused = await page.evaluate(() => {
        const el = document.activeElement;
        const s = el ? getComputedStyle(el) : null;
        return { id: el?.id || '', outline: s ? `${s.outlineStyle} ${s.outlineWidth}` : '', name: el?.getAttribute('aria-label') };
      });
      await shot(page, 'clinic-1280-weight-focused');
    }
    report.axeClinic1280 = await runAxe(page, 'clinic1280');

    await settle(page, '/media/library');
    report.mediaLibrary1280 = {
      url: page.url(),
      body: (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 400),
      links: await page.evaluate(() => [...document.querySelectorAll('a[href*="/media/item/"]')].slice(0, 12).map((a) => ({ href: a.getAttribute('href'), text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) }))),
    };
    await shot(page, 'media-1280-library');
    const itemHref = report.mediaLibrary1280.links[0]?.href;
    if (itemHref) {
      await settle(page, itemHref);
    } else {
      const card = page.locator('a[href*="/media/item/"], [href*="/media/item/"]').first();
      if (await card.count()) {
        await card.click();
        await page.waitForTimeout(1200);
      }
    }
    report.mediaDetail1280 = {
      url: page.url(),
      progress: await fieldInfo(page, 'input[name="progress"]'),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'media-1280-detail');
    report.axeMedia1280 = await runAxe(page, 'media1280');

    await settle(page, '/hub');
    report.hub1280Text200 = await applyText200(page);
    report.hub1280Week200 = await weekGlyphs(page);
    report.hub1280Overflow200 = await pageOverflow(page);
    await shot(page, 'hub-1280-text200');

    await settle(page, '/town');
    report.town1280Text200 = await applyText200(page);
    report.town1280Districts200 = await townDistricts(page);
    await shot(page, 'town-1280-text200');

    await ctx.close();
  }

  // ----- 390 pass -----
  {
    const ctx = await newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push('390 ' + e.message));
    await unlock(page);

    await settle(page, '/hub');
    report.hub390 = {
      overflow: await pageOverflow(page),
      dock: await dockMeasure(page),
      week: await weekGlyphs(page),
      tabs: await skipAndTabs(page, 8),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'hub-390');
    await page.evaluate(() => {
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    });
    await page.keyboard.press('Tab');
    await shot(page, 'hub-390-skip');
    report.axeHub390 = await runAxe(page, 'hub390');

    report.hub390Text200 = await applyText200(page);
    report.hub390Week200 = await weekGlyphs(page);
    report.hub390Dock200 = await dockMeasure(page);
    report.hub390Overflow200 = await pageOverflow(page);
    report.hub390Targets200 = await targetScan(page);
    await shot(page, 'hub-390-text200');
    await shot(page, 'hub-390-text200-dock');

    await settle(page, '/town');
    report.town390 = {
      overflow: await pageOverflow(page),
      dock: await dockMeasure(page),
      districts: await townDistricts(page),
      tabs: await skipAndTabs(page, 8),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'town-390');
    report.axeTown390 = await runAxe(page, 'town390');
    report.town390Text200 = await applyText200(page);
    report.town390Districts200 = await townDistricts(page);
    report.town390Dock200 = await dockMeasure(page);
    report.town390Overflow200 = await pageOverflow(page);
    await shot(page, 'town-390-text200');

    await settle(page, '/finance');
    await page.locator('button.month-plot__day').first().waitFor({ timeout: 20000 }).catch(() => {});
    report.finance390 = {
      overflow: await pageOverflow(page),
      days: await financeDays(page),
      dock: await dockMeasure(page),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'finance-390');
    report.axeFinance390 = await runAxe(page, 'finance390');

    await settle(page, '/pixels');
    await page.locator('.year-grid button.pixel, .month-days button').first().waitFor({ timeout: 20000 }).catch(() => {});
    report.pixels390 = {
      overflow: await pageOverflow(page),
      year: await pixelsYear(page),
      names: await nameScan(page),
      targetsOrientation: await targetScan(page, { skipYearOrientation: true }),
      targetsAll: await targetScan(page),
    };
    await shot(page, 'pixels-390-year');
    const monthSelect = page.locator('select[aria-label="Month view"]');
    if (await monthSelect.count()) {
      await monthSelect.selectOption({ label: 'October' }).catch(async () => {
        await monthSelect.selectOption('10').catch(() => {});
      });
      await page.waitForTimeout(700);
      report.pixels390October = await pixelsYear(page);
      report.pixels390OctoberTargets = await targetScan(page, { skipYearOrientation: true });
      await shot(page, 'pixels-390-october');
    }
    report.axePixels390 = await runAxe(page, 'pixels390');

    await settle(page, '/town/clinic');
    await page.locator('#health-clinic-weight').waitFor({ timeout: 20000 }).catch(() => {});
    report.clinic390 = {
      overflow: await pageOverflow(page),
      weight: await fieldInfo(page, '#health-clinic-weight'),
      date: await fieldInfo(page, '#health-clinic-date'),
      dockBefore: await dockMeasure(page),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'clinic-390');
    if (await page.locator('#health-clinic-weight').count()) {
      await page.locator('#health-clinic-weight').click();
      await page.waitForTimeout(400);
      report.clinic390.weightFocused = await page.evaluate(() => ({
        activeId: document.activeElement?.id || '',
        outline: getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth,
      }));
      report.clinic390.dockAfterWeight = await dockMeasure(page);
      await shot(page, 'clinic-390-weight-focused');
    }
    report.axeClinic390 = await runAxe(page, 'clinic390');

    await settle(page, '/media/library');
    report.mediaLibrary390 = {
      url: page.url(),
      links: await page.evaluate(() => [...document.querySelectorAll('a[href*="/media/item/"]')].slice(0, 12).map((a) => ({ href: a.getAttribute('href'), text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) }))),
      body: (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 400),
    };
    await shot(page, 'media-390-library');
    let detailPath = report.mediaLibrary390.links.find((l) => l.href)?.href
      || report.mediaLibrary1280?.links?.[0]?.href;
    if (!detailPath) {
      const any = page.locator('[href*="/media/item/"]').first();
      if (await any.count()) detailPath = await any.getAttribute('href');
    }
    if (detailPath) {
      await settle(page, detailPath);
    }
    report.mediaDetail390 = {
      url: page.url(),
      progress: await fieldInfo(page, 'input[name="progress"]'),
      dockBefore: await dockMeasure(page),
      names: await nameScan(page),
      targets: await targetScan(page),
    };
    await shot(page, 'media-390-detail');
    const progress = page.locator('input[name="progress"]').first();
    if (await progress.count()) {
      await progress.click();
      await page.waitForTimeout(450);
      report.mediaDetail390.progressFocused = await page.evaluate(() => ({
        activeName: document.activeElement?.getAttribute('name') || '',
        activeId: document.activeElement?.id || '',
        tag: document.activeElement?.tagName || '',
      }));
      report.mediaDetail390.dockAfterProgress = await dockMeasure(page);
      await shot(page, 'media-390-progress-focused');
    } else {
      // try opening a book-like item from Now
      await settle(page, '/media');
      const nowLink = page.locator('a[href*="/media/item/"]').first();
      report.mediaNow390 = {
        url: page.url(),
        links: await page.evaluate(() => [...document.querySelectorAll('a[href*="/media/item/"]')].slice(0, 8).map((a) => a.getAttribute('href'))),
      };
      if (await nowLink.count()) {
        const href = await nowLink.getAttribute('href');
        await settle(page, href);
        report.mediaDetail390Retry = {
          url: page.url(),
          progress: await fieldInfo(page, 'input[name="progress"]'),
        };
        const p2 = page.locator('input[name="progress"]').first();
        if (await p2.count()) {
          await p2.click();
          await page.waitForTimeout(450);
          report.mediaDetail390Retry.dockAfterProgress = await dockMeasure(page);
          await shot(page, 'media-390-progress-focused');
        }
      }
    }
    report.axeMedia390 = await runAxe(page, 'media390');

    // dock 200% on Hub already captured; also Finance dock 200%
    await settle(page, '/finance');
    await applyText200(page);
    report.finance390Dock200 = await dockMeasure(page);
    await shot(page, 'finance-390-text200-dock');

    await ctx.close();
  }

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
