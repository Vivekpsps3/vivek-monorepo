import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const api = 'http://127.0.0.1:8000';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-apps';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const namedHabit = 'Synthetic habit 1';

const report = {
  capturedAt: new Date().toISOString(),
  timezone: 'UTC',
  hostDate: new Date().toString(),
  seedApplied: false,
  vault: null,
  namedHabit,
  screens: {},
  defects: {},
  dock: {},
  civil: {},
  held: {},
  shears: {},
};

function log(...args) { console.log(...args); }

async function shot(page, name) {
  await page.screenshot({ path: `${out}/strict-e-${name}.png`, fullPage: false });
  log('SHOT', name);
}

async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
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

async function unlock(page) {
  await goto(page, '/finance');
  const start = Date.now();
  while (Date.now() - start < 20000) {
    const url = page.url();
    const body = await page.locator('body').innerText().catch(() => '');
    if (url.includes('/vault/unlock') || /Unlock your vault/.test(body)) break;
    if (/Net worth/i.test(body) && /\$[0-9,]+\.\d{2}/.test(body)) {
      report.vault = 'already-open-or-home';
      return;
    }
    await page.waitForTimeout(200);
  }
  await shot(page, 'vault-unlock-1280');
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('form ui-button button, form button[type="submit"]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  report.vault = 'unlocked';
}

async function waitFinanceHome(page) {
  await goto(page, '/finance');
  const start = Date.now();
  while (Date.now() - start < 90000) {
    if (page.url().includes('/vault/')) {
      await unlock(page);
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

function dockInfo() {
  const vw = innerWidth;
  const vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"], footer')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      const phone = labels.includes('Hub') && labels.includes('Apps') && labels.includes('Find');
      const edit = labels.includes('Cancel') && labels.some((t) => /Save/.test(t));
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit);
    });
  return {
    dockTop: dockEl ? Math.round(dockEl.r.top) : null,
    dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [],
  };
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
        const edit = labels.includes('Cancel') && labels.some((t) => /Save/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit);
      });
    return {
      url: location.pathname + location.search + location.hash,
      vw, vh,
      scrollY: Math.round(scrollY),
      scrollH: document.documentElement.scrollHeight,
      dockTop: dockEl ? Math.round(dockEl.r.top) : null,
      dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [],
      h1: document.querySelector('h1')?.textContent?.trim() || null,
      nativeBtn: document.querySelectorAll('.btn').length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      bodyHead: document.body.innerText.slice(0, 2000),
      isoDate: new Date().toISOString().slice(0, 10),
      localDate: new Date().toString(),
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
        const edit = labels.includes('Cancel') && labels.some((t) => /Save/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit);
      });
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const limit = dockTop != null && vw < 760 ? dockTop : vh;
    const rows = [...document.querySelectorAll('a, button, ui-button, li, article, tr, [role="row"], [role="listitem"], label, p, h1, h2, h3')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        return { r, text, tag: el.tagName.toLowerCase() };
      })
      .filter(({ r, text }) => text && r.width > 24 && r.height >= 16 && r.top < vh && r.bottom > 0 && r.top < limit)
      .map(({ r, text, tag }) => ({
        text, tag,
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
        sheared: r.bottom > limit + 1 && r.top < limit,
      }))
      .filter((row) => row.sheared)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 12);
    return { vw, vh, dockTop, limit, sheared: rows };
  });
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
      hits.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      return hits[0] || null;
    };
    const note = document.querySelector('.detail-note-field, textarea[name="review"]') || findLabel(['Note (optional)', 'Note']);
    const progress = findLabel(['Progress']);
    const rating = document.querySelector('#media-rating-label, .rating-label') || findLabel(['Rating']);
    const tags = findLabel(['Tags']);
    const history = document.querySelector('.detail-history') || findLabel(['Status', 'Reading status']);
    const save = [...document.querySelectorAll('button, ui-button')].find((el) => /Save changes/.test((el.getAttribute('aria-label') || el.textContent || '')));
    const radios = [...document.querySelectorAll('[role="radio"]')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim(),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width),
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
    const ys = order.map((f) => f.y).filter((y) => typeof y === 'number');
    const ordered = ys.length === 6 && ys.every((y, i) => i === 0 || y >= ys[i - 1]);
    return {
      h1: document.querySelector('h1')?.textContent?.trim(),
      url: location.pathname,
      dockTop, dockLabels, order, ordered, radios: radios.slice(0, 24),
      save: box(save), rating: box(rating),
      unsaved: /Unsaved/.test(document.body.innerText),
      snippet: document.body.innerText.slice(0, 1600),
      scrollH: document.documentElement.scrollHeight,
      active: document.activeElement?.getAttribute('name') || document.activeElement?.tagName,
    };
  });
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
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
}));
report.authMe = (await page.request.get(api + '/api/auth/me', {
  headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
})).status();
report.townSummaryBefore = await (await page.request.get(api + '/api/town/summary', {
  headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
})).json();
report.townToday = report.townSummaryBefore.today;

await unlock(page);

// Hub 1280 geometry + named labels
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/hub');
const hubSettle = await waitHubSettled(page);
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(500);
await shot(page, 'hub-1280');
report.screens.hub1280 = {
  ...(await measurePage(page)),
  settle: hubSettle,
  geom: await page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        bottom: Math.round(r.bottom),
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
      streak: containsSmallest('Longest streak'),
      checkLabels: [...document.querySelectorAll('[aria-label^="Check in "], [aria-label^="Undo "]')].map((el) => el.getAttribute('aria-label')),
    };
  }),
};
report.shears.hub1280 = await lastVisibleShears(page);

// Recheck named check-in/undo quickly
const beforeSummary = await (await page.request.get(api + '/api/town/summary')).json();
const beforeText = await page.locator('body').innerText();
const namedCheck = page.locator(`[aria-label="Check in ${namedHabit}"]`).first();
if (await namedCheck.count()) {
  const inner = namedCheck.locator('button, a').first();
  if (await inner.count()) await inner.click();
  else await namedCheck.click();
}
await page.locator(`[aria-label="Undo ${namedHabit}"]`).first().waitFor({ timeout: 15000 });
await page.waitForTimeout(400);
await shot(page, 'hub-checkin-1280');
const afterCheckSummary = await (await page.request.get(api + '/api/town/summary')).json();
const afterCheckText = await page.locator('body').innerText();
const namedUndo = page.locator(`[aria-label="Undo ${namedHabit}"]`).first();
{
  const inner = namedUndo.locator('button, a').first();
  if (await inner.count()) await inner.click();
  else await namedUndo.click();
}
await page.locator(`[aria-label="Check in ${namedHabit}"]`).first().waitFor({ timeout: 15000 });
await page.waitForTimeout(500);
await shot(page, 'hub-after-undo-1280');
const afterUndoSummary = await (await page.request.get(api + '/api/town/summary')).json();
const afterUndoText = await page.locator('body').innerText();
report.defects.prev3 = {
  namedHabit,
  before: {
    habits: (beforeText.match(/\d of 6[^\n]*/g) || []).slice(0, 4),
    streak: (beforeText.match(/Longest streak:[^\n]*/g) || []).slice(0, 2),
    summary: { today: beforeSummary.today, today_done: beforeSummary.today_done, longest_streak: beforeSummary.longest_streak },
  },
  afterCheck: {
    habits: (afterCheckText.match(/\d of 6[^\n]*/g) || []).slice(0, 4),
    streak: (afterCheckText.match(/Longest streak:[^\n]*/g) || []).slice(0, 2),
    undoLabels: await page.evaluate(() => [...document.querySelectorAll('[aria-label^="Undo "]')].map((el) => el.getAttribute('aria-label'))),
    summary: { today: afterCheckSummary.today, today_done: afterCheckSummary.today_done, longest_streak: afterCheckSummary.longest_streak },
  },
  afterUndo: {
    habits: (afterUndoText.match(/\d of 6[^\n]*/g) || []).slice(0, 4),
    streak: (afterUndoText.match(/Longest streak:[^\n]*/g) || []).slice(0, 2),
    checkLabels: await page.evaluate(() => [...document.querySelectorAll('[aria-label^="Check in "]')].map((el) => el.getAttribute('aria-label'))),
    summary: { today: afterUndoSummary.today, today_done: afterUndoSummary.today_done, longest_streak: afterUndoSummary.longest_streak },
  },
};

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/hub');
await waitHubSettled(page);
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
await shot(page, 'hub-390');
report.screens.hub390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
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
      };
    };
    const plan = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Plan a trip/.test((el.getAttribute('aria-label') || el.textContent || ''))).map(box);
    const freeDay = [...document.querySelectorAll('p, span, div, li')].filter((el) => /Nothing scheduled through/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 80);
    freeDay.sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width);
    const habits = [...document.querySelectorAll('h2, h3')].find((el) => /Today/.test(el.textContent || '') && /habit/i.test(el.textContent || ''));
    const upNext = [...document.querySelectorAll('h2, h3')].find((el) => /Up next/i.test(el.textContent || ''));
    return {
      dockTop, planATrip: plan, freeDay: freeDay[0] ? box(freeDay[0]) : null,
      habitsY: habits ? Math.round(habits.getBoundingClientRect().y) : null,
      upNextY: upNext ? Math.round(upNext.getBoundingClientRect().y) : null,
    };
  }),
};
report.shears.hub390 = await lastVisibleShears(page);

// Finance
await page.setViewportSize({ width: 1280, height: 800 });
await waitFinanceHome(page);
await page.waitForTimeout(400);
await shot(page, 'finance-1280');
report.screens.finance1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const text = document.body.innerText;
    return {
      equation: (text.match(/\$[0-9,]+\.\d{2} holdings[\s\S]{0,100}/) || [null])[0],
      netWorth: (text.match(/Net worth[\s\S]{0,40}/) || [null])[0],
      comparison: (text.match(/Spending [^\n]+/) || [null])[0],
      week: (text.match(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+/) || [null])[0],
      dateInputs: [...document.querySelectorAll('input[type="date"]')].map((el) => ({
        label: el.labels?.[0]?.textContent?.trim() || el.id, value: el.value,
        parentText: (el.closest('label, .ui-field, div')?.innerText || '').replace(/\s+/g, ' ').slice(0, 180),
      })),
      resolvedCivil: (text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d+ [A-Z][a-z]+ \d{4}/g) || []),
      refresh: /Refresh prices/.test(text),
      quote: (text.match(/Quote date:[^\n]{0,40}|Balances [^\n]{0,40}/) || [null])[0],
      snippet: text.slice(0, 1800),
    };
  }),
};
report.shears.finance1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await waitFinanceHome(page);
await page.waitForTimeout(400);
await shot(page, 'finance-390');
report.screens.finance390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && [...el.querySelectorAll('a, button')].some((n) => (n.textContent || '').trim() === 'Hub'));
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const interesting = [...document.querySelectorAll('a, button, ui-button, h1, h2, p')].filter((el) => /Previous day|Next day|No posted|Calendar/.test((el.textContent || '').trim())).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 && r.top < vh };
    });
    return { dockTop, interesting };
  }),
};
report.shears.finance390 = await lastVisibleShears(page);

// Travel
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'travel-1280');
report.screens.travel1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1 };
    };
    return {
      showAll: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Show all/.test(el.textContent || '')).map(box),
      dates: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – \d+, \d{4}|[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+, \d{4}/g) || []).slice(0, 8),
      ages: (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 8),
      snippet: document.body.innerText.slice(0, 1200),
    };
  }),
};
report.shears.travel1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'travel-390');
report.screens.travel390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => ({
    dates: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – \d+, \d{4}|[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+, \d{4}/g) || []).slice(0, 8),
    ages: (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 8),
    snippet: document.body.innerText.slice(0, 1200),
  })),
};
report.shears.travel390 = await lastVisibleShears(page);

async function planState(page) {
  return page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim(),
    url: location.pathname,
    destReady: !!document.querySelector('#city-0, input[name="city-0"]'),
    startReady: !!document.querySelector('input[name="start"]'),
    endReady: !!document.querySelector('input[name="end"]'),
    destVisible: (() => { const el = document.querySelector('#city-0, input[name="city-0"]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
    radios: [...document.querySelectorAll('[role="radio"], button, ui-segmented *')].filter((el) => /Flight\/date|Calendar booking|Manual/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 24).slice(0, 8).map((el) => ({
      text: (el.textContent || '').trim(),
      pressed: el.getAttribute('aria-pressed') || el.getAttribute('aria-checked') || el.getAttribute('aria-selected'),
    })),
    snippet: document.body.innerText.slice(0, 900),
  }));
}

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'plan-open-1280');
report.screens.plan1280 = await planState(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'plan-open-390');
report.screens.planOpen390 = await planState(page);
await shot(page, 'plan-manual-390');
report.screens.plan390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, footer, [class*="dock"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (labels.includes('Hub') || labels.includes('Cancel') || labels.includes('Save trip'));
    });
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), x: Math.round(r.x), w: Math.round(r.width), right: Math.round(r.right) };
  };
  const byLabel = (name) => {
    const lab = [...document.querySelectorAll('label')].find((el) => (el.textContent || '').trim().startsWith(name));
    const input = lab?.control || document.getElementById(lab?.htmlFor || '');
    return { label: box(lab), input: box(input) };
  };
  const actions = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Save trip|Save draft|Cancel/.test((el.textContent || '').trim())).map(box);
  const returnDate = byLabel('Return date');
  const overlap = (a, b) => a && b && a.y < b.bottom && a.bottom > b.y && a.x < b.right && (a.x + a.w) > b.x;
  return {
    dockTop: dockEl ? Math.round(dockEl.r.top) : null,
    dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [],
    dest: byLabel('Destination'),
    departure: byLabel('Departure date'),
    returnDate,
    actions,
    returnCoveredByActions: actions.some((a) => overlap(returnDate.input, a) || overlap(returnDate.label, a)),
  };
});
report.shears.plan390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel/trips/new');
await page.locator('#city-0, input[name="city-0"]').first().waitFor({ timeout: 15000 });
await page.locator('#city-0, input[name="city-0"]').first().fill('Lisbon');
await page.locator('input[name="start"]').first().fill('2026-10-29');
await page.locator('input[name="end"]').first().fill('2026-11-02');
await page.waitForTimeout(400);
await shot(page, 'plan-filled-1280');
report.civil.travelPlan = await page.evaluate(() => ({
  snippet: document.body.innerText.slice(0, 1000),
  civil: (document.body.innerText.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,? [^\n]{0,40}/g) || []).slice(0, 8),
  nights: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+[^\n]{0,40}/g) || []).slice(0, 4),
}));

// Media
await goto(page, '/media');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'media-now-1280');
report.screens.mediaNow1280 = await measurePage(page);

await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot(page, 'media-library-1280');
report.screens.mediaLibrary1280 = {
  ...(await measurePage(page)),
  spines: await page.evaluate(() => {
    const spines = [];
    for (const el of document.querySelectorAll('a, div, span, p, figcaption')) {
      const t = (el.textContent || '').trim();
      if (!/Synthetic book/.test(t)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.width > 90) continue;
      spines.push({
        text: t.replace(/\s+/g, ' | ').slice(0, 80),
        inner: (el.innerText || '').slice(0, 80),
        cls: String(el.className || '').slice(0, 60),
        w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y),
        scrollH: el.scrollHeight, clientH: el.clientHeight,
        fractured: /Synthe\s*tic|tic book/.test(el.innerText || ''),
      });
    }
    spines.sort((a, b) => a.w - b.w);
    const lastVisible = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 200)
      .map((el) => ({ text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), y: Math.round(el.getBoundingClientRect().y), bottom: Math.round(el.getBoundingClientRect().bottom) }))
      .filter((x) => x.y < innerHeight)
      .sort((a, b) => b.bottom - a.bottom)[0] || null;
    return { spines: spines.slice(0, 16), lastVisible, saved: (document.body.innerText.match(/\d+ saved items/) || [null])[0] };
  }),
};
report.shears.mediaLibrary1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/media');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await shot(page, 'media-now-390');
report.screens.mediaNow390 = await measurePage(page);

await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'media-library-390');
report.screens.mediaLibrary390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && [...el.querySelectorAll('a, button')].some((n) => (n.textContent || '').trim() === 'Hub'));
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const rows = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 180)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1 };
      }).filter((x) => x.y < vh);
    return { dockTop, rows };
  }),
};
report.shears.mediaLibrary390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/media/library');
await page.locator('a[href*="/media/item/"]').filter({ hasText: /Synthetic book/ }).first().click();
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
const detailHref = new URL(page.url()).pathname;
await shot(page, 'media-detail-1280');
report.held.mediaDetail1280 = await mediaDetailGeom(page);
const half = page.getByRole('radio', { name: /0\.5/ }).first();
if (await half.count()) {
  await half.click();
  await page.waitForTimeout(250);
  await shot(page, 'media-detail-half-1280');
  report.held.mediaDetailHalf1280 = await mediaDetailGeom(page);
}
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(300);
await shot(page, 'media-detail-scrolled-1280');
report.held.mediaDetailScrolled1280 = await mediaDetailGeom(page);
report.shears.mediaDetail1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, detailHref);
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'media-detail-390');
report.held.mediaDetail390 = await mediaDetailGeom(page);
report.shears.mediaDetail390 = await lastVisibleShears(page);

const progress = page.locator('input[name="progress"]').first();
if (await progress.count()) {
  await progress.click();
  await page.waitForTimeout(400);
  await shot(page, 'media-detail-progress-focus-390');
  report.held.mediaDetailProgressFocus390 = await mediaDetailGeom(page);
}
const noteField = page.locator('textarea[name="review"]').first();
if (await noteField.count()) {
  await noteField.click();
  await page.waitForTimeout(300);
  await shot(page, 'media-detail-focus-390');
  report.held.mediaDetailFocus390 = await mediaDetailGeom(page);
}
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(300);
await shot(page, 'media-detail-scrolled-390');
report.held.mediaDetailScrolled390 = await mediaDetailGeom(page);

// Town
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town');
await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(700);
await shot(page, 'town-1280');
report.screens.town1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1 };
    };
    const names = ['Music bar', 'Arcade', 'Clinic', 'Gym'];
    const rows = {};
    for (const name of names) {
      const hits = [...document.querySelectorAll('a, button, li, div, span')].filter((el) => (el.textContent || '').trim() === name);
      hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
      rows[name] = hits[0] ? box(hits[0]) : null;
    }
    const habitHits = [...document.querySelectorAll('a, li, button, div')].filter((el) => /^Synthetic habit \d/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 50)
      .map(box).filter((b) => b.y < innerHeight).sort((a, b) => b.bottom - a.bottom);
    return { rows, lastHabit: habitHits[0] || null, snippet: document.body.innerText.slice(0, 800) };
  }),
};
report.shears.town1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town');
await page.getByText(/checked|habit/i).first().waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(600);
await shot(page, 'town-390');
report.screens.town390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && [...el.querySelectorAll('a, button')].some((n) => (n.textContent || '').trim() === 'Hub'));
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1 };
    };
    const names = ['Music bar', 'Arcade', 'Clinic', 'Gym', 'Library', 'Theater', 'Discoveries'];
    const rows = {};
    for (const name of names) {
      const hits = [...document.querySelectorAll('a, button, li, div, span, summary')].filter((el) => (el.textContent || '').trim() === name);
      hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
      rows[name] = hits[0] ? box(hits[0]) : null;
    }
    const lastVisible = [...document.querySelectorAll('a, button, li, summary, div')].filter((el) => {
      const t = (el.textContent || '').trim();
      const r = el.getBoundingClientRect();
      return t && r.width > 80 && r.height >= 20 && r.top < vh && r.bottom > 0 && r.top < (dockTop || vh);
    }).map(box).sort((a, b) => b.bottom - a.bottom)[0] || null;
    return {
      dockTop, rows, lastVisible,
      checked: (document.body.innerText.match(/\d of 6[^\n]*/g) || []).slice(0, 3),
      next: (document.body.innerText.match(/Next:[^\n]{0,40}/) || [null])[0],
      snippet: document.body.innerText.slice(0, 900),
    };
  }),
};
report.shears.town390 = await lastVisibleShears(page);

// Clinic
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town/clinic');
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 30000 });
await page.waitForTimeout(400);
await shot(page, 'clinic-1280');
report.screens.clinic1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => ({
    snippet: document.body.innerText.slice(0, 1200),
    measured: (document.body.innerText.match(/Measured on[^\n]{0,40}|10\/29\/2026|Thursday, 29 October 2026/g) || []).slice(0, 8),
    dateInputs: [...document.querySelectorAll('input[type="date"]')].map((el) => ({ value: el.value, max: el.max })),
  })),
};
await page.locator('ui-button').filter({ hasText: /^Add weight$/ }).first().locator('button').click();
await page.locator('app-health-entry-dialog').waitFor({ timeout: 10000 });
const dialogWeight = page.locator('app-health-entry-dialog input[name="weight"], app-health-entry-dialog input').filter({ hasNot: page.locator('[type="date"]') }).last();
if (await page.locator('app-health-entry-dialog input[type="number"], app-health-entry-dialog input[inputmode="decimal"]').count()) {
  await page.locator('app-health-entry-dialog input[type="number"], app-health-entry-dialog input[inputmode="decimal"]').first().fill('168.4');
} else {
  await page.locator('app-health-entry-dialog input:not([type="date"])').last().fill('168.4');
}
await shot(page, 'clinic-weight-1280');
report.held.clinicWeight1280 = await page.evaluate(() => ({
  values: [...document.querySelectorAll('app-health-entry-dialog input')].map((el) => ({ name: el.name, type: el.type, value: el.value })),
  snippet: document.body.innerText.slice(0, 700),
}));
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town/clinic');
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'clinic-390');
report.screens.clinic390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && [...el.querySelectorAll('a, button')].some((n) => (n.textContent || '').trim() === 'Hub'));
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const items = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Add weight|Explore room|Clinic records|^Save$|^Cancel$/.test((el.textContent || '').trim())).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 && r.top < vh };
    });
    return { dockTop, items, snippet: document.body.innerText.slice(0, 800) };
  }),
};
report.shears.clinic390 = await lastVisibleShears(page);
await page.locator('ui-button').filter({ hasText: /^Add weight$/ }).first().locator('button').click();
await page.locator('app-health-entry-dialog').waitFor({ timeout: 10000 });
await shot(page, 'clinic-weight-390');
report.held.clinicWeight390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dialog = document.querySelector('app-health-entry-dialog, [role="dialog"]');
  const dr = dialog?.getBoundingClientRect();
  const actions = [...document.querySelectorAll('app-health-entry-dialog button, [role="dialog"] button')].filter((el) => /Save|Cancel/.test((el.textContent || '').trim())).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), visible: r.bottom > 0 && r.top < vh, clipped: dr ? r.bottom > dr.bottom + 1 : false };
  });
  const inputs = [...document.querySelectorAll('app-health-entry-dialog input')].map((el) => {
    const r = el.getBoundingClientRect();
    return { name: el.name, type: el.type, value: el.value, y: Math.round(r.y), bottom: Math.round(r.bottom), clipped: dr ? r.bottom > dr.bottom + 1 || r.top < dr.top - 1 : false };
  });
  return { dialog: dr ? { y: Math.round(dr.y), bottom: Math.round(dr.bottom), h: Math.round(dr.height) } : null, actions, inputs };
});
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Pixels
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/pixels');
await page.locator('h1').first().waitFor({ timeout: 25000 });
await page.waitForTimeout(800);
await shot(page, 'pixels-1280');
report.screens.pixels1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vh = innerHeight;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), shearedFrame: r.top < vh && r.bottom > vh + 1 };
    };
    const cards = [...document.querySelectorAll('a, article, li, div, button')].filter((el) => /Town check-in · Synthetic habit/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 80)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedFrame: r.top < vh && r.bottom > vh + 1 };
      });
    const column = [...document.querySelectorAll('aside, section, div')].find((el) => /Thu, Oct 29, 2026/.test(el.textContent || '') && /Open this day|Open Town check-in|Nothing recorded/.test(el.textContent || '') && el.getBoundingClientRect().width < 420 && el.getBoundingClientRect().width > 200);
    return {
      openTown: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Open Town check-in/.test(el.textContent || '')).map(box),
      legend: ['Less', 'More', 'Trip day'].map((name) => {
        const el = [...document.querySelectorAll('span, li, p')].find((n) => (n.textContent || '').trim() === name);
        return el ? { name, ...box(el) } : { name, missing: true };
      }),
      selected: [...document.querySelectorAll('h2, h3, p, time')].filter((el) => /Thu, Oct 29, 2026/.test((el.textContent || '').trim())).map(box),
      year: box(document.querySelector('.year-grid, [role="grid"]')),
      column: column ? box(column) : null,
      cards,
      lastCard: [...cards].sort((a, b) => b.bottom - a.bottom)[0] || null,
      snippet: document.body.innerText.slice(0, 1600),
    };
  }),
};
report.shears.pixels1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/pixels');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'pixels-390');
report.screens.pixels390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const monthSelect = document.querySelector('select[aria-label="Month view"]');
    const monthDays = [...document.querySelectorAll('[data-month-date], .month-days button')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 70),
        date: el.getAttribute('data-month-date'),
        pressed: el.getAttribute('aria-pressed'),
        w: Math.round(r.width), h: Math.round(r.height),
        y: Math.round(r.y), bottom: Math.round(r.bottom),
        under44: r.width + 0.5 < 44 || r.height + 0.5 < 44,
      };
    });
    const yearButtons = [...document.querySelectorAll('.year-grid button, .year-overview button, [class*="year"] button')].slice(0, 6).map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
    });
    return {
      monthSelect: monthSelect ? { value: monthSelect.value, selected: monthSelect.options[monthSelect.selectedIndex]?.text } : null,
      monthDayCount: monthDays.length,
      monthDays: monthDays.slice(0, 40),
      minDay: monthDays.length ? Math.min(...monthDays.map((d) => Math.min(d.w, d.h))) : null,
      under44: monthDays.filter((d) => d.under44),
      selectedDay: monthDays.find((d) => d.pressed === 'true') || null,
      yearButtons,
      hasOctober: /October/.test(document.body.innerText),
      snippet: document.body.innerText.slice(0, 1400),
    };
  }),
};
report.shears.pixels390 = await lastVisibleShears(page);
if (report.screens.pixels390.geom.monthDayCount > 0) await shot(page, 'pixels-390-october');
else {
  const sel = page.locator('select[aria-label="Month view"]');
  if (await sel.count()) {
    await sel.selectOption({ label: 'October' }).catch(() => {});
    await page.waitForTimeout(400);
    await shot(page, 'pixels-390-october');
    report.screens.pixels390October = await page.evaluate(() => {
      const monthDays = [...document.querySelectorAll('[data-month-date], .month-days button')].map((el) => {
        const r = el.getBoundingClientRect();
        return { date: el.getAttribute('data-month-date'), w: Math.round(r.width), h: Math.round(r.height), pressed: el.getAttribute('aria-pressed') };
      });
      return { count: monthDays.length, min: monthDays.length ? Math.min(...monthDays.map((d) => Math.min(d.w, d.h))) : null, selected: monthDays.find((d) => d.pressed === 'true') || null };
    });
  }
}

// Settings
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
report.screens.settings390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && [...el.querySelectorAll('a, button')].some((n) => (n.textContent || '').trim() === 'Hub'));
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const notes = [...document.querySelectorAll('a, button, li, div')].filter((el) => (el.textContent || '').trim() === 'Notes' || /^Notes\b/.test((el.textContent || '').trim()));
    notes.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    const n = notes[0];
    const r = n?.getBoundingClientRect();
    return { dockTop, notes: n ? { text: n.textContent.trim().slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 } : null, snippet: document.body.innerText.slice(0, 900) };
  }),
};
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

// Login
const loginCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
const login = await loginCtx.newPage();
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.waitForTimeout(400);
await shot(login, 'login-1280');
report.screens.login1280 = await login.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
  };
  return {
    h1: document.querySelector('h1')?.textContent?.trim(),
    layout: box(document.querySelector('.auth-layout')),
    panel: box(document.querySelector('.login-panel')),
    intro: box(document.querySelector('.auth-intro')),
    nativeBtn: document.querySelectorAll('.btn').length,
    snippet: document.body.innerText.slice(0, 600),
  };
});
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
const skipFocus = await login.evaluate(() => {
  const el = document.activeElement;
  const r = el.getBoundingClientRect();
  return { tag: el.tagName, text: (el.textContent || '').trim(), href: el.getAttribute('href'), id: el.id, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
});
await shot(login, 'login-skip-1280');
await login.keyboard.press('Enter');
await login.waitForTimeout(500);
await shot(login, 'login-skip-enter-1280');
report.held.loginSkip1280 = {
  skipFocus,
  afterEnter: await login.evaluate(() => ({
    url: location.href,
    path: location.pathname + location.search + location.hash,
    h1: document.querySelector('h1')?.textContent?.trim(),
    active: document.activeElement?.id || document.activeElement?.tagName,
  })),
};

await login.setViewportSize({ width: 390, height: 844 });
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.waitForTimeout(300);
await shot(login, 'login-390');
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
await shot(login, 'login-skip-390');
const skip390 = await login.evaluate(() => ({ text: (document.activeElement?.textContent || '').trim(), href: document.activeElement?.getAttribute?.('href') }));
await login.keyboard.press('Enter');
await login.waitForTimeout(500);
await shot(login, 'login-skip-enter-390');
report.held.loginSkip390 = {
  skip: skip390,
  afterEnter: await login.evaluate(() => ({
    url: location.href,
    path: location.pathname + location.search + location.hash,
    h1: document.querySelector('h1')?.textContent?.trim(),
    active: document.activeElement?.id || document.activeElement?.tagName,
  })),
};
report.screens.login390 = await login.evaluate(() => ({
  h1: document.querySelector('h1')?.textContent?.trim(),
  layoutW: document.querySelector('.auth-layout') ? Math.round(document.querySelector('.auth-layout').getBoundingClientRect().width) : null,
}));

await loginCtx.close();
await browser.close();
await writeFile(`${out}/strict-e.json`, JSON.stringify(report, null, 2));
log('WROTE strict-e.json');
log('PREV3', JSON.stringify(report.defects.prev3));
log('HUB390', JSON.stringify(report.screens.hub390.geom));
log('FINANCE', JSON.stringify({ eq: report.screens.finance1280.geom.equation, civil: report.screens.finance1280.geom.resolvedCivil, dates: report.screens.finance1280.geom.dateInputs }));
log('TRAVEL', JSON.stringify({ show: report.screens.travel1280.geom.showAll, d: report.screens.travel1280.geom.dates, p: report.screens.travel390.geom.dates, ages: report.screens.travel1280.geom.ages }));
log('PLAN', JSON.stringify({ open: report.screens.plan1280, p390: report.screens.plan390 }));
log('MEDIA LIB', JSON.stringify({ last1280: report.screens.mediaLibrary1280.spines.lastVisible, rows390: report.screens.mediaLibrary390.geom.rows, spines: report.screens.mediaLibrary1280.spines.spines.slice(0, 4) }));
log('MEDIA DETAIL', JSON.stringify({ order1280: report.held.mediaDetail1280.order, ordered: report.held.mediaDetail1280.ordered, save: report.held.mediaDetail1280.save, d390: { rating: report.held.mediaDetail390.rating, dock: report.held.mediaDetail390.dockLabels, order: report.held.mediaDetail390.order }, focus: report.held.mediaDetailProgressFocus390?.dockLabels, scrolled: report.held.mediaDetailScrolled1280.order }));
log('TOWN', JSON.stringify({ d1280: report.screens.town1280.geom, d390: report.screens.town390.geom }));
log('PIXELS', JSON.stringify({ p1280: { open: report.screens.pixels1280.geom.openTown, legend: report.screens.pixels1280.geom.legend, last: report.screens.pixels1280.geom.lastCard, cards: report.screens.pixels1280.geom.cards }, p390: { select: report.screens.pixels390.geom.monthSelect, count: report.screens.pixels390.geom.monthDayCount, min: report.screens.pixels390.geom.minDay, selected: report.screens.pixels390.geom.selectedDay, under: report.screens.pixels390.geom.under44 } }));
log('CLINIC390', JSON.stringify(report.held.clinicWeight390));
log('SETTINGS', JSON.stringify(report.screens.settings390.geom));
log('LOGIN', JSON.stringify({ layout: report.screens.login1280.layout, skip: report.held.loginSkip1280, skip390: report.held.loginSkip390 }));
log('SHEARS', JSON.stringify(Object.fromEntries(Object.entries(report.shears).map(([k, v]) => [k, v.sheared]))));
log('TOWN AFTER', JSON.stringify({ today_done: report.townSummaryAfter.today_done, longest_streak: report.townSummaryAfter.longest_streak }));
