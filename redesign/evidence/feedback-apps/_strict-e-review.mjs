import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const api = 'http://127.0.0.1:8000';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-apps';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const namedHabit = 'Synthetic habit 1';

await mkdir(out, { recursive: true });

const report = {
  capturedAt: new Date().toISOString(),
  timezone: 'UTC',
  hostDate: new Date().toString(),
  seedApplied: false,
  vault: null,
  namedHabit,
  screens: {},
  defects: {},
  extras: {},
  dock: {},
  civil: {},
  held: {},
  shears: {},
};

function log(...args) {
  console.log(...args);
}

async function shot(page, name) {
  const path = `${out}/strict-e-${name}.png`;
  await page.screenshot({ path, fullPage: false });
  log('SHOT', name);
  return `strict-e-${name}.png`;
}

async function clickInner(locator) {
  const inner = locator.locator('button, a, [role="button"], [role="radio"]').first();
  if (await inner.count()) {
    await inner.click();
    return 'inner';
  }
  await locator.click();
  return 'host';
}

function geomHelpers() {
  const vw = innerWidth;
  const vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      const phone = labels.includes('Hub') && labels.includes('Apps') && labels.includes('Find');
      const edit = labels.includes('Cancel') && labels.some((t) => /Save|Check in|Undo/.test(t));
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit || r.width > vw * 0.7);
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const dockLabels = dockEl
    ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean)
    : [];
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || '').slice(0, 80),
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      right: Math.round(r.right),
      display: style.display,
      visibility: style.visibility,
      shearedFrame: r.height > 0 && r.top < vh && r.bottom > vh + 1,
      shearedDock: dockTop != null && r.height > 0 && r.top < vh && r.bottom > dockTop + 1,
      fullyAboveDock: dockTop == null ? r.bottom <= vh + 1 : r.bottom <= dockTop + 1,
      inView: r.top >= 0 && r.bottom <= vh + 1 && r.height > 0,
    };
  };
  const smallestExact = (needle) => {
    const hits = [...document.querySelectorAll('a, button, ui-button, li, p, span, h1, h2, h3, div, label, td, th, strong, legend')]
      .filter((el) => {
        const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ');
        return t === needle;
      })
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
    hits.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    return hits[0] ? box(hits[0]) : null;
  };
  const containsSmallest = (needle, maxW = Infinity) => {
    const hits = [...document.querySelectorAll('a, button, ui-button, li, p, span, h1, h2, h3, div, label, td, th')]
      .filter((el) => ((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ')).includes(needle))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.width <= maxW;
      });
    hits.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    return hits[0] ? box(hits[0]) : null;
  };
  return { vw, vh, dockTop, dockLabels, box, smallestExact, containsSmallest };
}

async function measurePage(page) {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        const phone = labels.includes('Hub') && labels.includes('Apps') && labels.includes('Find');
        const edit = labels.includes('Cancel') && labels.some((t) => /Save|Check in|Undo/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit || r.width > vw * 0.7);
      });
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const h1 = document.querySelector('h1');
    return {
      url: location.pathname + location.search + location.hash,
      title: document.title,
      vw,
      vh,
      scrollY: Math.round(scrollY),
      scrollH: document.documentElement.scrollHeight,
      dockTop,
      dockLabels: dockEl
        ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean)
        : [],
      dockVisible: dockTop != null && vw < 760,
      h1: h1 ? (h1.textContent || '').trim() : null,
      nativeBtn: document.querySelectorAll('.btn').length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      bodyHead: document.body.innerText.slice(0, 1800),
      dateNow: new Date().toString(),
      isoDate: new Date().toISOString().slice(0, 10),
    };
  });
}

async function lastVisibleShears(page) {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        const phone = labels.includes('Hub') && labels.includes('Apps') && labels.includes('Find');
        const edit = labels.includes('Cancel') && labels.some((t) => /Save|Check in|Undo/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit || r.width > vw * 0.7);
      });
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const limit = dockTop != null && vw < 760 ? dockTop : vh;
    const rows = [...document.querySelectorAll('a, button, ui-button, li, article, tr, [role="row"], [role="listitem"], label, p, h1, h2, h3')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        return { el, r, text };
      })
      .filter(({ r, text }) => text && r.width > 24 && r.height >= 16 && r.top < vh && r.bottom > 0 && r.top < limit)
      .map(({ r, text, el }) => ({
        text,
        tag: el.tagName.toLowerCase(),
        y: Math.round(r.y),
        bottom: Math.round(r.bottom),
        h: Math.round(r.height),
        sheared: r.bottom > limit + 1 && r.top < limit,
      }))
      .filter((row) => row.sheared)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 12);
    return { vw, vh, dockTop, limit, sheared: rows };
  });
}

async function waitFor(page, pred, timeout = 30000, step = 200) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await pred()) return true;
    await page.waitForTimeout(step);
  }
  return false;
}

async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
}

async function createOrUnlockVault(page) {
  await goto(page, '/finance');
  await page.waitForTimeout(1200);
  const url = page.url();
  const body = await page.locator('body').innerText();
  log('VAULT_GATE', url, body.slice(0, 180).replace(/\s+/g, ' '));
  const setup = url.includes('/vault/setup') || /Create your vault/.test(body);
  const unlock = url.includes('/vault/unlock') || /Unlock your vault/.test(body);
  if (setup) {
    await shot(page, 'vault-setup-1280');
    const named = page.locator('#vault-passphrase');
    if (await named.count()) await named.fill(passphrase);
    else await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    const submit = page.locator('ui-button[type="submit"], form ui-button').first();
    await clickInner(submit);
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    report.vault = 'created';
  } else if (unlock) {
    await shot(page, 'vault-unlock-1280');
    const named = page.locator('#vault-passphrase');
    if (await named.count()) await named.fill(passphrase);
    else await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    const submit = page.locator('ui-button[type="submit"], form ui-button').first();
    await clickInner(submit);
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    report.vault = 'unlocked';
  } else {
    report.vault = 'already-open-or-home';
  }
}

async function waitFinanceHome(page) {
  await goto(page, '/finance');
  const start = Date.now();
  while (Date.now() - start < 90000) {
    if (page.url().includes('/vault/')) {
      await createOrUnlockVault(page);
      await goto(page, '/finance');
    }
    const text = await page.locator('body').innerText();
    if (/Net worth/i.test(text) && /\$[0-9,]+\.\d{2}/.test(text) && !/Unlock your vault|Create your vault/.test(text)) {
      return text;
    }
    await page.waitForTimeout(400);
  }
  return await page.locator('body').innerText();
}

async function waitHubSettled(page) {
  const start = Date.now();
  while (Date.now() - start < 20000) {
    const h1 = await page.locator('h1').first().innerText().catch(() => '');
    if (h1 && !/Checking dates/.test(h1)) return { ms: Date.now() - start, h1 };
    await page.waitForTimeout(50);
  }
  return { ms: Date.now() - start, h1: await page.locator('h1').first().innerText().catch(() => '') };
}

async function dump() {
  await writeFile(`${out}/strict-e.json`, JSON.stringify(report, null, 2));
}

const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
});

const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'UTC',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));

report.browserDate = await page.evaluate(() => ({
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  local: new Date().toString(),
  iso: new Date().toISOString().slice(0, 10),
  locale: new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
}));

const authMe = await page.request.get(api + '/api/auth/me', {
  headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
});
report.authMe = authMe.status();
const townSummary = await page.request.get(api + '/api/town/summary', {
  headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
});
report.townSummaryBefore = await townSummary.json();
report.townToday = report.townSummaryBefore.today;

await createOrUnlockVault(page);

// --- Hub 1280 ---
await page.setViewportSize({ width: 1280, height: 800 });
const hubNavStart = Date.now();
await goto(page, '/hub');
const hubSettle = await waitHubSettled(page);
hubSettle.totalMs = Date.now() - hubNavStart;
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(600);
await shot(page, 'hub-1280');
const hub1280 = await measurePage(page);
const hubGeom = await page.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom), right: Math.round(r.right),
      shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1,
    };
  };
  const all = [...document.querySelectorAll('a, button, ui-button, p, span, h1, h2, li, div')];
  const smallest = (needle) => {
    const hits = all.filter((el) => ((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ') === needle)
      || ((el.textContent || '').trim().replace(/\s+/g, ' ') === needle));
    hits.sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width);
    return hits[0] ? box(hits[0]) : null;
  };
  const containsSmallest = (needle) => {
    const hits = all.filter((el) => (el.textContent || '').includes(needle));
    hits.sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width);
    return hits[0] ? box(hits[0]) : null;
  };
  const shore = document.querySelector('.shoreline, [class*="shore"]');
  const cut = document.querySelector('.soundings-cut');
  const pixels = [...document.querySelectorAll('a')].find((a) => /Open in Pixels/.test(a.textContent || ''));
  return {
    shoreline: box(shore),
    cut: box(cut),
    openInPixels: pixels ? { ...box(pixels), href: pixels.getAttribute('href') } : null,
    terraria: smallest('Terraria-on-Sea') || containsSmallest('Terraria-on-Sea'),
    lvMax: smallest('Lv 10 · Max') || containsSmallest('Lv 10 · Max'),
    habitsLine: containsSmallest('of 6'),
    streak: containsSmallest('Longest streak') || containsSmallest('streak'),
    checkLabels: [...document.querySelectorAll('[aria-label^="Check in "], [aria-label^="Undo "]')].map((el) => el.getAttribute('aria-label')),
  };
});
report.screens.hub1280 = { ...hub1280, settle: hubSettle, geom: hubGeom };
report.defects.prev4 = { terraria: hubGeom.terraria, lvMax: hubGeom.lvMax, streak: hubGeom.streak, vh: 800 };
report.shears.hub1280 = await lastVisibleShears(page);

// --- Hub check-in / named Undo ---
const beforeCheckText = await page.locator('body').innerText();
const beforeSummary = await (await page.request.get(api + '/api/town/summary')).json();
const namedCheck = page.locator(`[aria-label="Check in ${namedHabit}"]`).first();
const checkVisible = await namedCheck.count();
log('CHECK_BTN', namedHabit, checkVisible);
if (checkVisible) {
  const tag = await namedCheck.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'ui-button') await clickInner(namedCheck);
  else {
    const inner = namedCheck.locator('button, a').first();
    if (await inner.count()) await inner.click();
    else await namedCheck.click();
  }
}
await waitFor(page, async () => (await page.locator(`[aria-label="Undo ${namedHabit}"]`).count()) > 0, 15000);
await page.waitForTimeout(500);
await shot(page, 'hub-checkin-1280');
const afterCheckSummary = await (await page.request.get(api + '/api/town/summary')).json();
const afterCheckGeom = await page.evaluate(() => ({
  habits: (document.body.innerText.match(/\d of 6[^\n]*/g) || []).slice(0, 6),
  streak: (document.body.innerText.match(/Longest streak:[^\n]*/g) || []).slice(0, 4),
  undoLabels: [...document.querySelectorAll('[aria-label^="Undo "]')].map((el) => el.getAttribute('aria-label')),
}));

const namedUndo = page.locator(`[aria-label="Undo ${namedHabit}"]`).first();
log('UNDO_NAMED', await namedUndo.count(), await namedUndo.getAttribute('aria-label').catch(() => null));
if (await namedUndo.count()) {
  const tag = await namedUndo.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'ui-button') await clickInner(namedUndo);
  else await namedUndo.click();
}
await waitFor(page, async () => (await page.locator(`[aria-label="Check in ${namedHabit}"]`).count()) > 0, 15000);
await page.waitForTimeout(700);
await shot(page, 'hub-after-undo-1280');
const afterUndoSummary = await (await page.request.get(api + '/api/town/summary')).json();
const afterUndoGeom = await page.evaluate(() => ({
  habits: (document.body.innerText.match(/\d of 6[^\n]*/g) || []).slice(0, 6),
  streak: (document.body.innerText.match(/Longest streak:[^\n]*/g) || []).slice(0, 4),
  undoLabels: [...document.querySelectorAll('[aria-label^="Undo "]')].map((el) => el.getAttribute('aria-label')),
  checkLabels: [...document.querySelectorAll('[aria-label^="Check in "]')].map((el) => el.getAttribute('aria-label')),
}));
report.defects.prev3 = {
  namedHabit,
  before: {
    habits: (beforeCheckText.match(/\d of 6[^\n]*/g) || []).slice(0, 6),
    streak: (beforeCheckText.match(/Longest streak:[^\n]*/g) || []).slice(0, 4),
    summary: { today: beforeSummary.today, today_done: beforeSummary.today_done, longest_streak: beforeSummary.longest_streak },
  },
  afterCheck: {
    ...afterCheckGeom,
    summary: { today: afterCheckSummary.today, today_done: afterCheckSummary.today_done, longest_streak: afterCheckSummary.longest_streak },
  },
  afterUndo: {
    ...afterUndoGeom,
    summary: { today: afterUndoSummary.today, today_done: afterUndoSummary.today_done, longest_streak: afterUndoSummary.longest_streak },
  },
};

// --- Hub 390 ---
await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/hub');
const hub390Settle = await waitHubSettled(page);
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(500);
await shot(page, 'hub-390');
const hub390 = await measurePage(page);
const hub390Geom = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub') && labels.includes('Apps');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      shearedFrame: r.top < vh && r.bottom > vh + 1,
      shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
    };
  };
  const plan = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Plan a trip/.test((el.getAttribute('aria-label') || el.textContent || '')));
  const freeDay = [...document.querySelectorAll('p, span, div, li')].filter((el) => /Nothing scheduled through/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 80);
  freeDay.sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width);
  const habits = [...document.querySelectorAll('h2, h3')].find((el) => /Today/.test(el.textContent || '') && /habit/i.test(el.textContent || ''));
  const upNext = [...document.querySelectorAll('h2, h3')].find((el) => /Up next/i.test(el.textContent || ''));
  return {
    dockTop,
    dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()) : [],
    planATrip: plan.map(box),
    freeDay: freeDay[0] ? box(freeDay[0]) : null,
    habitsY: habits ? Math.round(habits.getBoundingClientRect().y) : null,
    upNextY: upNext ? Math.round(upNext.getBoundingClientRect().y) : null,
    h1: document.querySelector('h1')?.textContent?.trim() || null,
    settle: null,
  };
});
hub390Geom.settle = hub390Settle;
report.screens.hub390 = { ...hub390, geom: hub390Geom };
report.defects.prev5 = hub390Geom;
report.defects.new6 = hub390Geom.freeDay;
report.dock.hub390 = hub390Geom;
report.shears.hub390 = await lastVisibleShears(page);

// --- Finance ---
await page.setViewportSize({ width: 1280, height: 800 });
const financeText = await waitFinanceHome(page);
await page.waitForTimeout(500);
await shot(page, 'finance-1280');
const finance1280 = await measurePage(page);
const financeGeom = await page.evaluate(() => {
  const text = document.body.innerText;
  const inputs = [...document.querySelectorAll('input[type="date"], input')].map((el) => {
    const r = el.getBoundingClientRect();
    const label = el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label') || el.id;
    const parentText = (el.closest('label, .field, .ui-field, div')?.innerText || '').slice(0, 220);
    return {
      label, type: el.type, value: el.value, id: el.id,
      y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      parentText: parentText.replace(/\s+/g, ' '),
    };
  });
  return {
    netWorth: (text.match(/Net worth[\s\S]{0,80}/) || [null])[0],
    equation: (text.match(/\$[0-9,]+\.\d{2} holdings[\s\S]{0,90}/) || [null])[0],
    monthBits: {
      december: /December/.test(text),
      october: /October/.test(text),
      dec28: /Dec 28/.test(text),
      dec27: /Dec 27/.test(text),
      oct29: /Oct 29/.test(text),
    },
    week: (text.match(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+/) || [null])[0],
    comparison: (text.match(/Spending [^\n]+/) || [null])[0],
    dateInputs: inputs.filter((i) => i.type === 'date'),
    resolvedCivil: (text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),? \d+ [A-Z][a-z]+ \d{4}|(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,? [A-Z][a-z]{2} \d+/g) || []).slice(0, 16),
    fromThroughLines: (text.match(/From[^\n]{0,80}|Through[^\n]{0,80}|Tuesday, 1 December 2026|Thursday, 31 December 2026|Monday, 28 December 2026/g) || []).slice(0, 12),
    refresh: /Refresh prices/.test(text),
    quote: (text.match(/Quote[^\n]{0,60}|No quote[^\n]{0,40}|quote date[^\n]{0,40}/i) || [null])[0],
    snippet: text.slice(0, 1800),
  };
});
report.screens.finance1280 = { ...finance1280, geom: financeGeom, published: /\$0\.00|\$[0-9]/.test(financeText) };
report.defects.prev1 = {
  townToday: report.townToday,
  browserDate: report.browserDate,
  finance: financeGeom.monthBits,
  week: financeGeom.week,
  fromThrough: financeGeom.dateInputs,
  comparison: financeGeom.comparison,
};
report.defects.prev2 = {
  dateInputs: financeGeom.dateInputs,
  resolvedCivil: financeGeom.resolvedCivil,
  fromThroughLines: financeGeom.fromThroughLines,
};
report.civil.finance = report.defects.prev2;
report.shears.finance1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/finance');
await waitFor(page, async () => /Net worth/i.test(await page.locator('body').innerText()) && /\$[0-9,]+\.\d{2}/.test(await page.locator('body').innerText()), 60000);
await page.waitForTimeout(400);
await shot(page, 'finance-390');
const finance390 = await measurePage(page);
const finance390Geom = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
      shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
      shearedFrame: r.top < vh && r.bottom > vh + 1,
    };
  };
  const interesting = [...document.querySelectorAll('a, button, ui-button, h1, h2')].filter((el) => {
    const t = (el.textContent || '').trim();
    return /Previous day|Next day|No posted|Calendar|Home|Activity|Holdings/.test(t);
  }).map(box);
  return { dockTop, interesting, tabs: [...document.querySelectorAll('nav a, .finance-nav a, [role="tab"]')].map(box).slice(0, 20) };
});
report.screens.finance390 = { ...finance390, geom: finance390Geom };
report.dock.finance390 = finance390Geom;
report.shears.finance390 = await lastVisibleShears(page);

// --- Travel ---
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot(page, 'travel-1280');
const travel1280 = await measurePage(page);
const travel1280Geom = await page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1,
    };
  };
  const showAll = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Show all/.test((el.getAttribute('aria-label') || el.textContent || '')));
  const dates = (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – \d+, \d{4}|[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+, \d{4}/g) || []).slice(0, 12);
  const ages = (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 12);
  return { showAll: showAll.map(box), dates, ages, snippet: document.body.innerText.slice(0, 1400) };
});
report.screens.travel1280 = { ...travel1280, geom: travel1280Geom };
report.defects.prev6 = travel1280Geom.showAll;
report.defects.prev8 = { ages: travel1280Geom.ages, dates: travel1280Geom.dates, browserDate: report.browserDate, townToday: report.townToday };
report.shears.travel1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot(page, 'travel-390');
const travel390 = await measurePage(page);
const travel390Geom = await page.evaluate(() => {
  const dates = (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – \d+, \d{4}|[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+, \d{4}/g) || []).slice(0, 12);
  const ages = (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 12);
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub');
    });
  return {
    dates, ages,
    dockTop: dockEl ? Math.round(dockEl.r.top) : null,
    snippet: document.body.innerText.slice(0, 1400),
    h1: document.querySelector('h1')?.textContent?.trim() || null,
  };
});
report.screens.travel390 = { ...travel390, geom: travel390Geom };
report.defects.prev7 = {
  desktopDates: travel1280Geom.dates,
  phoneDates: travel390Geom.dates,
  desktopSnippet: travel1280Geom.snippet.slice(0, 500),
  phoneSnippet: travel390Geom.snippet.slice(0, 500),
};
report.dock.travel390 = { dockTop: travel390Geom.dockTop };
report.shears.travel390 = await lastVisibleShears(page);

async function planState(page) {
  return page.evaluate(() => {
    const radios = [...document.querySelectorAll('[role="radio"], input[type="radio"], ui-segmented button, [role="tab"]')].map((el) => ({
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      checked: el.getAttribute('aria-checked') || el.getAttribute('aria-pressed') || String(el.checked || false),
    }));
    const labels = [...document.querySelectorAll('label')].map((el) => el.textContent.trim()).slice(0, 24);
    return {
      h1: document.querySelector('h1')?.textContent?.trim(),
      url: location.pathname,
      labels,
      radios,
      destReady: !!document.querySelector('#city-0, input[name="city-0"]'),
      startReady: !!document.querySelector('input[name="start"]'),
      endReady: !!document.querySelector('input[name="end"]'),
      destVisible: (() => {
        const el = document.querySelector('#city-0, input[name="city-0"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })(),
      snippet: document.body.innerText.slice(0, 1100),
    };
  });
}

async function planGeom390(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (labels.includes('Hub') || labels.includes('Cancel'));
      });
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        bottom: Math.round(r.bottom), right: Math.round(r.right),
      };
    };
    const byLabel = (name) => {
      const lab = [...document.querySelectorAll('label')].find((el) => (el.textContent || '').trim().startsWith(name));
      const input = lab?.control || document.getElementById(lab?.htmlFor || '') || [...document.querySelectorAll('input')].find((el) => (el.getAttribute('aria-label') || '') === name);
      return { label: box(lab), input: box(input) };
    };
    const actions = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Save trip|Save draft|Cancel/.test((el.getAttribute('aria-label') || el.textContent || ''))).map(box);
    const returnDate = byLabel('Return date');
    const departure = byLabel('Departure date');
    const dest = byLabel('Destination');
    const overlap = (a, b) => a && b && a.y < b.bottom && a.bottom > b.y && a.x < b.right && (a.x + a.w) > b.x;
    return {
      dockTop: dockEl ? Math.round(dockEl.r.top) : null,
      dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [],
      dest, departure, returnDate, actions,
      returnCoveredByActions: actions.some((a) => overlap(returnDate.input, a) || overlap(returnDate.label, a)),
      snippet: document.body.innerText.slice(0, 1000),
    };
  });
}

// Travel Plan open
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot(page, 'plan-open-1280');
const plan1280 = await planState(page);
report.screens.plan1280 = plan1280;
const manual1280 = page.getByRole('button', { name: 'Manual', exact: true }).or(page.getByRole('radio', { name: 'Manual', exact: true }));
if (await manual1280.count()) {
  await manual1280.first().click();
  await page.locator('#city-0, input[name="city-0"]').first().waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  await shot(page, 'plan-manual-1280');
}
report.screens.planManual1280 = await planState(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'plan-open-390');
const planOpen390 = await planState(page);
report.screens.planOpen390 = planOpen390;
const manual390 = page.getByRole('button', { name: 'Manual', exact: true }).or(page.getByRole('radio', { name: 'Manual', exact: true }));
if (await manual390.count()) {
  await manual390.first().click();
  await page.locator('#city-0, input[name="city-0"]').first().waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
}
await shot(page, 'plan-manual-390');
const plan390 = await planGeom390(page);
const planManual390 = await planState(page);
report.screens.plan390 = { ...plan390, state: planManual390 };
report.defects.prev9 = { open: planOpen390, afterManual: plan390 };
report.defects.new1 = { d1280: plan1280, d390: planOpen390, afterManual1280: report.screens.planManual1280, afterManual390: planManual390 };
report.shears.plan390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
if (!(await page.locator('#city-0, input[name="city-0"]').count())) {
  const manualFill = page.getByRole('button', { name: 'Manual', exact: true }).or(page.getByRole('radio', { name: 'Manual', exact: true }));
  if (await manualFill.count()) {
    await manualFill.first().click();
    await page.locator('#city-0, input[name="city-0"]').first().waitFor({ timeout: 10000 }).catch(() => {});
  }
}
const destField = page.locator('#city-0, input[name="city-0"]').first();
if (await destField.count()) await destField.fill('Lisbon');
const dep = page.locator('input[name="start"]').first();
const ret = page.locator('input[name="end"]').first();
if (await dep.count()) await dep.fill('2026-10-29');
if (await ret.count()) await ret.fill('2026-11-02');
await page.waitForTimeout(500);
await shot(page, 'plan-filled-1280');
report.civil.travelPlan = await page.evaluate(() => ({
  snippet: document.body.innerText.slice(0, 1200),
  civil: (document.body.innerText.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,? [^\n]{0,40}/g) || []).slice(0, 10),
  nights: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+[^\n]{0,40}/g) || []).slice(0, 6),
}));

// --- Media ---
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/media');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'media-now-1280');
report.screens.mediaNow1280 = await measurePage(page);

await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'media-library-1280');
const mediaLib1280 = await measurePage(page);
const mediaSpines1280 = await page.evaluate(() => {
  const nodes = [...document.querySelectorAll('a, div, span, p, figcaption, h2, h3')];
  const spines = [];
  for (const el of nodes) {
    const t = (el.textContent || '').trim();
    if (!/Synthetic book/.test(t)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.width > 90) continue;
    spines.push({
      text: t.replace(/\s+/g, ' | ').slice(0, 80),
      inner: (el.innerText || '').slice(0, 80),
      cls: String(el.className || '').slice(0, 60),
      w: Math.round(r.width), h: Math.round(r.height),
      y: Math.round(r.y), bottom: Math.round(r.bottom),
      scrollH: el.scrollHeight, clientH: el.clientHeight,
      scrollW: el.scrollWidth, clientW: el.clientWidth,
      overflow: getComputedStyle(el).overflow,
      fractured: /Synthe\s*tic|tic book/.test(el.innerText || '') || ((el.innerText || '').includes('\n') && r.width < 50),
    });
  }
  spines.sort((a, b) => a.w - b.w);
  const lastVisible = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 200)
    .map((el) => ({ text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), y: Math.round(el.getBoundingClientRect().y), bottom: Math.round(el.getBoundingClientRect().bottom) }))
    .filter((x) => x.y < innerHeight)
    .sort((a, b) => b.bottom - a.bottom)[0] || null;
  return { spines: spines.slice(0, 20), lastVisible, h1: document.querySelector('h1')?.textContent?.trim(), saved: (document.body.innerText.match(/\d+ saved/) || [null])[0] };
});
report.screens.mediaLibrary1280 = { ...mediaLib1280, spines: mediaSpines1280 };
report.defects.prev13 = { d1280: mediaSpines1280 };
report.shears.mediaLibrary1280 = await lastVisibleShears(page);

const cover = page.locator('.art-title, .spine-title').filter({ hasText: /Synthetic book 179/ }).first();
if (await cover.count()) {
  await cover.scrollIntoViewIfNeeded().catch(() => {});
  const box = await cover.boundingBox();
  if (box) {
    await page.screenshot({
      path: `${out}/strict-e-media-cover-1280.png`,
      clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: Math.min(200, box.width + 16), height: Math.min(120, box.height + 16) },
    });
    log('SHOT media-cover-1280');
  }
}

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/media');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'media-now-390');
report.screens.mediaNow390 = await measurePage(page);

await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot(page, 'media-library-390');
const mediaLib390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const spines = [];
  for (const el of document.querySelectorAll('a, div, span, p, figcaption, h2, h3')) {
    const t = (el.textContent || '').trim();
    if (!/Synthetic book/.test(t)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.width > 90) continue;
    spines.push({
      text: t.replace(/\s+/g, ' | ').slice(0, 80),
      inner: (el.innerText || '').slice(0, 80),
      w: Math.round(r.width), h: Math.round(r.height),
      y: Math.round(r.y), bottom: Math.round(r.bottom),
      fractured: /Synthe\s*tic|tic book/.test(el.innerText || ''),
      shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
    });
  }
  const rows = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 180)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
        shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
        shearedFrame: r.top < vh && r.bottom > vh + 1,
      };
    }).filter((x) => x.y < vh);
  return { dockTop, spines: spines.slice(0, 20), rows, h1: document.querySelector('h1')?.textContent?.trim() };
});
report.defects.prev13.d390 = mediaLib390;
report.defects.new3 = mediaLib390;
report.screens.mediaLibrary390 = { ...(await measurePage(page)), geom: mediaLib390 };
report.shears.mediaLibrary390 = await lastVisibleShears(page);

const cover390 = page.locator('.art-title, .spine-title').filter({ hasText: /Synthetic book 179/ }).first();
if (await cover390.count()) {
  await cover390.scrollIntoViewIfNeeded().catch(() => {});
  const box = await cover390.boundingBox();
  if (box) {
    await page.screenshot({
      path: `${out}/strict-e-media-cover-390.png`,
      clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: Math.min(180, box.width + 16), height: Math.min(120, box.height + 16) },
    });
    log('SHOT media-cover-390');
  }
}

async function mediaDetailGeom(page) {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        const phone = labels.includes('Hub') && labels.includes('Apps');
        const edit = labels.includes('Cancel') && labels.some((t) => /Save/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit);
      });
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const dockLabels = dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [];
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width),
        shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
        shearedFrame: r.top < vh && r.bottom > vh + 1,
        inView: r.top >= 0 && r.bottom <= vh + 1,
      };
    };
    const findLabel = (names) => {
      const hits = [...document.querySelectorAll('label, h2, h3, p, legend, span, .rating-label')].filter((el) => {
        const t = (el.textContent || '').trim();
        return names.some((n) => t === n || t.startsWith(n));
      }).filter((el) => el.getBoundingClientRect().height > 0);
      hits.sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width);
      return hits[0] || null;
    };
    const note = document.querySelector('.detail-note-field, textarea[name="review"]') || findLabel(['Note (optional)', 'Note']);
    const progress = findLabel(['Progress']);
    const rating = document.querySelector('#media-rating-label, .rating-label') || findLabel(['Rating']);
    const tags = findLabel(['Tags']);
    const history = document.querySelector('.detail-history') || findLabel(['Status', 'Reading status', 'Watch status']);
    const save = [...document.querySelectorAll('button, ui-button')].find((el) => /Save changes/.test((el.getAttribute('aria-label') || el.textContent || '')));
    const radios = [...document.querySelectorAll('[role="radio"]')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim(),
        y: Math.round(r.y), bottom: Math.round(r.bottom),
        shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
      };
    });
    const order = [
      { name: 'note', ...box(note) },
      { name: 'progress', ...box(progress) },
      { name: 'rating', ...box(rating) },
      { name: 'tags', ...box(tags) },
      { name: 'history', ...box(history) },
      { name: 'save', ...box(save) },
    ];
    const ys = order.map((f) => f.y).filter((y) => y != null);
    const ordered = ys.length === 6 && ys.every((y, i) => i === 0 || y >= ys[i - 1]);
    return {
      h1: document.querySelector('h1')?.textContent?.trim(),
      url: location.pathname,
      dockTop,
      dockLabels,
      order,
      ordered,
      radios: radios.slice(0, 24),
      save: box(save),
      rating: box(rating),
      unsaved: /Unsaved/.test(document.body.innerText),
      snippet: document.body.innerText.slice(0, 1400),
      scrollH: document.documentElement.scrollHeight,
    };
  });
}

// Media detail
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
let detailHref = null;
const bookLink = page.locator('a[href*="/media/item/"]').filter({ hasText: /Synthetic book/ }).first();
const firstItem = page.locator('a[href*="/media/item/"]').first();
if (await bookLink.count()) {
  detailHref = await bookLink.getAttribute('href');
  await bookLink.click();
} else if (await firstItem.count()) {
  detailHref = await firstItem.getAttribute('href');
  await firstItem.click();
}
if (detailHref) {
  await page.locator('h1').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  await shot(page, 'media-detail-1280');
  report.held.mediaDetail1280 = await mediaDetailGeom(page);
  const half = page.getByRole('radio', { name: /0\.5/ }).first();
  if (await half.count()) {
    await half.click();
    await page.waitForTimeout(300);
    await shot(page, 'media-detail-half-1280');
    report.held.mediaDetailHalf1280 = await mediaDetailGeom(page);
  }
  report.defects.new5 = {
    d1280: report.held.mediaDetail1280?.save,
    half: report.held.mediaDetailHalf1280?.save,
    ordered1280: report.held.mediaDetail1280?.ordered,
    order1280: report.held.mediaDetail1280?.order,
  };
  report.shears.mediaDetail1280 = await lastVisibleShears(page);
}

await page.setViewportSize({ width: 390, height: 844 });
if (detailHref) {
  await goto(page, detailHref);
  await page.locator('h1').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  await shot(page, 'media-detail-390');
  report.held.mediaDetail390 = await mediaDetailGeom(page);
  report.defects.new4 = report.held.mediaDetail390;
  report.shears.mediaDetail390 = await lastVisibleShears(page);

  const noteField = page.locator('textarea[name="review"], .detail-note-field textarea').first();
  if (await noteField.count()) {
    await noteField.click();
    await page.waitForTimeout(400);
    await shot(page, 'media-detail-focus-390');
    report.held.mediaDetailFocus390 = await mediaDetailGeom(page);
  }
}

// --- Town ---
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town');
await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(800);
await shot(page, 'town-1280');
const town1280 = await measurePage(page);
const town1280Geom = await page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1,
    };
  };
  const names = ['Music bar', 'Arcade', 'Clinic', 'Gym', 'Library', 'Hall', 'Home', 'Workshop'];
  const rows = {};
  for (const name of names) {
    const hits = [...document.querySelectorAll('a, button, li, div, span')].filter((el) => (el.textContent || '').trim() === name || (el.getAttribute('aria-label') || '') === name);
    hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    rows[name] = hits[0] ? box(hits[0]) : null;
  }
  const habitHits = [...document.querySelectorAll('a, li, button, div')].filter((el) => /Synthetic habit/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 40)
    .map(box)
    .filter((b) => b.y < innerHeight)
    .sort((a, b) => b.bottom - a.bottom);
  const map = document.querySelector('canvas, svg.town-map, .town-map, [class*="district"], [class*="map"]');
  return {
    rows,
    lastHabit: habitHits[0] || null,
    map: map ? box(map) : null,
    snippet: document.body.innerText.slice(0, 900),
  };
});
report.screens.town1280 = { ...town1280, geom: town1280Geom };
report.defects.prev10 = { rows: town1280Geom.rows, lastHabit: town1280Geom.lastHabit };
report.shears.town1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town');
await page.getByText(/checked|habit/i).first().waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(700);
await shot(page, 'town-390');
const town390 = await measurePage(page);
const town390Geom = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width),
      shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
      shearedFrame: r.top < vh && r.bottom > vh + 1,
    };
  };
  const names = ['Music bar', 'Arcade', 'Clinic', 'Gym'];
  const rows = {};
  for (const name of names) {
    const hits = [...document.querySelectorAll('a, button, li, div, span')].filter((el) => (el.textContent || '').trim() === name);
    hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    rows[name] = hits[0] ? box(hits[0]) : null;
  }
  const map = document.querySelector('canvas, svg.town-map, .town-map, [class*="district"], [class*="map"]');
  return {
    dockTop,
    rows,
    map: map ? box(map) : null,
    snippet: document.body.innerText.slice(0, 900),
    checked: (document.body.innerText.match(/\d of 6[^\n]*/g) || []).slice(0, 4),
  };
});
report.screens.town390 = { ...town390, geom: town390Geom };
report.defects.prev11 = town390Geom;
report.dock.town390 = town390Geom;
report.shears.town390 = await lastVisibleShears(page);

// --- Clinic ---
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town/clinic');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 30000 }).catch(() => {});
await page.waitForTimeout(500);
await shot(page, 'clinic-1280');
const clinic1280 = await measurePage(page);
const clinicGeom = await page.evaluate(() => ({
  snippet: document.body.innerText.slice(0, 1200),
  measured: (document.body.innerText.match(/Measured on[^\n]{0,40}|2026-10-29|Thursday, 29 October 2026|December[^\n]{0,30}/g) || []).slice(0, 10),
  dateInputs: [...document.querySelectorAll('input[type="date"]')].map((el) => ({ value: el.value, label: el.labels?.[0]?.textContent?.trim() })),
  addWeight: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Add weight/.test(el.textContent || '')).map((el) => {
    const r = el.getBoundingClientRect();
    return { y: Math.round(r.y), bottom: Math.round(r.bottom), text: (el.textContent || '').trim() };
  }),
}));
report.screens.clinic1280 = { ...clinic1280, geom: clinicGeom };
report.civil.clinic = clinicGeom;
report.shears.clinic1280 = await lastVisibleShears(page);

const addWeight = page.getByRole('button', { name: 'Add weight' });
if (await addWeight.count()) {
  const addHost = page.locator('ui-button').filter({ hasText: /^Add weight$/ }).first();
  if (await addHost.count()) await clickInner(addHost);
  else await addWeight.click();
  await page.waitForTimeout(400);
  const weight = page.getByLabel(/^Weight$/i).first();
  if (await weight.count()) await weight.fill('168.4');
  await shot(page, 'clinic-weight-1280');
  report.held.clinicWeight1280 = await page.evaluate(() => ({
    snippet: document.body.innerText.slice(0, 800),
    weight: [...document.querySelectorAll('input')].map((el) => el.value).find((v) => v === '168.4') || document.querySelector('input')?.value,
  }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.locator('app-health-entry-dialog').count()) {
    const dialogCancel = page.locator('app-health-entry-dialog').getByRole('button', { name: 'Cancel' });
    if (await dialogCancel.count()) await dialogCancel.click({ force: true });
  }
}

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town/clinic');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
await shot(page, 'clinic-390');
const clinic390 = await measurePage(page);
const clinic390Geom = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const items = [...document.querySelectorAll('a, button, ui-button, h1, h2')].filter((el) => /Add weight|Explore room|Clinic records|Save|Cancel/.test(el.textContent || '')).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      y: Math.round(r.y), bottom: Math.round(r.bottom),
      shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
    };
  });
  return { dockTop, items, snippet: document.body.innerText.slice(0, 800) };
});
report.screens.clinic390 = { ...clinic390, geom: clinic390Geom };
report.dock.clinic390 = clinic390Geom;
report.shears.clinic390 = await lastVisibleShears(page);

if (await page.getByRole('button', { name: 'Add weight' }).count()) {
  const addHost390 = page.locator('ui-button').filter({ hasText: /^Add weight$/ }).first();
  if (await addHost390.count()) await clickInner(addHost390);
  else await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(400);
  await shot(page, 'clinic-weight-390');
  report.held.clinicWeight390 = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5);
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const actions = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Save|Cancel/.test((el.textContent || '').trim())).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), visible: r.bottom > 0 && r.top < vh };
    });
    return { dockTop, actions };
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.locator('app-health-entry-dialog').count()) {
    const dialogCancel = page.locator('app-health-entry-dialog').getByRole('button', { name: 'Cancel' });
    if (await dialogCancel.count()) await dialogCancel.click({ force: true });
  }
}

// --- Pixels ---
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/pixels');
await page.locator('.year-grid, [role="grid"], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(800);
await shot(page, 'pixels-1280');
const pixels1280 = await measurePage(page);
const pixels1280Geom = await page.evaluate(() => {
  const vh = innerHeight;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      shearedFrame: r.top < vh && r.bottom > vh + 1,
    };
  };
  const openTown = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Open Town check-in/.test(el.textContent || el.getAttribute('aria-label') || ''));
  const legend = [...document.querySelectorAll('span, li, p, div')].filter((el) => {
    const t = (el.textContent || '').trim();
    return t === 'Less' || t === 'More' || t === 'Trip day';
  }).map(box);
  const selected = [...document.querySelectorAll('h2, h3, p, time, div')].filter((el) => /Thu, Oct 29, 2026|Oct 29, 2026/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 40).map(box);
  const year = document.querySelector('.year-grid, [role="grid"]');
  const cards = [...document.querySelectorAll('a, article, li, div, button')].filter((el) => /Town check-in · Synthetic habit/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 80)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedFrame: r.top < vh && r.bottom > vh + 1 };
    });
  const column = [...document.querySelectorAll('aside, section, div')].find((el) => /Thu, Oct 29, 2026/.test(el.textContent || '') && /Open this day|Open Town check-in|Nothing recorded/.test(el.textContent || '') && el.getBoundingClientRect().width < 420 && el.getBoundingClientRect().width > 200);
  return {
    openTown: openTown.map(box),
    legend,
    selected,
    year: year ? box(year) : null,
    column: column ? box(column) : null,
    cards: cards.slice(0, 10),
    lastCard: cards.sort((a, b) => b.bottom - a.bottom)[0] || null,
    snippet: document.body.innerText.slice(0, 1600),
    stats: {
      active: (document.body.innerText.match(/Active days[^\n]{0,20}|\b308\b/) || [null])[0],
      longest: (document.body.innerText.match(/Longest run[^\n]{0,20}|\b302\b/) || [null])[0],
      trip: (document.body.innerText.match(/Trip days[^\n]{0,20}|\b33\b/) || [null])[0],
    },
  };
});
report.screens.pixels1280 = { ...pixels1280, geom: pixels1280Geom };
report.defects.prev12 = pixels1280Geom;
report.defects.new7 = { lastCard: pixels1280Geom.lastCard, cards: pixels1280Geom.cards, column: pixels1280Geom.column };
report.shears.pixels1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/pixels');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'pixels-390');
const pixels390 = await measurePage(page);
const pixels390Geom = await page.evaluate(() => {
  const monthSelect = document.querySelector('select[aria-label="Month view"]');
  const monthDays = [...document.querySelectorAll('[data-month-date], .month-days button')].map((el) => {
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60),
      date: el.getAttribute('data-month-date'),
      pressed: el.getAttribute('aria-pressed'),
      w: Math.round(r.width), h: Math.round(r.height),
      y: Math.round(r.y), bottom: Math.round(r.bottom),
      under44: r.width < 44 || r.height < 44,
    };
  });
  const yearCells = [...document.querySelectorAll('.year-grid button, [role="gridcell"]')].slice(0, 8).map((el) => {
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
  });
  const octoberHeading = [...document.querySelectorAll('h2, h3, option, select, p, div')].filter((el) => /October/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 40)
    .slice(0, 8)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, text: el.textContent.trim().slice(0, 40), y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width), selected: el.selected };
    });
  return {
    monthSelect: monthSelect ? { value: monthSelect.value, selected: monthSelect.options[monthSelect.selectedIndex]?.text, y: Math.round(monthSelect.getBoundingClientRect().y) } : null,
    monthDays: monthDays.slice(0, 40),
    monthDayCount: monthDays.length,
    minDay: monthDays.reduce((m, d) => Math.min(m, d.w, d.h), 999),
    under44: monthDays.filter((d) => d.under44),
    selectedDay: monthDays.find((d) => d.pressed === 'true') || null,
    yearCells,
    octoberHeading,
    snippet: document.body.innerText.slice(0, 1200),
    h1: document.querySelector('h1')?.textContent?.trim(),
  };
});
report.screens.pixels390 = { ...pixels390, geom: pixels390Geom };
report.defects.new2 = pixels390Geom;
report.shears.pixels390 = await lastVisibleShears(page);

if (pixels390Geom.monthDayCount === 0) {
  const octoberOpt = page.locator('select[aria-label="Month view"]');
  if (await octoberOpt.count()) {
    await octoberOpt.selectOption({ label: 'October' }).catch(() => {});
    await page.waitForTimeout(400);
    await shot(page, 'pixels-390-october');
    report.screens.pixels390October = await page.evaluate(() => {
      const monthDays = [...document.querySelectorAll('[data-month-date], .month-days button')].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60),
          date: el.getAttribute('data-month-date'),
          pressed: el.getAttribute('aria-pressed'),
          w: Math.round(r.width), h: Math.round(r.height),
        };
      });
      return { monthDays: monthDays.slice(0, 40), count: monthDays.length, selected: monthDays.find((d) => d.pressed === 'true') || null };
    });
  }
} else {
  await shot(page, 'pixels-390-october');
}

// --- Settings ---
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/settings');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'settings-1280');
report.screens.settings1280 = { ...(await measurePage(page)), snippet: (await page.locator('body').innerText()).slice(0, 1200) };
report.shears.settings1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/settings');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'settings-390');
const settings390 = await measurePage(page);
const settings390Geom = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const notes = [...document.querySelectorAll('a, button, li, div')].filter((el) => (el.textContent || '').trim() === 'Notes' || /^Notes\b/.test((el.textContent || '').trim()));
  notes.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
  const n = notes[0];
  const r = n?.getBoundingClientRect();
  return {
    dockTop,
    notes: n ? { text: n.textContent.trim().slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 } : null,
    snippet: document.body.innerText.slice(0, 900),
  };
});
report.screens.settings390 = { ...settings390, geom: settings390Geom };
report.dock.settings390 = settings390Geom;
report.shears.settings390 = await lastVisibleShears(page);

await goto(page, '/hub');
await waitHubSettled(page);
const accountBtn = page.getByRole('button', { name: /synthetic|account|Synthetic/i }).first();
report.held.account390 = { found: await accountBtn.count() };
if (await accountBtn.count()) {
  await accountBtn.click();
  await page.waitForTimeout(300);
  await shot(page, 'hub-account-390');
  report.held.account390.menu = await page.evaluate(() => document.body.innerText.slice(0, 700));
}

report.townSummaryAfter = await (await page.request.get(api + '/api/town/summary')).json();

await context.close();

// --- Login ---
const loginCtx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'UTC',
});
const login = await loginCtx.newPage();
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.waitForTimeout(500);
await shot(login, 'login-1280');
const login1280 = await login.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim().slice(0, 80), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), cls: String(el.className || '').slice(0, 60) };
  };
  return {
    url: location.href,
    h1: document.querySelector('h1')?.textContent?.trim(),
    layout: box(document.querySelector('.auth-layout')),
    panel: box(document.querySelector('.login-panel')),
    intro: box(document.querySelector('.auth-intro')),
    shell: box(document.querySelector('.login-shell, #login-main')),
    snippet: document.body.innerText.slice(0, 800),
    nativeBtn: document.querySelectorAll('.btn').length,
  };
});
report.screens.login1280 = login1280;
report.defects.prev15 = login1280;

await login.keyboard.press('Tab');
await login.waitForTimeout(200);
const skipFocus = await login.evaluate(() => {
  const el = document.activeElement;
  const r = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return {
    tag: el.tagName,
    text: (el.textContent || '').trim(),
    href: el.getAttribute('href'),
    id: el.id,
    cls: String(el.className || ''),
    x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    outline: style.outline,
    outlineWidth: style.outlineWidth,
    outlineColor: style.outlineColor,
  };
});
await shot(login, 'login-skip-1280');
await login.keyboard.press('Enter');
await login.waitForTimeout(600);
await shot(login, 'login-skip-enter-1280');
const afterEnter = await login.evaluate(() => ({
  url: location.href,
  path: location.pathname + location.search + location.hash,
  h1: document.querySelector('h1')?.textContent?.trim(),
  active: document.activeElement?.id || document.activeElement?.tagName,
  activeText: (document.activeElement?.textContent || '').trim().slice(0, 40),
  snippet: document.body.innerText.slice(0, 400),
}));
report.defects.prev14 = { skipFocus, afterEnter };
report.held.loginSkip = { skipFocus, afterEnter };

await login.setViewportSize({ width: 390, height: 844 });
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.waitForTimeout(400);
await shot(login, 'login-390');
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
await shot(login, 'login-skip-390');
await login.keyboard.press('Enter');
await login.waitForTimeout(600);
await shot(login, 'login-skip-enter-390');
report.screens.login390 = await login.evaluate(() => ({
  url: location.href,
  path: location.pathname + location.search + location.hash,
  h1: document.querySelector('h1')?.textContent?.trim(),
  active: document.activeElement?.id || document.activeElement?.tagName,
  layout: (() => { const el = document.querySelector('.auth-layout'); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
  panel: (() => { const el = document.querySelector('.login-panel'); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
  skip: (() => { const el = document.activeElement; return { text: (el.textContent || '').trim(), href: el.getAttribute?.('href'), id: el.id }; })(),
}));

await loginCtx.close();
await browser.close();

await dump();
log('WROTE strict-e.json');
log('VAULT', report.vault);
log('AUTH', report.authMe);
log('TOWN', JSON.stringify({ today: report.townToday, before: report.townSummaryBefore.today_done, after: report.townSummaryAfter.today_done, streak: report.townSummaryAfter.longest_streak }));
log('PREV3', JSON.stringify(report.defects.prev3));
log('PREV4', JSON.stringify(report.defects.prev4));
log('PREV5', JSON.stringify({ dock: report.defects.prev5.dockTop, plan: report.defects.prev5.planATrip, free: report.defects.new6 }));
log('PREV6', JSON.stringify(report.defects.prev6));
log('PREV7', JSON.stringify({ d: report.defects.prev7.desktopDates, p: report.defects.prev7.phoneDates }));
log('PREV9', JSON.stringify({ covered: report.defects.prev9.afterManual.returnCoveredByActions, ret: report.defects.prev9.afterManual.returnDate, actions: report.defects.prev9.afterManual.actions }));
log('PREV10', JSON.stringify(report.defects.prev10));
log('PREV11', JSON.stringify(report.defects.prev11.rows));
log('PREV12', JSON.stringify({ open: report.defects.prev12.openTown, legend: report.defects.prev12.legend, last: report.defects.new7.lastCard }));
log('PREV13', JSON.stringify({ n: report.defects.prev13.d1280.spines.slice(0, 4), last: report.defects.prev13.d1280.lastVisible }));
log('PREV14', JSON.stringify(report.defects.prev14));
log('PREV15', JSON.stringify({ layout: report.defects.prev15.layout, panel: report.defects.prev15.panel }));
log('NEW1', JSON.stringify({ open1280: { dest: report.defects.new1.d1280.destReady, start: report.defects.new1.d1280.startReady, end: report.defects.new1.d1280.endReady, radios: report.defects.new1.d1280.radios }, open390: { dest: report.defects.new1.d390.destReady } }));
log('NEW2', JSON.stringify({ select: report.defects.new2.monthSelect, count: report.defects.new2.monthDayCount, min: report.defects.new2.minDay, selected: report.defects.new2.selectedDay, under: report.defects.new2.under44.length }));
log('NEW3', JSON.stringify({ dock: report.defects.new3.dockTop, rows: report.defects.new3.rows.slice(-4) }));
log('NEW4', JSON.stringify({ dock: report.defects.new4.dockTop, rating: report.defects.new4.rating, radios: report.defects.new4.radios?.slice(0, 6), order: report.defects.new4.order, ordered: report.defects.new4.ordered, focusDock: report.held.mediaDetailFocus390?.dockLabels }));
log('NEW5', JSON.stringify(report.defects.new5));
log('SHEARS', JSON.stringify(Object.fromEntries(Object.entries(report.shears).map(([k, v]) => [k, v.sheared?.slice(0, 4)]))));
