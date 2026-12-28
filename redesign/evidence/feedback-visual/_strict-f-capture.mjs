import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const api = 'http://127.0.0.1:8000';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-visual/';
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const prefix = 'strict-f-';
await mkdir(out, { recursive: true });

const notes = {
  capturedAt: new Date().toISOString(),
  hostDate: new Date().toString(),
  timezone: 'America/New_York',
  auth: null,
  vaultStatus: null,
  unlock: null,
  financeWait: null,
  fixture: {},
  screens: [],
  recheck: {},
};

const browser = await chromium.launch({ executablePath: chrome, headless: true });

function roundBox(r) {
  return {
    x: Math.round(r.x),
    y: Math.round(r.y),
    w: Math.round(r.width),
    h: Math.round(r.height),
    top: Math.round(r.top),
    bottom: Math.round(r.bottom),
    left: Math.round(r.left),
    right: Math.round(r.right),
  };
}

async function inspect(page) {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const rgb = (c) => (c || '').replace(/\s+/g, '');
    const isFilled = (el) => {
      const s = getComputedStyle(el);
      const bg = rgb(s.backgroundColor);
      if (!bg || bg === 'transparent' || bg === 'rgba(0,0,0,0)') return false;
      const m = bg.match(/rgba?\((\d+),(\d+),(\d+)(?:,([0-9.]+))?/);
      if (!m) return false;
      const a = m[4] == null ? 1 : Number(m[4]);
      if (a < 0.4) return false;
      const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      return sat > 40 && lum < 210;
    };
    const boxOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 160),
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 90),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
        display: s.display,
        visibility: s.visibility,
        overflow: s.overflow,
        overflowX: s.overflowX,
        overflowY: s.overflowY,
        font: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        line: s.lineHeight,
        bg: s.backgroundColor,
        color: s.color,
        wrap: s.overflowWrap,
        wordBreak: s.wordBreak,
        whiteSpace: s.whiteSpace,
        scrollW: el.scrollWidth,
        scrollH: el.scrollHeight,
        clientW: el.clientWidth,
        clientH: el.clientHeight,
      };
    };
    const painted = (el) => {
      if (!el) return { painted: false, hit: null };
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return { painted: false, hit: null };
      const x = Math.min(vw - 2, Math.max(2, r.left + r.width / 2));
      const y = Math.min(vh - 2, Math.max(2, r.top + Math.min(12, r.height / 2)));
      const hit = document.elementFromPoint(x, y);
      const ok = hit && (el === hit || el.contains(hit) || hit.contains(el));
      return {
        painted: Boolean(ok),
        hit: hit ? (hit.innerText || hit.textContent || hit.tagName).trim().replace(/\s+/g, ' ').slice(0, 80) : null,
        sample: { x: Math.round(x), y: Math.round(y) },
      };
    };
    const phoneDock = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        const phone = labels.includes('Hub') && labels.includes('Apps') && labels.includes('Find');
        const edit = labels.includes('Cancel') && labels.some((t) => /Save|Check in|Undo/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit || /Phone|Hub|Apps|Add|Find|Sections/i.test((el.getAttribute('aria-label') || '') + (el.innerText || '')));
      });
    const dockTop = phoneDock ? Math.round(phoneDock.r.top) : null;
    const limit = dockTop ?? vh;
    const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
      const r = el.getBoundingClientRect();
      const parent = el.parentElement;
      const prev = el.previousElementSibling;
      const next = el.nextElementSibling;
      const selectedAncestor = el.closest('[aria-selected="true"], [aria-current], [aria-pressed="true"], .is-selected, .selected, [class*="selected"]');
      return {
        cls: String(el.className || ''),
        box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) },
        parent: parent ? { tag: parent.tagName.toLowerCase(), cls: String(parent.className || '').slice(0, 90), text: (parent.innerText || parent.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140) } : null,
        prev: prev ? { tag: prev.tagName.toLowerCase(), cls: String(prev.className || '').slice(0, 60), text: (prev.innerText || prev.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
        next: next ? { tag: next.tagName.toLowerCase(), cls: String(next.className || '').slice(0, 60), text: (next.innerText || next.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
        selectedAncestor: selectedAncestor ? { tag: selectedAncestor.tagName.toLowerCase(), cls: String(selectedAncestor.className || '').slice(0, 80), text: (selectedAncestor.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
      };
    });
    const shoreline = document.querySelector('.shoreline, img.shoreline, [class*="shoreline"]');
    const shorelineInfo = shoreline ? boxOf(shoreline) : null;
    if (shorelineInfo && shoreline) {
      shorelineInfo.src = shoreline.getAttribute('src') || shoreline.currentSrc || null;
    }
    const headings = [...document.querySelectorAll('h1, h2, h3')].slice(0, 24).map((el) => {
      const b = boxOf(el);
      const s = getComputedStyle(el);
      b.visuallyHidden = b.w <= 2 || b.h <= 2 || s.clip === 'rect(0px, 0px, 0px, 0px)' || (s.clipPath && s.clipPath !== 'none' && b.w <= 2);
      return b;
    });
    const h1 = document.querySelector('h1');
    const buttons = [...document.querySelectorAll('button, a[role="button"], input[type="submit"], ui-button button, ui-button a')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 80);
        return {
          text,
          tag: el.tagName.toLowerCase(),
          type: el.getAttribute('type'),
          cls: String(el.className || '').slice(0, 80),
          filled: isFilled(el),
          bg: s.backgroundColor,
          color: s.color,
          ...roundish(r),
          inView: r.width > 0 && r.height > 0 && r.top < vh && r.bottom > 0,
        };
      })
      .filter((b) => b.w > 0 && b.h > 0);
    function roundish(r) {
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) };
    }
    const filledInView = buttons.filter((b) => b.filled && b.inView && b.top < limit && !['Hub', 'Apps', 'Add', 'Find', 'Sections'].includes(b.text));
    const actions = [...document.querySelectorAll('a, button, li, article, h2, h3, p, label, legend, summary')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.innerText || el.textContent || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 90);
        return { text, tag: el.tagName.toLowerCase(), ...roundish(r), ...painted(el) };
      })
      .filter((b) => b.w > 8 && b.h > 8);
    const dockCovered = dockTop == null
      ? []
      : actions.filter((b) => b.bottom > dockTop + 2 && b.top < vh && b.top < dockTop && !['Hub', 'Apps', 'Add', 'Find', 'Sections'].includes(b.text));
    const clippedFrame = actions.filter((b) => b.bottom > vh + 1 && b.top < vh - 4 && b.top >= 0);
    const lastUseful = actions
      .filter((b) => b.h > 16 && b.w > 16 && b.top < vh && b.bottom > 0)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 12);
    const shearedUseful = lastUseful.filter((b) => b.top < limit - 2 && b.bottom > limit + 1);
    const byText = (re, maxH = 220) =>
      [...document.querySelectorAll('a, button, li, article, h1, h2, h3, p, span, div, label, legend, summary, fieldset')]
        .filter((el) => {
          const t = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
          const r = el.getBoundingClientRect();
          return re.test(t) && r.width > 8 && r.height > 8 && r.height < maxH;
        })
        .slice(0, 16)
        .map((el) => ({ ...boxOf(el), ...painted(el) }));
    const named = (sel) => [...document.querySelectorAll(sel)].map((el) => ({ ...boxOf(el), ...painted(el) })).filter((b) => b && b.w > 0 && b.h > 0);
    const artTitles = [...document.querySelectorAll('.art-title, .art-fallback, .media-art, media-art')].slice(0, 16).map((el) => {
      const b = boxOf(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].map((r) => ({
        textHint: (el.textContent || '').trim().slice(0, 40),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
      }));
      return { ...b, rects, ...painted(el) };
    });
    const libraryCards = [...document.querySelectorAll('a, li, article')]
      .filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().height > 30 && el.getBoundingClientRect().height < 200)
      .map((el) => ({ ...boxOf(el), ...painted(el) }))
      .slice(0, 12);
    const buildings = [...document.querySelectorAll('.building-picker a, .building-picker button, .building-picker li, [data-building], a, button')]
      .filter((el) => /^(Home|Treasury|Hall|Terminal|Library|Theater|Music bar|Arcade|Clinic|Gym|Discoveries)$/.test((el.textContent || '').trim()))
      .map((el) => ({ ...boxOf(el), ...painted(el) }));
    const pixelSelected = [...document.querySelectorAll('.year-grid button, .year-grid [class*="cell"], [class*="pixel"], .l0, .l1, .l2, .l3, .l4, [aria-selected="true"], [aria-pressed="true"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const label = (el.getAttribute('aria-label') || el.textContent || '').trim();
        return r.width > 4 && r.width < 56 && r.height > 4 && (/29/.test(label) || el.matches('[aria-selected="true"], [aria-pressed="true"], .selected, .is-selected'));
      })
      .slice(0, 12)
      .map((el) => ({ ...boxOf(el), label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 80), bg: getComputedStyle(el).backgroundColor, ...painted(el) }));
    const tokens = {
      pixel0: getComputedStyle(document.documentElement).getPropertyValue('--pixel-0').trim(),
      pixel2: getComputedStyle(document.documentElement).getPropertyValue('--pixel-2').trim(),
      theme: document.documentElement.getAttribute('data-theme'),
      ground: getComputedStyle(document.body).backgroundColor,
      htmlFont: getComputedStyle(document.documentElement).fontSize,
    };
    return {
      url: location.href,
      title: document.title,
      theme: tokens.theme,
      h1: h1?.textContent?.trim() || null,
      fonts: h1
        ? {
            family: getComputedStyle(h1).fontFamily,
            size: getComputedStyle(h1).fontSize,
            weight: getComputedStyle(h1).fontWeight,
            line: getComputedStyle(h1).lineHeight,
            text: h1.textContent.trim(),
            box: boxOf(h1),
          }
        : null,
      headings,
      cutCount: cuts.length,
      cuts,
      shoreline: shorelineInfo,
      dock: phoneDock
        ? {
            label: phoneDock.el.getAttribute('aria-label') || String(phoneDock.el.className).slice(0, 60),
            box: { top: Math.round(phoneDock.r.top), bottom: Math.round(phoneDock.r.bottom), h: Math.round(phoneDock.r.height) },
            text: (phoneDock.el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80),
            labels: [...phoneDock.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean),
          }
        : null,
      filledInView: filledInView.map((b) => ({ text: b.text, bg: b.bg, top: b.top, bottom: b.bottom, w: b.w, h: b.h })),
      filledCount: filledInView.length,
      buttonsInView: buttons.filter((b) => b.inView).map((b) => ({ text: b.text, filled: b.filled, bg: b.bg, top: b.top, bottom: b.bottom, h: b.h })),
      dockCovered: dockCovered.slice(0, 28),
      clippedFrame: clippedFrame.slice(0, 28),
      lastUseful,
      shearedUseful,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      scroll: { y: Math.round(scrollY), h: document.documentElement.scrollHeight },
      tokens,
      artTitles,
      libraryCards,
      buildings,
      pixelSelected,
      planATrip: byText(/^Plan a trip$/i, 80),
      showAllPast: byText(/Show all \d+ past trips/i, 80),
      comingUp: byText(/Coming up|Tire rotation|remaining/i, 180),
      saveChanges: byText(/^Save changes$|^Save$/i, 80),
      timeOff: byText(/Time off|Count selected dates as PTO|Weekdays start/i, 220),
      helpColors: byText(/How activity colors work|Days after today|Recorded since/i, 80),
      moreRecords: byText(/more named records/i, 80),
      addWeight: byText(/^Add weight$|^Weight$|^Save$/i, 80),
      discoveries: byText(/^Discoveries$/i, 80),
      theater: byText(/^Theater$/i, 80),
      textHead: document.body.innerText.slice(0, 3200),
      inner: { w: vw, h: vh },
      limit,
    };
  });
}

async function shot(page, name, bucket = 'screens') {
  await page.waitForTimeout(450);
  const info = await inspect(page);
  await page.screenshot({ path: `${out}${prefix}${name}.png`, fullPage: false });
  await writeFile(`${out}${prefix}${name}.json`, JSON.stringify(info, null, 2));
  const summary = {
    name: prefix + name,
    url: info.url,
    theme: info.theme,
    h1: info.h1,
    h1Size: info.fonts?.size,
    cutCount: info.cutCount,
    cuts: info.cuts.map((c) => ({
      box: c.box,
      parent: c.parent?.text,
      prev: c.prev?.text,
      next: c.next?.text,
      selected: c.selectedAncestor?.text,
    })),
    filledCount: info.filledCount,
    filled: info.filledInView.map((b) => b.text),
    dock: info.dock,
    overflowX: info.overflowX,
    dockCovered: info.dockCovered.map((b) => `${b.text} ${b.top}-${b.bottom} painted=${b.painted}`),
    clippedFrame: info.clippedFrame.map((b) => `${b.text} ${b.top}-${b.bottom}`),
    shearedUseful: info.shearedUseful.map((b) => `${b.text.slice(0, 50)} ${b.top}-${b.bottom}`),
    textHead: info.textHead.slice(0, 420),
  };
  notes[bucket].push(summary);
  console.log('SHOT', name, JSON.stringify({
    url: info.url,
    h1: info.h1,
    cut: info.cutCount,
    filled: info.filledInView.map((b) => b.text).slice(0, 6),
    dock: info.dock,
    dockCovered: summary.dockCovered.slice(0, 8),
    sheared: summary.shearedUseful.slice(0, 6),
    clippedFrame: summary.clippedFrame.slice(0, 6),
  }));
  return info;
}

async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
}

async function clickUiButton(page, name) {
  const host = page.locator('ui-button').filter({ hasText: name }).first();
  if (await host.count()) {
    const inner = host.locator('button, a').first();
    if (await inner.count()) {
      await inner.click();
      return;
    }
  }
  const native = page.getByRole('button', { name, exact: false }).first();
  if (await native.count()) {
    await native.click();
    return;
  }
  await page.locator('button[type=submit]').first().click();
}

async function fillPassphrase(page) {
  const named = page.locator('#vault-passphrase');
  if (await named.count()) {
    await named.fill(passphrase);
  } else {
    const pw = page.locator('input[type="password"]');
    const n = await pw.count();
    for (let i = 0; i < n; i++) await pw.nth(i).fill(passphrase);
  }
}

async function unlockIfNeeded(page) {
  await goto(page, '/finance');
  await page.waitForTimeout(900);
  const url = page.url();
  const body = await page.locator('body').innerText();
  if (url.includes('/vault/setup') || /Create your vault|Vault setup/i.test(body)) {
    notes.unlock = { state: 'setup', url };
    await shot(page, 'vault-setup-1280');
    await fillPassphrase(page);
    await clickUiButton(page, /Create vault/i);
    await page.waitForURL((u) => !u.pathname.includes('/vault/setup'), { timeout: 90000 });
    await page.waitForTimeout(800);
    if (page.url().includes('/vault/unlock') || (await page.locator('#vault-passphrase').count())) {
      notes.unlock.afterSetup = page.url();
      await fillPassphrase(page);
      await clickUiButton(page, /Unlock/i);
      await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
    }
    notes.unlock.after = page.url();
    return 'setup';
  }
  if (url.includes('/vault/unlock') || /Unlock your vault/i.test(body) || (await page.locator('#vault-passphrase').count())) {
    notes.unlock = { state: 'unlock', url };
    await shot(page, 'vault-unlock-1280');
    await fillPassphrase(page);
    await page.locator('button[type=submit]').first().click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
    notes.unlock.after = page.url();
    return 'unlock';
  }
  notes.unlock = { state: 'already-open', url };
  return 'already-open';
}

async function waitNetWorth(page) {
  await goto(page, '/finance');
  const start = Date.now();
  let reloaded = false;
  while (Date.now() - start < 45000) {
    if (page.url().includes('/vault/')) {
      await unlockIfNeeded(page);
      await goto(page, '/finance');
    }
    const text = await page.locator('body').innerText();
    const readyMoney = /Net worth/i.test(text) && /\$[\s\u2060\u00a0]*[0-9,]+\.\d{2}/.test(text);
    if (readyMoney && !/Unlock your vault|Create your vault/.test(text)) {
      notes.financeWait = {
        ok: true,
        ms: Date.now() - start,
        snippet: text.match(/Net worth[\s\S]{0,180}/)?.[0] || text.slice(0, 220),
      };
      console.log('FINANCE_HOME_READY', notes.financeWait.snippet.replace(/\s+/g, ' '));
      return text;
    }
    if (!reloaded && Date.now() - start > 20000) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      reloaded = true;
    }
    await page.waitForTimeout(400);
  }
  const text = await page.locator('body').innerText();
  notes.financeWait = { ok: false, ms: Date.now() - start, snippet: text.slice(0, 500) };
  console.log('FINANCE_HOME_TIMEOUT', text.replace(/\s+/g, ' ').slice(0, 300));
  return text;
}

async function waitSettled(page, kind) {
  const start = Date.now();
  while (Date.now() - start < 22000) {
    const text = await page.locator('body').innerText();
    if (kind === 'hub') {
      if (/Today.?s habits/i.test(text) && /Synthetic habit/.test(text) && /Check in|Undo/.test(text) && !/Checking dates/.test(text)) return text;
    } else if (kind === 'town') {
      if (/Terraria-on-Sea/.test(text) && /Today/.test(text) && /habit/i.test(text)) return text;
    } else if (kind === 'clinic') {
      if (/Add weight/.test(text) && /Last observation|No weight yet/.test(text)) return text;
    } else if (kind === 'garage') {
      if ((/Synthetic wagon|No vehicles|Add vehicle|Choose a vehicle|vehicle/i.test(text)) && !/Unlock your vault|Create your vault/.test(text) && !/Loading/i.test(text)) return text;
    } else if (kind === 'pixels') {
      if (/Active days|Year|2026/.test(text) && /2026/.test(text) && /Oct|October|29/.test(text)) return text;
    } else if (kind === 'travel') {
      if (/Trips/.test(text) && /Plan a trip|Past|No upcoming/.test(text)) return text;
    } else if (kind === 'plan') {
      if (/Plan a trip|Destination|Departure/.test(text)) return text;
    } else if (kind === 'media-now') {
      if (/In progress|Nothing in progress|Now/.test(text)) return text;
    } else if (kind === 'media-library') {
      if (/Library|Synthetic book|All items/.test(text)) return text;
    } else if (kind === 'media-detail') {
      if (/Synthetic book|Save|Progress/.test(text)) return text;
    } else if (kind === 'settings') {
      if (/Appearance/.test(text) && /Account/.test(text)) return text;
    } else if (kind === 'login') {
      if (/Sign in|Username|Passphrase/.test(text)) return text;
    } else if (kind === 'finance') {
      if (/Net worth/.test(text) && /\$/.test(text)) return text;
    } else {
      return text;
    }
    await page.waitForTimeout(350);
  }
  return page.locator('body').innerText();
}

async function applyTheme(page, theme) {
  await page.evaluate((choice) => {
    localStorage.setItem('suite-theme', choice);
    document.documentElement.setAttribute('data-theme', choice);
    document.documentElement.setAttribute('data-theme-choice', choice);
    document.documentElement.style.colorScheme = choice;
  }, theme);
}

async function setText200(page) {
  return page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
    return {
      html: getComputedStyle(document.documentElement).fontSize,
      body: getComputedStyle(document.body).fontSize,
      inline: document.documentElement.style.fontSize,
    };
  });
}

async function glyphLines(page, selector) {
  return page.evaluate((sel) => {
    const nodes = [...document.querySelectorAll(sel)];
    return nodes.slice(0, 24).map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      const lines = [];
      for (const r of rects) {
        const top = Math.round(r.top);
        const last = lines[lines.length - 1];
        if (!last || Math.abs(last.top - top) > 3) lines.push({ top, texts: [], left: Math.round(r.left), right: Math.round(r.right) });
        lines[lines.length - 1].texts.push((el.textContent || '').trim());
        lines[lines.length - 1].right = Math.max(lines[lines.length - 1].right, Math.round(r.right));
      }
      const r = el.getBoundingClientRect();
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' '),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
        scrollW: el.scrollWidth,
        clientW: el.clientWidth,
        overflow: getComputedStyle(el).overflow,
        lineCount: lines.length,
        lines,
      };
    });
  }, selector);
}

const LIGHT_SCREENS = [
  ['hub', '/hub/', 'hub'],
  ['finance', '/finance', 'finance'],
  ['travel', '/travel', 'travel'],
  ['plan', '/travel/trips/new', 'plan'],
  ['media-now', '/media', 'media-now'],
  ['media-library', '/media/library', 'media-library'],
  ['media-detail', '/media/item/180', 'media-detail'],
  ['town', '/town', 'town'],
  ['clinic', '/town/clinic', 'clinic'],
  ['pixels', '/pixels', 'pixels'],
  ['garage', '/garage', 'garage'],
  ['settings', '/settings', 'settings'],
];

async function captureSet(page, viewportLabel, screens) {
  for (const [name, path, kind] of screens) {
    await goto(page, path);
    if (kind === 'finance') await waitNetWorth(page);
    else await waitSettled(page, kind);
    await shot(page, `${name}-${viewportLabel}`);
  }
}

// Login without session cookies
{
  const loginCtx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    timezoneId: 'America/New_York',
    colorScheme: 'light',
  });
  const loginPage = await loginCtx.newPage();
  await loginPage.addInitScript(() => {
    try { localStorage.setItem('suite-theme', 'light'); } catch {}
  });
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await applyTheme(loginPage, 'light');
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await shot(loginPage, 'login-1280');
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await shot(loginPage, 'login-390');
  await loginCtx.close();
}

const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/New_York',
  colorScheme: 'light',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));

try {
  const me = await page.request.get(`${api}/api/auth/me`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.auth = { status: me.status(), body: await me.json() };
} catch (e) {
  notes.auth = { error: String(e) };
}
try {
  const vault = await page.request.get(`${api}/api/vault/status`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.vaultStatus = await vault.json();
} catch (e) {
  notes.vaultStatus = { error: String(e) };
}
try {
  const town = await page.request.get(`${api}/api/town/summary`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.town = await town.json();
} catch (e) {
  notes.fixture.townError = String(e);
}
try {
  const travel = await page.request.get(`${api}/travel/api/summary`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.travel = await travel.json();
} catch (e) {
  notes.fixture.travelError = String(e);
}
try {
  const media = await page.request.get(`${api}/media/api/summary`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.media = await media.json();
} catch (e) {
  notes.fixture.mediaError = String(e);
}

await page.addInitScript(() => {
  try { localStorage.setItem('suite-theme', 'light'); } catch {}
});

const unlockState = await unlockIfNeeded(page);
console.log('UNLOCK', unlockState, page.url());
await waitNetWorth(page);

await applyTheme(page, 'light');
await captureSet(page, '1280', LIGHT_SCREENS);

await page.setViewportSize({ width: 390, height: 844 });
await captureSet(page, '390', LIGHT_SCREENS);

// Garage shop after choosing Synthetic wagon
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/garage');
await waitSettled(page, 'garage');
const garageIndexText = await page.locator('body').innerText();
notes.recheck.garageIndexText = garageIndexText.slice(0, 800);
const wagon = page.getByRole('link', { name: /Synthetic wagon/i }).or(page.getByRole('button', { name: /Synthetic wagon/i })).first();
if (await wagon.count()) {
  await wagon.click();
  await page.waitForTimeout(900);
} else {
  const wagonText = page.getByText('Synthetic wagon', { exact: true }).first();
  if (await wagonText.count()) {
    await wagonText.click();
    await page.waitForTimeout(900);
  }
}
await waitSettled(page, 'garage');
await shot(page, 'garage-vehicle-1280');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await shot(page, 'garage-vehicle-390');

// Clinic 390 Add weight
await goto(page, '/town/clinic');
await waitSettled(page, 'clinic');
await clickUiButton(page, /Add weight/i);
await page.waitForTimeout(700);
await shot(page, 'clinic-weight-390');
const weightField = page.locator('input[name="weight"], input[aria-label*="Weight" i], input[id*="weight" i]').first();
notes.recheck.clinicWeight = await inspect(page);
if (await weightField.count()) {
  notes.recheck.clinicWeightField = await weightField.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), value: el.value };
  });
}

// Media detail 390 Progress focus
await goto(page, '/media/item/180');
await waitSettled(page, 'media-detail');
const progress = page.locator('input, textarea, select').filter({ has: page.locator('xpath=..') }).first();
const progressField = page.getByLabel(/Progress/i).first();
if (await progressField.count()) {
  await progressField.click();
  await page.waitForTimeout(500);
} else {
  const labelled = page.locator('label').filter({ hasText: /Progress/i }).first();
  if (await labelled.count()) {
    const id = await labelled.getAttribute('for');
    if (id) await page.locator(`#${id}`).click();
  }
}
await shot(page, 'media-detail-progress-focus-390');
notes.recheck.mediaDetailFocus = await inspect(page);

// Hub / Town 200%
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/hub/');
await waitSettled(page, 'hub');
notes.recheck.hub1280Text200Font = await setText200(page);
await page.waitForTimeout(400);
await shot(page, 'hub-1280-text200');
notes.recheck.hub1280Week = await glyphLines(page, 'button, a, span, div');
notes.recheck.hub1280Masthead = await page.evaluate(() => {
  const lock = [...document.querySelectorAll('button, a')].find((el) => /Lock/.test(el.textContent || '') || /Lock/.test(el.getAttribute('aria-label') || ''));
  const r = lock?.getBoundingClientRect();
  return lock ? { text: (lock.textContent || '').trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) } : null;
});

await goto(page, '/town');
await waitSettled(page, 'town');
notes.recheck.town1280Text200Font = await setText200(page);
await page.waitForTimeout(400);
await shot(page, 'town-1280-text200');
notes.recheck.town1280Districts = await glyphLines(page, 'button, a');

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/hub/');
await waitSettled(page, 'hub');
notes.recheck.hub390Text200Font = await setText200(page);
await page.waitForTimeout(400);
await shot(page, 'hub-390-text200');
notes.recheck.hub390Week = await page.evaluate(() => {
  const els = [...document.querySelectorAll('button, a, span, div, li')].filter((el) => {
    const t = (el.textContent || '').trim().replace(/\s+/g, ' ');
    return /^(2[6-9]|3[01]|1)\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(t) || /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(t);
  });
  return els.slice(0, 20).map((el) => {
    const r = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].map((rr) => ({ top: Math.round(rr.top), left: Math.round(rr.left), w: Math.round(rr.width), h: Math.round(rr.height) }));
    return {
      text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' '),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      left: Math.round(r.left),
      right: Math.round(r.right),
      w: Math.round(r.width),
      h: Math.round(r.height),
      rects,
    };
  });
});
notes.recheck.hub390Dock200 = await page.evaluate(() => {
  const dock = [...document.querySelectorAll('nav, footer, [class*="dock"]')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  if (!dock) return null;
  return [...dock.querySelectorAll('a, button')].map((el) => {
    const r = el.getBoundingClientRect();
    const label = el.querySelector('span, .label') || el;
    const lr = label.getBoundingClientRect();
    return {
      text: (el.textContent || '').trim(),
      box: { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), top: Math.round(r.top) },
      label: { text: (label.textContent || '').trim(), left: Math.round(lr.left), right: Math.round(lr.right), w: Math.round(lr.width), scrollW: label.scrollWidth, clientW: label.clientWidth },
    };
  });
});

await goto(page, '/town');
await waitSettled(page, 'town');
notes.recheck.town390Text200Font = await setText200(page);
await page.waitForTimeout(400);
await shot(page, 'town-390-text200');
notes.recheck.town390Districts200 = await page.evaluate(() => {
  return [...document.querySelectorAll('button, a')].filter((el) => /Residential|Civic|Harbor|Culture|Wellness|Garden/.test(el.textContent || '')).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.textContent || '').trim().replace(/\s+/g, ' '),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      left: Math.round(r.left),
      right: Math.round(r.right),
      w: Math.round(r.width),
      h: Math.round(r.height),
      scrollW: el.scrollWidth,
      clientW: el.clientWidth,
      overflow: getComputedStyle(el).overflow,
    };
  });
});

await writeFile(`${out}${prefix}recheck.json`, JSON.stringify(notes.recheck, null, 2));
await writeFile(`${out}${prefix}capture-notes.json`, JSON.stringify(notes, null, 2));
await browser.close();
console.log('DONE', notes.screens.length, 'screens', 'financeWait', notes.financeWait, 'unlock', notes.unlock);
