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
};

function log(...a) { console.log(...a); }

async function shot(page, name) {
  await page.screenshot({ path: `${out}/strict-d-${name}.png`, fullPage: false });
  log('SHOT', name);
}

async function clickInner(locator) {
  const inner = locator.locator('button, a, [role="button"], [role="radio"]').first();
  if (await inner.count()) await inner.click();
  else await locator.click();
}

async function dump() {
  await writeFile(`${out}/strict-d.json`, JSON.stringify(report, null, 2));
}

function geomFn() {
  const vw = innerWidth;
  const vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || '').slice(0, 80),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom), right: Math.round(r.right),
      shearedFrame: r.height > 0 && r.top < vh && r.bottom > vh + 1,
      shearedDock: dockTop != null && r.height > 0 && r.top < vh && r.bottom > dockTop + 1,
    };
  };
  const smallestExact = (needle) => {
    const hits = [...document.querySelectorAll('a, button, ui-button, li, p, span, h1, h2, h3, div, label, td, th, strong')]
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
  const allContaining = (needle) => [...document.querySelectorAll('a, button, ui-button, [role="radio"]')]
    .filter((el) => ((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ')).includes(needle))
    .map(box)
    .filter((b) => b && b.w > 0 && b.h > 0);
  return { vw, vh, dockTop, dockEl, box, smallestExact, allContaining };
}

async function pageMeta(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    return {
      url: location.pathname + location.search + location.hash,
      title: document.title,
      vw, vh,
      dockTop: dockEl ? Math.round(dockEl.r.top) : null,
      h1: document.querySelector('h1')?.textContent?.trim() || null,
      nativeBtn: document.querySelectorAll('.btn').length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      bodyHead: document.body.innerText.slice(0, 1600),
      isoDate: new Date().toISOString().slice(0, 10),
      localDate: new Date().toString(),
    };
  });
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1000);
  if (page.url().includes('/vault/setup') || /Create your vault/.test(await page.locator('body').innerText())) {
    const named = page.locator('#vault-passphrase');
    if (await named.count()) await named.fill(passphrase);
    else await page.getByLabel('Vault passphrase', { exact: true }).fill(passphrase);
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    await clickInner(page.locator('form ui-button').first());
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    report.vault = 'created';
  } else if (page.url().includes('/vault/unlock') || /Unlock your vault/.test(await page.locator('body').innerText())) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await clickInner(page.locator('form ui-button').first());
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    report.vault = 'unlocked';
  } else {
    report.vault = 'already-open';
  }
}

async function waitHub(page) {
  const start = Date.now();
  const samples = [];
  while (Date.now() - start < 15000) {
    const h1 = await page.locator('h1').first().innerText().catch(() => '');
    samples.push({ t: Date.now() - start, h1 });
    if (h1 && !/Checking dates/.test(h1)) return { ms: Date.now() - start, h1, samples };
    await page.waitForTimeout(50);
  }
  return { ms: Date.now() - start, h1: await page.locator('h1').first().innerText().catch(() => ''), samples };
}

async function waitFinance(page) {
  const start = Date.now();
  while (Date.now() - start < 60000) {
    if (page.url().includes('/vault/')) await unlock(page);
    const text = await page.locator('body').innerText();
    if (/Net worth/i.test(text) && /\$[0-9,]+\.\d{2}/.test(text) && !/Unlock your vault|Create your vault/.test(text)) return text;
    await page.waitForTimeout(300);
  }
  return page.locator('body').innerText();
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
report.townSummaryBefore = await (await page.request.get(api + '/api/town/summary')).json();
report.townToday = report.townSummaryBefore.today;

await unlock(page);

// Hub 1280
await page.setViewportSize({ width: 1280, height: 800 });
const hubStart = Date.now();
await page.goto(base + '/hub', { waitUntil: 'domcontentloaded' });
report.hubSettle1280 = await waitHub(page);
report.hubSettle1280.navMs = Date.now() - hubStart;
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
await shot(page, 'hub-1280');
report.hub1280 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        bottom: Math.round(r.bottom),
        shearedFrame: r.top < vh && r.bottom > vh + 1,
      };
    };
    const exact = (needle) => {
      const hits = [...document.querySelectorAll('a, button, ui-button, p, span, h1, h2, li, div, strong')]
        .filter((el) => ((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ') === needle));
      hits.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
      return hits[0] ? box(hits[0]) : null;
    };
    const shore = document.querySelector('.shoreline');
    const cut = document.querySelector('.soundings-cut');
    const pixels = [...document.querySelectorAll('a')].find((a) => /Open in Pixels/.test(a.textContent || ''));
    return {
      shoreline: box(shore),
      cut: box(cut),
      openInPixels: pixels ? { ...box(pixels), href: pixels.getAttribute('href') } : null,
      terraria: exact('Terraria-on-Sea'),
      lvMax: exact('Lv 10 · Max'),
      habitsDone: exact('4 of 6 habits done today') || exact('5 of 6 habits done today'),
      streak: exact('Longest streak: 4-day streak') || exact('Longest streak: 5-day streak'),
      plan: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Plan a trip/.test(el.getAttribute('aria-label') || el.textContent || '')).map(box),
      h1: box(document.querySelector('h1')),
      pins: [...document.querySelectorAll('.edition-aside a')].map(box),
    };
  }),
};

// Named check-in / Undo
report.undo = { namedHabit };
report.undo.before = {
  textHabits: ((await page.locator('body').innerText()).match(/\d of 6[^\n]*/g) || []).slice(0, 6),
  textStreak: ((await page.locator('body').innerText()).match(/Longest streak:[^\n]*/g) || []).slice(0, 4),
  summary: await (await page.request.get(api + '/api/town/summary')).json(),
};
const check = page.locator(`[aria-label="Check in ${namedHabit}"]`).first();
report.undo.checkFound = await check.count();
if (await check.count()) {
  const tag = await check.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'ui-button') await clickInner(check);
  else await check.click();
}
await page.locator(`[aria-label="Undo ${namedHabit}"]`).first().waitFor({ timeout: 15000 });
await page.waitForTimeout(400);
await shot(page, 'hub-checkin-1280');
report.undo.afterCheck = {
  textHabits: ((await page.locator('body').innerText()).match(/\d of 6[^\n]*/g) || []).slice(0, 6),
  textStreak: ((await page.locator('body').innerText()).match(/Longest streak:[^\n]*/g) || []).slice(0, 4),
  undoLabels: await page.locator('[aria-label^="Undo "]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))),
  summary: await (await page.request.get(api + '/api/town/summary')).json(),
};
const undo = page.locator(`[aria-label="Undo ${namedHabit}"]`).first();
report.undo.undoFound = await undo.count();
report.undo.undoLabel = await undo.getAttribute('aria-label');
{
  const tag = await undo.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'ui-button') await clickInner(undo);
  else await undo.click();
}
await page.locator(`[aria-label="Check in ${namedHabit}"]`).first().waitFor({ timeout: 15000 });
await page.waitForTimeout(500);
await shot(page, 'hub-after-undo-1280');
report.undo.afterUndo = {
  textHabits: ((await page.locator('body').innerText()).match(/\d of 6[^\n]*/g) || []).slice(0, 6),
  textStreak: ((await page.locator('body').innerText()).match(/Longest streak:[^\n]*/g) || []).slice(0, 4),
  checkLabels: await page.locator('[aria-label^="Check in "]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))),
  summary: await (await page.request.get(api + '/api/town/summary')).json(),
};
await dump();

// Hub 390
await page.setViewportSize({ width: 390, height: 844 });
const hub390Start = Date.now();
await page.goto(base + '/hub', { waitUntil: 'domcontentloaded' });
report.hubSettle390 = await waitHub(page);
report.hubSettle390.navMs = Date.now() - hub390Start;
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
await shot(page, 'hub-390');
report.hub390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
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
    const habits = [...document.querySelectorAll('h2')].find((el) => /Today/.test(el.textContent || '') && /habit/i.test(el.textContent || ''));
    const upNext = [...document.querySelectorAll('h2')].find((el) => /Up next/i.test(el.textContent || ''));
    return {
      dockTop,
      dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()) : [],
      plan: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Plan a trip/.test(el.getAttribute('aria-label') || el.textContent || '')).map(box),
      habitsY: habits ? Math.round(habits.getBoundingClientRect().y) : null,
      upNextY: upNext ? Math.round(upNext.getBoundingClientRect().y) : null,
    };
  }),
};

// Finance
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
await waitFinance(page);
await page.waitForTimeout(400);
await shot(page, 'finance-1280');
report.finance1280 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const text = document.body.innerText;
    const dateInputs = [...document.querySelectorAll('input[type="date"]')].map((el) => {
      const r = el.getBoundingClientRect();
      const field = el.closest('ui-field, label, .field, div');
      return {
        value: el.value,
        name: el.name,
        id: el.id,
        label: el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label'),
        y: Math.round(r.y),
        nearby: (field?.innerText || '').replace(/\s+/g, ' ').slice(0, 180),
      };
    });
    return {
      snippet: text.slice(0, 1800),
      netWorthLine: (text.match(/Net worth[\s\S]{0,40}/) || [null])[0],
      equation: (text.match(/\$[0-9,.]+ holdings \+ \$[0-9,.]+ other assets − \$[0-9,.]+ debts = \$[0-9,.]+[^\n]*/) || [null])[0],
      month: (text.match(/December|October|January|November/) || [null])[0],
      selectedDay: (text.match(/Dec \d+|Oct \d+/) || [null])[0],
      week: (text.match(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+/) || [null])[0],
      comparison: (text.match(/Spending [^\n]+/) || [null])[0],
      resolved: (text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d+ [A-Z][a-z]+ \d{4}/g) || []),
      dateInputs,
      refresh: /Refresh prices/.test(text),
      quote: (text.match(/Quote date:[^\n]*/) || [null])[0],
    };
  }),
};

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
await waitFinance(page);
await shot(page, 'finance-390');
report.finance390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
        y: Math.round(r.y), bottom: Math.round(r.bottom),
        shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
        shearedFrame: r.top < vh && r.bottom > vh + 1,
      };
    };
    return {
      dockTop,
      controls: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Previous day|Next day|Previous week|Next week|Calendar|No posted/.test(el.textContent || '')).map(box),
      noPosted: [...document.querySelectorAll('p, div, span')].filter((el) => (el.textContent || '').trim() === 'No posted rows on this day.').map(box)[0] || null,
      tabs: [...document.querySelectorAll('a')].filter((el) => /^(Home|Accounts|Holdings|Activity|Calendar|Bills|Pay|Planning|Imports)$/.test((el.textContent || '').trim())).map(box),
    };
  }),
};
await dump();

// Travel
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/travel', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot(page, 'travel-1280');
report.travel1280 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vh = innerHeight;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
        shearedFrame: r.top < vh && r.bottom > vh + 1,
      };
    };
    return {
      showAll: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Show all/.test(el.textContent || '')).map(box),
      dates: (document.body.innerText.match(/[A-Z][a-z]{2} \d+(?: – (?:[A-Z][a-z]{2} )?\d+)?, \d{4}/g) || []).slice(0, 10),
      ages: (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 10),
      snippet: document.body.innerText.slice(0, 1200),
    };
  }),
};

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/travel', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot(page, 'travel-390');
report.travel390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => ({
    dates: (document.body.innerText.match(/[A-Z][a-z]{2} \d+(?: – (?:[A-Z][a-z]{2} )?\d+)?, \d{4}/g) || []).slice(0, 10),
    ages: (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 10),
    snippet: document.body.innerText.slice(0, 1200),
  })),
};

// Plan
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/travel/trips/new', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'plan-open-1280');
report.planOpen1280 = await page.evaluate(() => ({
  destReady: !!document.querySelector('#city-0'),
  startReady: !!document.querySelector('input[name="start"]'),
  endReady: !!document.querySelector('input[name="end"]'),
  radios: [...document.querySelectorAll('[role="radio"]')].map((el) => ({ text: el.textContent.trim(), checked: el.getAttribute('aria-checked') })),
  snippet: document.body.innerText.slice(0, 700),
}));
await page.getByRole('radio', { name: 'Manual' }).click();
await page.locator('#city-0').waitFor({ timeout: 10000 });
await page.waitForTimeout(300);
await shot(page, 'plan-manual-1280');
report.planManual1280 = await page.evaluate(() => ({
  destReady: !!document.querySelector('#city-0'),
  startReady: !!document.querySelector('input[name="start"]'),
  endReady: !!document.querySelector('input[name="end"]'),
  snippet: document.body.innerText.slice(0, 900),
}));

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/travel/trips/new', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'plan-open-390');
report.planOpen390 = await page.evaluate(() => ({
  destReady: !!document.querySelector('#city-0'),
  startReady: !!document.querySelector('input[name="start"]'),
  endReady: !!document.querySelector('input[name="end"]'),
  radios: [...document.querySelectorAll('[role="radio"]')].map((el) => ({ text: el.textContent.trim(), checked: el.getAttribute('aria-checked') })),
  snippet: document.body.innerText.slice(0, 700),
}));
await page.getByRole('radio', { name: 'Manual' }).click();
await page.locator('#city-0').waitFor({ timeout: 10000 });
await page.waitForTimeout(400);
await shot(page, 'plan-manual-390');
report.planManual390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5);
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
    const input = lab?.control || document.querySelector(name === 'Destination city' ? '#city-0' : name === 'Departure date' ? 'input[name="start"]' : 'input[name="end"]');
    return { label: box(lab), input: box(input) };
  };
  const actions = [...document.querySelectorAll('button, a, ui-button')].filter((el) => /^(Save trip|Save draft|Cancel)$/.test((el.textContent || '').trim())).map(box);
  const returnDate = byLabel('Return date');
  const overlap = (a, b) => a && b && a.y < b.bottom && a.bottom > b.y && a.x < b.right && a.right > b.x;
  return {
    dockTop: dockEl ? Math.round(dockEl.r.top) : null,
    dest: byLabel('Destination city'),
    departure: byLabel('Departure date'),
    returnDate,
    actions,
    returnCoveredByActions: actions.some((a) => overlap(returnDate.input, a) || overlap(returnDate.label, a)),
    snippet: document.body.innerText.slice(0, 1000),
  };
});

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/travel/trips/new', { waitUntil: 'domcontentloaded' });
await page.getByRole('radio', { name: 'Manual' }).click();
await page.locator('#city-0').waitFor({ timeout: 10000 });
await page.locator('#city-0').fill('Lisbon');
await page.locator('input[name="start"]').fill('2026-10-29');
await page.locator('input[name="end"]').fill('2026-11-02');
await page.waitForTimeout(400);
await shot(page, 'plan-filled-1280');
report.planFilled = await page.evaluate(() => ({
  snippet: document.body.innerText.slice(0, 1200),
  civil: (document.body.innerText.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d+/g) || []),
  range: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+[^\n]{0,40}/g) || []),
}));
await dump();

// Media
await page.goto(base + '/media', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'media-now-1280');
report.mediaNow1280 = await pageMeta(page);

await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'media-library-1280');
report.mediaLibrary1280 = {
  meta: await pageMeta(page),
  spines: await page.evaluate(() => {
    const spines = [];
    for (const el of document.querySelectorAll('a, div, span, p, figcaption')) {
      const t = (el.textContent || '').trim();
      if (!/Synthetic book/.test(t)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.width > 90) continue;
      const inner = el.innerText || '';
      spines.push({
        text: t.replace(/\s+/g, ' ').slice(0, 80),
        inner: inner.slice(0, 80),
        w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y),
        scrollH: el.scrollHeight, clientH: el.clientHeight,
        scrollW: el.scrollWidth, clientW: el.clientWidth,
        midWord: /Synthe\s*tic|tic book/.test(inner),
        wrapped: inner.includes('\n'),
      });
    }
    spines.sort((a, b) => a.w - b.w);
    const rows = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book \d+/.test(el.textContent || '') && el.getBoundingClientRect().width > 200)
      .map((el) => ({ text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), y: Math.round(el.getBoundingClientRect().y), bottom: Math.round(el.getBoundingClientRect().bottom) }))
      .filter((x) => x.y < innerHeight);
    return { spines: spines.slice(0, 16), lastVisible: rows.sort((a, b) => b.bottom - a.bottom)[0] || null };
  }),
};

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/media', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await shot(page, 'media-now-390');
report.mediaNow390 = await pageMeta(page);

await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot(page, 'media-library-390');
report.mediaLibrary390 = {
  meta: await pageMeta(page),
  spines: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const spines = [];
    for (const el of document.querySelectorAll('a, div, span, p, figcaption')) {
      const t = (el.textContent || '').trim();
      if (!/Synthetic book/.test(t)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.width > 90) continue;
      const inner = el.innerText || '';
      spines.push({
        text: t.replace(/\s+/g, ' ').slice(0, 80),
        inner: inner.slice(0, 80),
        w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y), bottom: Math.round(r.bottom),
        scrollH: el.scrollHeight, clientH: el.clientHeight,
        midWord: /Synthe\s*tic|tic book/.test(inner),
        wrapped: inner.includes('\n'),
        shearedDock: dockTop != null && r.bottom > dockTop + 1 && r.top < vh,
      });
    }
    const lastRow = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 180)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 && r.top < vh };
      })
      .filter((x) => x.y < vh)
      .sort((a, b) => b.bottom - a.bottom)[0] || null;
    return { dockTop, spines: spines.slice(0, 16), lastRow };
  }),
};

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
const item = page.locator('a[href*="/media/item/"]').first();
const href = await item.getAttribute('href');
await item.click();
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'media-detail-1280');
report.mediaDetail1280 = await page.evaluate(() => {
  const save = [...document.querySelectorAll('button, ui-button')].find((el) => /Save changes/.test(el.textContent || ''));
  const r = save?.getBoundingClientRect();
  return {
    h1: document.querySelector('h1')?.textContent?.trim(),
    ratings: [...document.querySelectorAll('[role="radio"], button')].filter((el) => /^(0|0\.5|1|10)$/.test((el.textContent || '').trim()) || /0\.5/.test(el.getAttribute('aria-label') || '')).map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim()).slice(0, 24),
    save: save ? { text: save.textContent.trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), inView: r.top >= 0 && r.bottom <= innerHeight } : null,
    vh: innerHeight,
  };
});
const half = page.getByRole('radio', { name: /0\.5/ }).first();
if (await half.count()) {
  await half.click();
  await page.waitForTimeout(300);
  await shot(page, 'media-detail-half-1280');
  report.mediaDetailHalf1280 = await page.evaluate(() => {
    const save = [...document.querySelectorAll('button, ui-button')].find((el) => /Save changes/.test(el.textContent || ''));
    const r = save?.getBoundingClientRect();
    const checked = [...document.querySelectorAll('[role="radio"]')].find((el) => el.getAttribute('aria-checked') === 'true');
    return {
      checked: checked ? (checked.getAttribute('aria-label') || checked.textContent.trim()) : null,
      unsaved: /Unsaved/.test(document.body.innerText),
      save: save ? { y: Math.round(r.y), bottom: Math.round(r.bottom), inView: r.top >= 0 && r.bottom <= innerHeight + 1 } : null,
    };
  });
}

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + (href || '/media/item/180'), { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'media-detail-390');
report.mediaDetail390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const save = [...document.querySelectorAll('button, ui-button')].find((el) => /Save changes/.test(el.textContent || ''));
  const rating = [...document.querySelectorAll('h2, h3, legend, p')].find((el) => (el.textContent || '').trim() === 'Rating');
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim().slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 && r.top < vh, inView: r.bottom <= vh && r.top >= 0 };
  };
  return { dockTop, save: box(save), rating: box(rating), h1: document.querySelector('h1')?.textContent?.trim() };
});
await dump();

// Town
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(700);
await shot(page, 'town-1280');
report.town1280 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vh = innerHeight;
    const exact = (needle) => {
      const hits = [...document.querySelectorAll('a, button, li, div, span, strong')]
        .filter((el) => (el.textContent || '').trim() === needle || (el.getAttribute('aria-label') || '') === needle)
        .filter((el) => el.getBoundingClientRect().width > 0);
      hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
      const el = hits[0];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: needle, y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), shearedFrame: r.top < vh && r.bottom > vh + 1 };
    };
    const names = ['Music bar', 'Arcade', 'Clinic', 'Gym', 'Library', 'Home', 'Synthetic habit 4', 'Synthetic habit 5'];
    const rows = Object.fromEntries(names.map((n) => [n, exact(n)]));
    const map = document.querySelector('canvas, .town-map, [class*="district"]');
    const mr = map?.getBoundingClientRect();
    return { rows, map: mr ? { w: Math.round(mr.width), h: Math.round(mr.height), y: Math.round(mr.y) } : null, snippet: document.body.innerText.slice(0, 800) };
  }),
};

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
await page.getByText(/checked/i).first().waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(600);
await shot(page, 'town-390');
report.town390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const exact = (needle) => {
      const hits = [...document.querySelectorAll('a, button, li, div, span')]
        .filter((el) => (el.textContent || '').trim() === needle)
        .filter((el) => el.getBoundingClientRect().width > 0);
      hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
      const el = hits[0];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: needle, y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1, shearedFrame: r.top < vh && r.bottom > vh + 1 };
    };
    const map = document.querySelector('canvas, .town-map, [class*="district"]');
    const mr = map?.getBoundingClientRect();
    return {
      dockTop,
      rows: Object.fromEntries(['Clinic', 'Gym', 'Music bar', 'Arcade', 'Synthetic habit 2', 'Synthetic habit 3'].map((n) => [n, exact(n)])),
      map: mr ? { w: Math.round(mr.width), h: Math.round(mr.height) } : null,
      snippet: document.body.innerText.slice(0, 800),
    };
  }),
};

// Clinic
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/town/clinic', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
await shot(page, 'clinic-1280');
report.clinic1280 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => ({
    snippet: document.body.innerText.slice(0, 1100),
    date: [...document.querySelectorAll('input[type="date"]')].map((el) => el.value),
    civil: (document.body.innerText.match(/Thursday, 29 October 2026|Measured on[^\n]*/g) || []),
    noWeight: /No weight yet/.test(document.body.innerText),
  })),
};
await page.getByRole('button', { name: 'Add weight' }).click();
await page.waitForTimeout(400);
const dialogWeight = page.locator('[role="dialog"] input, app-health-entry-dialog input').nth(1);
if (await page.locator('[role="dialog"]').count()) {
  const inputs = page.locator('[role="dialog"] input');
  const n = await inputs.count();
  for (let i = 0; i < n; i++) {
    const type = await inputs.nth(i).getAttribute('type');
    if (type !== 'date') await inputs.nth(i).fill('168.4');
  }
}
await shot(page, 'clinic-weight-1280');
report.clinicWeight1280 = await page.evaluate(() => ({
  dialog: !!document.querySelector('[role="dialog"]'),
  snippet: (document.querySelector('[role="dialog"]')?.innerText || document.body.innerText).slice(0, 700),
}));
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/town/clinic', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'clinic-390');
report.clinic390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const items = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Add weight|Save|Cancel|Explore|Clinic records/.test(el.textContent || '')).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1 };
    });
    return { dockTop, items, snippet: document.body.innerText.slice(0, 800) };
  }),
};
if (await page.getByRole('button', { name: 'Add weight' }).count()) {
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(400);
  await shot(page, 'clinic-weight-390');
  report.clinicWeight390 = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const actions = [...(dialog || document).querySelectorAll('button, ui-button')].filter((el) => /Save|Cancel/.test(el.textContent || '')).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), visible: r.height > 0 && r.top < innerHeight && r.bottom > 0 };
    });
    return { dialog: !!dialog, actions };
  });
  await page.keyboard.press('Escape');
}
await dump();

// Pixels
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/pixels', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot(page, 'pixels-1280');
report.pixels1280 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vh = innerHeight;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), shearedFrame: r.top < vh && r.bottom > vh + 1 };
    };
    const openTown = [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Open Town check-in/.test(el.textContent || ''));
    const legendExact = (needle) => {
      const hits = [...document.querySelectorAll('span, li, p, div')].filter((el) => (el.textContent || '').trim() === needle);
      hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
      return hits[0] ? box(hits[0]) : null;
    };
    const selected = [...document.querySelectorAll('h2, h3, p, time, div, span')].filter((el) => /Thu, Oct 29, 2026/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 40).map(box);
    const year = document.querySelector('.year-grid, [role="grid"]');
    return {
      openTown: openTown.map(box),
      less: legendExact('Less'),
      more: legendExact('More'),
      tripDay: legendExact('Trip day'),
      selected,
      year: year ? box(year) : null,
      snippet: document.body.innerText.slice(0, 1400),
    };
  }),
};

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/pixels', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
await shot(page, 'pixels-390');
report.pixels390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const day29 = [...document.querySelectorAll('button, [role="gridcell"], td')].filter((el) => (el.textContent || '').trim() === '29' || (el.getAttribute('aria-label') || '').includes('October 29') || (el.getAttribute('aria-label') || '').includes('Oct 29'));
    return {
      days: day29.slice(0, 6).map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 50), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y), selected: el.getAttribute('aria-selected') || el.getAttribute('aria-current') || el.className };
      }),
      snippet: document.body.innerText.slice(0, 900),
    };
  }),
};

// Settings
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/settings', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await shot(page, 'settings-1280');
report.settings1280 = { meta: await pageMeta(page) };

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/settings', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await shot(page, 'settings-390');
report.settings390 = {
  meta: await pageMeta(page),
  geom: await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const notes = [...document.querySelectorAll('a, li, div')].filter((el) => /^(Notes)\b/.test((el.textContent || '').trim()));
    notes.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    const n = notes[0];
    const r = n?.getBoundingClientRect();
    return {
      dockTop,
      notes: n ? { text: n.textContent.trim().slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 } : null,
      snippet: document.body.innerText.slice(0, 900),
    };
  }),
};

await page.goto(base + '/hub', { waitUntil: 'domcontentloaded' });
await waitHub(page);
const account = page.getByRole('button', { name: /synthetic/i }).first();
if (await account.count()) {
  await account.click();
  await page.waitForTimeout(300);
  await shot(page, 'hub-account-390');
  report.account390 = await page.evaluate(() => document.body.innerText.slice(0, 500));
}

report.townSummaryAfter = await (await page.request.get(api + '/api/town/summary')).json();
await context.close();

// Login
const loginCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
const login = await loginCtx.newPage();
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.waitForTimeout(400);
await shot(login, 'login-1280');
report.login1280 = await login.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), cls: String(el.className || '') };
  };
  return {
    url: location.href,
    h1: document.querySelector('h1')?.textContent?.trim(),
    layout: box(document.querySelector('.auth-layout')),
    panel: box(document.querySelector('.login-panel')),
    intro: box(document.querySelector('.auth-intro')),
    snippet: document.body.innerText.slice(0, 700),
  };
});
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
report.loginSkipFocus = await login.evaluate(() => {
  const el = document.activeElement;
  const r = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return {
    tag: el.tagName, text: (el.textContent || '').trim(), href: el.getAttribute('href'),
    y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    outline: style.outline, outlineWidth: style.outlineWidth,
  };
});
await shot(login, 'login-skip-1280');
await login.keyboard.press('Enter');
await login.waitForTimeout(700);
await shot(login, 'login-skip-enter-1280');
report.loginSkipEnter = await login.evaluate(() => ({
  url: location.href,
  path: location.pathname + location.search + location.hash,
  h1: document.querySelector('h1')?.textContent?.trim(),
  activeId: document.activeElement?.id || null,
  activeTag: document.activeElement?.tagName || null,
  snippet: document.body.innerText.slice(0, 400),
}));

await login.setViewportSize({ width: 390, height: 844 });
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await shot(login, 'login-390');
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
await shot(login, 'login-skip-390');
report.login390 = await login.evaluate(() => ({
  h1: document.querySelector('h1')?.textContent?.trim(),
  layoutW: Math.round(document.querySelector('.auth-layout')?.getBoundingClientRect().width || 0),
  panelW: Math.round(document.querySelector('.login-panel')?.getBoundingClientRect().width || 0),
  skip: { text: (document.activeElement?.textContent || '').trim(), href: document.activeElement?.getAttribute?.('href') },
}));

await loginCtx.close();
await browser.close();
await dump();
log('WROTE strict-d.json');
log('UNDO', JSON.stringify(report.undo.afterUndo?.summary && { done: report.undo.afterUndo.summary.today_done, streak: report.undo.afterUndo.summary.longest_streak, text: report.undo.afterUndo.textStreak }));
log('HUB4', JSON.stringify({ lv: report.hub1280.geom.lvMax, terraria: report.hub1280.geom.terraria, streak: report.hub1280.geom.streak }));
log('HUB5', JSON.stringify(report.hub390.geom));
log('FIN', JSON.stringify({ month: report.finance1280.geom.month, day: report.finance1280.geom.selectedDay, resolved: report.finance1280.geom.resolved, dates: report.finance1280.geom.dateInputs }));
log('TRAVEL', JSON.stringify({ show: report.travel1280.geom.showAll, dDates: report.travel1280.geom.dates, pDates: report.travel390.geom.dates, ages: report.travel1280.geom.ages }));
log('PLAN', JSON.stringify({ open: report.planOpen1280, man390: { covered: report.planManual390.returnCoveredByActions, ret: report.planManual390.returnDate, actions: report.planManual390.actions }, filled: report.planFilled.civil }));
log('MEDIA', JSON.stringify({ spines: report.mediaLibrary1280.spines.spines.slice(0, 4), save: report.mediaDetail1280.save, half: report.mediaDetailHalf1280, d390: report.mediaDetail390, lib390: report.mediaLibrary390.spines.lastRow }));
log('TOWN', JSON.stringify({ d1280: report.town1280.geom.rows, d390: report.town390.geom }));
log('PIXELS', JSON.stringify({ open: report.pixels1280.geom.openTown, less: report.pixels1280.geom.less, more: report.pixels1280.geom.more, trip: report.pixels1280.geom.tripDay, selected: report.pixels1280.geom.selected }));
log('LOGIN', JSON.stringify({ layout: report.login1280.layout, panel: report.login1280.panel, skip: report.loginSkipFocus, enter: report.loginSkipEnter }));
log('SETTINGS', JSON.stringify(report.settings390.geom));
