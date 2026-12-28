import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const prefix = 'strict-d-';
await mkdir(out, { recursive: true });

const notes = {
  capturedAt: new Date().toISOString(),
  auth: null,
  vaultStatus: null,
  unlock: null,
  financeWait: null,
  fixture: {},
  screens: [],
  dark: [],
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
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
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
        font: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        line: s.lineHeight,
        bg: s.backgroundColor,
        color: s.color,
      };
    };
    const phoneDock = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], [aria-label="Phone"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r, el }) => {
        const label = (el.getAttribute('aria-label') || '') + ' ' + String(el.className || '');
        return r.height >= 44 && r.height <= 90 && r.bottom >= vh - 8 && r.width > vw * 0.6 && /Phone|Hub|Apps|Add|Find|Sections/i.test(label + (el.innerText || ''));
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
        text: (el.textContent || '').trim().slice(0, 40),
        box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) },
        parent: parent ? { tag: parent.tagName.toLowerCase(), cls: String(parent.className || '').slice(0, 90), text: (parent.innerText || parent.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120) } : null,
        prev: prev ? { tag: prev.tagName.toLowerCase(), cls: String(prev.className || '').slice(0, 60), text: (prev.innerText || prev.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
        next: next ? { tag: next.tagName.toLowerCase(), cls: String(next.className || '').slice(0, 60), text: (next.innerText || next.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
        selectedAncestor: selectedAncestor ? { tag: selectedAncestor.tagName.toLowerCase(), cls: String(selectedAncestor.className || '').slice(0, 80), text: (selectedAncestor.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) } : null,
      };
    });
    const shoreline = document.querySelector('.shoreline, img.shoreline, [class*="shoreline"]');
    const shorelineInfo = shoreline ? boxOf(shoreline) : null;
    if (shorelineInfo && shoreline) {
      shorelineInfo.src = shoreline.getAttribute('src') || shoreline.currentSrc || null;
      shorelineInfo.objectFit = getComputedStyle(shoreline).objectFit;
    }
    const headings = [...document.querySelectorAll('h1, h2, h3')].slice(0, 20).map((el) => {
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
    const actions = [...document.querySelectorAll('button, a, input, select, textarea, [role="button"], [role="link"]')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 80);
        return { text, tag: el.tagName.toLowerCase(), ...roundish(r) };
      })
      .filter((b) => b.w > 0 && b.h > 0 && b.top < vh && b.bottom > 0);
    const dockCovered = dockTop == null
      ? []
      : actions.filter((b) => b.bottom > dockTop + 2 && b.top < vh && !['Hub', 'Apps', 'Add', 'Find', 'Sections'].includes(b.text));
    const clippedFrame = actions.filter((b) => b.bottom > vh + 1 && b.top < vh - 4 && b.top >= 0);
    const clippedX = actions.filter((b) => (b.right > vw + 1 && b.left < vw - 4) || (b.left < -1 && b.right > 4));
    const rows = [...document.querySelectorAll('a, li, tr, article, .trip-card, .trip-postcard, [class*="row"], [class*="card"]')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90);
        return { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 60), text, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) };
      })
      .filter((b) => b.w > 20 && b.h > 12 && b.top < vh && b.bottom > 0);
    const clippedRows = rows.filter((b) => b.top < limit - 4 && b.bottom > limit + 2);
    const selected = [...document.querySelectorAll('[aria-selected="true"], [aria-current="true"], [aria-current="page"], [aria-current="date"], [aria-pressed="true"], .is-selected, .selected, [class*="selected"]')]
      .slice(0, 16)
      .map(boxOf);
    const navLabels = [...document.querySelectorAll('nav a, [role="tab"], .section-nav a, .finance-nav a, .app-sections a')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), clippedRight: r.right > vw + 1, offscreen: r.left >= vw || r.right <= 0 };
      })
      .filter((b) => b.w > 0);
    const masthead = document.querySelector('header, .masthead, [class*="masthead"]');
    const mastheadText = masthead ? (masthead.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 240) : null;
    const yearGrid = document.querySelector('.year-grid, [class*="year-grid"]');
    const townMap = document.querySelector('svg.town-map, .town-map, [class*="town-map"], .town-exterior svg, canvas, svg');
    const townMapBox = townMap ? boxOf(townMap) : null;
    const tripCards = [...document.querySelectorAll('a.trip-card, .trip-card, .trip-postcard')].map(boxOf);
    const pixelCells = [...document.querySelectorAll('.year-grid button, .year-grid [class*="cell"], [class*="pixel"], .l0, .l1, .l2, .l3, .l4')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 4 && r.width < 48 && r.height > 4 && r.top < vh;
      })
      .slice(0, 16)
      .map((el) => ({
        bg: getComputedStyle(el).backgroundColor,
        cls: String(el.className || '').slice(0, 70),
        label: (el.getAttribute('aria-label') || '').slice(0, 70),
        w: Math.round(el.getBoundingClientRect().width),
        h: Math.round(el.getBoundingClientRect().height),
      }));
    const tokens = {
      pixel0: getComputedStyle(document.documentElement).getPropertyValue('--pixel-0').trim(),
      pixel1: getComputedStyle(document.documentElement).getPropertyValue('--pixel-1').trim(),
      pixel2: getComputedStyle(document.documentElement).getPropertyValue('--pixel-2').trim(),
      pixel3: getComputedStyle(document.documentElement).getPropertyValue('--pixel-3').trim(),
      pixel4: getComputedStyle(document.documentElement).getPropertyValue('--pixel-4').trim(),
      theme: document.documentElement.getAttribute('data-theme'),
      ground: getComputedStyle(document.body).backgroundColor,
    };
    const covers = [...document.querySelectorAll('img, .cover, [class*="cover"], [class*="spine"], [class*="artwork"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 24 && r.height > 24 && r.top < vh && r.bottom > 0;
      })
      .slice(0, 12)
      .map((el) => ({
        ...boxOf(el),
        src: el.getAttribute('src'),
        scrollH: el.scrollHeight,
        clientH: el.clientHeight,
        overflowY: getComputedStyle(el).overflow,
        whiteSpace: getComputedStyle(el).whiteSpace,
        wordBreak: getComputedStyle(el).wordBreak,
        overflowWrap: getComputedStyle(el).overflowWrap,
      }));
    const named = (sel) => [...document.querySelectorAll(sel)].map(boxOf).filter((b) => b && b.w > 0 && b.h > 0);
    const byText = (re, maxH = 200) =>
      [...document.querySelectorAll('a, button, li, article, h2, h3, p, span, div')]
        .filter((el) => {
          const t = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
          const r = el.getBoundingClientRect();
          return re.test(t) && r.width > 8 && r.height > 8 && r.height < maxH && r.top < vh + 80 && r.bottom > -20;
        })
        .slice(0, 12)
        .map(boxOf);
    const formOrder = [...document.querySelectorAll('label, h2, h3, legend, button, textarea, input, select')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 60);
        return { tag: el.tagName.toLowerCase(), text, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
      })
      .filter((b) => b.h > 0 && /note|progress|rating|tag|history|save|artwork|your book/i.test(b.text))
      .slice(0, 24);
    const lastUseful = [...document.querySelectorAll('a, button, li, article, h2, h3')]
      .map(boxOf)
      .filter((b) => b && b.h > 16 && b.w > 16 && b.top < vh && b.bottom > 0)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 10);
    const shearedUseful = lastUseful.filter((b) => b.top < limit - 2 && b.bottom > limit + 1);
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
        ? { label: phoneDock.el.getAttribute('aria-label') || String(phoneDock.el.className).slice(0, 60), box: { top: Math.round(phoneDock.r.top), bottom: Math.round(phoneDock.r.bottom), h: Math.round(phoneDock.r.height) }, text: (phoneDock.el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) }
        : null,
      filledInView: filledInView.map((b) => ({ text: b.text, bg: b.bg, top: b.top, bottom: b.bottom, w: b.w, h: b.h })),
      filledCount: filledInView.length,
      buttonsInView: buttons.filter((b) => b.inView).map((b) => ({ text: b.text, filled: b.filled, bg: b.bg, top: b.top, bottom: b.bottom, h: b.h })),
      dockCovered: dockCovered.slice(0, 24),
      clippedFrame: clippedFrame.slice(0, 24),
      clippedX: clippedX.slice(0, 16),
      clippedRows: clippedRows.slice(0, 20),
      selected,
      navLabels: navLabels.slice(0, 24),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      scroll: { y: Math.round(scrollY), h: document.documentElement.scrollHeight },
      mastheadText,
      yearGridBox: yearGrid ? boxOf(yearGrid) : null,
      townMapBox,
      tripCards,
      pixelCells,
      tokens,
      covers,
      formOrder,
      lastUseful,
      shearedUseful,
      planATrip: byText(/^Plan a trip$/i, 80),
      showAllPast: byText(/Show all \d+ past trips/i, 80),
      musicBar: byText(/Music bar/i, 80),
      arcade: byText(/^Arcade/i, 80),
      openTownCheckin: byText(/Open Town check-in/i, 80),
      comingUp: byText(/Coming up|Tire rotation/i, 160),
      readings: named('.garage-readings li, .garage-readings article, [class*="reading"]').slice(0, 12),
      buildings: named('.building-picker a, .building-picker button, .building-picker li, [data-building]').slice(0, 20),
      libraryRows: [...document.querySelectorAll('a, li, article')]
        .filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().height > 30 && el.getBoundingClientRect().height < 180)
        .map(boxOf)
        .slice(0, 10),
      textHead: document.body.innerText.slice(0, 2800),
      inner: { w: vw, h: vh },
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
    dockCovered: info.dockCovered.map((b) => `${b.text} ${b.top}-${b.bottom}`),
    clippedFrame: info.clippedFrame.map((b) => `${b.text} ${b.top}-${b.bottom}`),
    clippedRows: info.clippedRows.map((b) => `${b.text.slice(0, 50)} ${b.top}-${b.bottom}`),
    shearedUseful: info.shearedUseful.map((b) => `${b.text.slice(0, 50)} ${b.top}-${b.bottom}`),
    textHead: info.textHead.slice(0, 400),
  };
  notes[bucket].push(summary);
  console.log('SHOT', name, JSON.stringify({
    url: info.url,
    theme: info.theme,
    h1: info.h1,
    cut: info.cutCount,
    filled: info.filledInView.map((b) => b.text).slice(0, 6),
    dock: info.dock,
    dockCovered: summary.dockCovered.slice(0, 6),
    clippedRows: summary.clippedRows.slice(0, 6),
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
  const confirm = page.getByLabel('Confirm passphrase');
  if (await confirm.count()) await confirm.fill(passphrase);
  const extraPw = page.locator('input[type="password"]');
  const extraN = await extraPw.count();
  if (extraN > 1) {
    for (let i = 0; i < extraN; i++) await extraPw.nth(i).fill(passphrase);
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
    await clickUiButton(page, /Unlock/i);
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
        snippet: text.match(/Net worth[\s\S]{0,160}/)?.[0] || text.slice(0, 200),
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
  while (Date.now() - start < 20000) {
    const text = await page.locator('body').innerText();
    if (kind === 'hub') {
      if (/Today.?s habits/i.test(text) && /Synthetic habit/.test(text) && /Check in|Undo/.test(text) && !/Checking dates/.test(text)) return text;
    } else if (kind === 'town') {
      if (/Terraria-on-Sea/.test(text) && /Today/.test(text) && /habit/i.test(text)) return text;
    } else if (kind === 'clinic') {
      if (/Add weight/.test(text) && /Last observation|No weight yet/.test(text)) return text;
    } else if (kind === 'garage') {
      if (/Synthetic wagon|No vehicles|Add vehicle|vehicle/i.test(text) && !/Unlock your vault|Create your vault/.test(text)) return text;
    } else if (kind === 'pixels') {
      if (/Active days|Year|2026/.test(text) && /2026/.test(text)) return text;
    } else if (kind === 'travel') {
      if (/Trips/.test(text) && /Plan a trip|Past|No upcoming/.test(text)) return text;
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

const LIGHT_SCREENS = [
  ['hub', '/hub/', 'hub'],
  ['finance', '/finance', 'finance'],
  ['travel', '/travel', 'travel'],
  ['media-now', '/media', 'media-now'],
  ['media-library', '/media/library', 'media-library'],
  ['media-detail', '/media/item/180', 'media-detail'],
  ['town', '/town', 'town'],
  ['clinic', '/town/clinic', 'clinic'],
  ['pixels', '/pixels', 'pixels'],
  ['garage', '/garage', 'garage'],
  ['settings', '/settings', 'settings'],
];

const DARK_FAILED = [
  ['hub', '/hub/', 'hub'],
  ['travel', '/travel', 'travel'],
  ['media-now', '/media', 'media-now'],
  ['media-library', '/media/library', 'media-library'],
  ['media-detail', '/media/item/180', 'media-detail'],
  ['town', '/town', 'town'],
  ['pixels', '/pixels', 'pixels'],
  ['garage', '/garage', 'garage'],
  ['settings', '/settings', 'settings'],
];

async function captureSet(page, viewportLabel, screens, themeTag, bucket) {
  for (const [name, path, kind] of screens) {
    await goto(page, path);
    if (kind === 'finance') await waitNetWorth(page);
    else await waitSettled(page, kind);
    const suffix = themeTag ? `${name}-${viewportLabel}-${themeTag}` : `${name}-${viewportLabel}`;
    await shot(page, suffix, bucket);
  }
}

async function applyTheme(page, theme) {
  await page.evaluate((choice) => {
    localStorage.setItem('suite-theme', choice);
    document.documentElement.setAttribute('data-theme', choice);
    document.documentElement.setAttribute('data-theme-choice', choice);
    document.documentElement.style.colorScheme = choice;
  }, theme);
}

// Login without session cookies
{
  const loginCtx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    timezoneId: 'America/New_York',
    colorScheme: 'light',
  });
  const loginPage = await loginCtx.newPage();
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
  await applyTheme(loginPage, 'dark');
  await loginPage.setViewportSize({ width: 1280, height: 800 });
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await shot(loginPage, 'login-1280-dark', 'dark');
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await goto(loginPage, '/auth/login');
  await waitSettled(loginPage, 'login');
  await shot(loginPage, 'login-390-dark', 'dark');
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
  const me = await page.request.get('http://127.0.0.1:8000/api/auth/me', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.auth = { status: me.status(), body: await me.json() };
} catch (e) {
  notes.auth = { error: String(e) };
}
try {
  const vault = await page.request.get('http://127.0.0.1:8000/api/vault/status', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.vaultStatus = await vault.json();
} catch (e) {
  notes.vaultStatus = { error: String(e) };
}
try {
  const town = await page.request.get('http://127.0.0.1:8000/api/town/summary', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.town = await town.json();
} catch (e) {
  notes.fixture.townError = String(e);
}
try {
  const travel = await page.request.get('http://127.0.0.1:8000/travel/api/summary', {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  notes.fixture.travel = await travel.json();
} catch (e) {
  notes.fixture.travelError = String(e);
}
try {
  const media = await page.request.get('http://127.0.0.1:8000/media/api/summary', {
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
await captureSet(page, '1280', LIGHT_SCREENS, null, 'screens');

await page.setViewportSize({ width: 390, height: 844 });
await captureSet(page, '390', LIGHT_SCREENS, null, 'screens');

// Dark recapture of previously failed screens
await applyTheme(page, 'dark');
await page.setViewportSize({ width: 1280, height: 800 });
await captureSet(page, '1280', DARK_FAILED, 'dark', 'dark');
await page.setViewportSize({ width: 390, height: 844 });
await captureSet(page, '390', DARK_FAILED, 'dark', 'dark');

await writeFile(`${out}${prefix}capture-notes.json`, JSON.stringify(notes, null, 2));
await browser.close();
console.log('DONE', notes.screens.length, 'light', notes.dark.length, 'dark', 'financeWait', notes.financeWait, 'unlock', notes.unlock);
