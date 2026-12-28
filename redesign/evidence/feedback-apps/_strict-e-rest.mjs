import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const api = 'http://127.0.0.1:8000';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-apps';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = {
  capturedAt: new Date().toISOString(),
  timezone: 'UTC',
  hostDate: new Date().toString(),
  seedApplied: false,
  vault: null,
  screens: {},
  held: {},
  shears: {},
};

function log(...a) { console.log(...a); }
async function shot(page, name) {
  await page.screenshot({ path: `${out}/strict-e-${name}.png`, fullPage: false });
  log('SHOT', name);
}
async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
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
  await page.locator('#vault-passphrase').fill(passphrase);
  await page.locator('form ui-button button, form button[type="submit"]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  report.vault = 'unlocked';
}

async function measurePage(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], footer')]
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
      dockTop: dockEl ? Math.round(dockEl.r.top) : null,
      dockLabels: dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [],
      h1: document.querySelector('h1')?.textContent?.trim() || null,
      nativeBtn: document.querySelectorAll('.btn').length,
      bodyHead: document.body.innerText.slice(0, 2000),
      isoDate: new Date().toISOString().slice(0, 10),
    };
  });
}

async function lastVisibleShears(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"], footer')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        const phone = labels.includes('Hub') && labels.includes('Apps');
        const edit = labels.includes('Cancel') && labels.some((t) => /Save/.test(t));
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (phone || edit);
      });
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const limit = dockTop != null && vw < 760 ? dockTop : vh;
    const sheared = [...document.querySelectorAll('a, button, ui-button, li, article, label, p, h1, h2, h3, summary')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        return { text, y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), sheared: r.bottom > limit + 1 && r.top < limit && r.top < vh };
      })
      .filter((row) => row.text && row.w > 24 && row.h >= 16 && row.sheared)
      .sort((a, b) => b.bottom - a.bottom)
      .slice(0, 12);
    return { vw, vh, dockTop, limit, sheared };
  });
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
report.browserDate = await page.evaluate(() => ({ iso: new Date().toISOString().slice(0, 10), local: new Date().toString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }));
report.authMe = (await page.request.get(api + '/api/auth/me', { headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' } })).status();
report.townSummaryBefore = await (await page.request.get(api + '/api/town/summary', { headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' } })).json();
await unlock(page);

async function boxAll(page, names) {
  return page.evaluate((names) => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && [...el.querySelectorAll('a, button')].some((n) => ['Hub', 'Cancel'].includes((n.textContent || '').trim())));
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        bottom: Math.round(r.bottom),
        shearedFrame: r.top < vh && r.bottom > vh + 1,
        shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1,
      };
    };
    const smallest = (needle) => {
      const hits = [...document.querySelectorAll('a, button, ui-button, li, p, span, h1, h2, h3, div, label, summary')]
        .filter((el) => ((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ') === needle) || ((el.textContent || '').trim() === needle))
        .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);
      hits.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
      return hits[0] ? box(hits[0]) : null;
    };
    const contains = (needle) => {
      const hits = [...document.querySelectorAll('a, button, ui-button, p, span, div, li')]
        .filter((el) => (el.textContent || '').includes(needle) && el.getBoundingClientRect().width > 0);
      hits.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
      return hits[0] ? box(hits[0]) : null;
    };
    const out = { dockTop };
    for (const name of names) out[name] = smallest(name) || contains(name);
    return out;
  }, names);
}

// Recapture geometry for already-shot screens
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/hub');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
report.screens.hub1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1 };
    };
    const contains = (needle) => {
      const hits = [...document.querySelectorAll('a, button, ui-button, p, span, div, h1, h2')].filter((el) => (el.textContent || '').includes(needle));
      hits.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
      return hits[0] ? box(hits[0]) : null;
    };
    const shore = document.querySelector('.shoreline, [class*="shore"]');
    const cut = document.querySelector('.soundings-cut');
    const pixels = [...document.querySelectorAll('a')].find((a) => /Open in Pixels/.test(a.textContent || ''));
    return {
      shoreline: box(shore), cut: box(cut),
      openInPixels: pixels ? { ...box(pixels), href: pixels.getAttribute('href') } : null,
      terraria: contains('Terraria-on-Sea'), lvMax: contains('Lv 10 · Max'), streak: contains('Longest streak'),
      habits: contains('of 6'),
      checkLabels: [...document.querySelectorAll('[aria-label^="Check in "], [aria-label^="Undo "]')].map((el) => el.getAttribute('aria-label')),
    };
  }),
};
report.shears.hub1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/hub');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
report.screens.hub390 = { ...(await measurePage(page)), geom: await boxAll(page, ['Plan a trip', 'Nothing scheduled through Sunday', 'Today’s habits', 'Up next']) };
report.shears.hub390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/finance');
{
  const start = Date.now();
  while (Date.now() - start < 60000) {
    const t = await page.locator('body').innerText();
    if (/Net worth/i.test(t) && /\$[0-9,]+\.\d{2}/.test(t) && !/Unlock your vault/.test(t)) break;
    if (page.url().includes('/vault/')) await unlock(page);
    await page.waitForTimeout(300);
  }
}
report.screens.finance1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => {
    const text = document.body.innerText;
    return {
      equation: (text.match(/\$[0-9,]+\.\d{2} holdings[\s\S]{0,110}/) || [null])[0],
      comparison: (text.match(/Spending [^\n]+/) || [null])[0],
      dateInputs: [...document.querySelectorAll('input[type="date"]')].map((el) => ({ value: el.value, parent: (el.closest('div')?.innerText || '').replace(/\s+/g, ' ').slice(0, 160) })),
      resolvedCivil: (text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d+ [A-Z][a-z]+ \d{4}/g) || []),
      snippet: text.slice(0, 1600),
    };
  }),
};
report.shears.finance1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/finance');
{
  const start = Date.now();
  while (Date.now() - start < 60000) {
    const t = await page.locator('body').innerText();
    if (/Net worth/i.test(t) && /\$[0-9,]+\.\d{2}/.test(t)) break;
    await page.waitForTimeout(300);
  }
}
report.screens.finance390 = { ...(await measurePage(page)), geom: await boxAll(page, ['Previous day', 'Next day', 'No posted rows on this day.', 'Calendar']) };
report.shears.finance390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
report.screens.travel1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => ({
    showAll: [...document.querySelectorAll('a, button, ui-button')].filter((el) => /Show all/.test(el.textContent || '')).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedFrame: r.bottom > innerHeight + 1 };
    }),
    dates: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – \d+, \d{4}|[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+, \d{4}/g) || []).slice(0, 8),
    ages: (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 8),
  })),
};
report.shears.travel1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
report.screens.travel390 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => ({
    dates: (document.body.innerText.match(/[A-Z][a-z]{2} \d+ – \d+, \d{4}|[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+, \d{4}/g) || []).slice(0, 8),
    ages: (document.body.innerText.match(/\d+ days ago/g) || []).slice(0, 8),
  })),
};
report.shears.travel390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
report.screens.plan1280 = await page.evaluate(() => ({
  destReady: !!document.querySelector('#city-0, input[name="city-0"]'),
  startReady: !!document.querySelector('input[name="start"]'),
  endReady: !!document.querySelector('input[name="end"]'),
  snippet: document.body.innerText.slice(0, 700),
}));

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
report.screens.plan390 = await page.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || el.value || '').trim().slice(0, 50), y: Math.round(r.y), bottom: Math.round(r.bottom), x: Math.round(r.x), w: Math.round(r.width), right: Math.round(r.right) };
  };
  const byLabel = (name) => {
    const lab = [...document.querySelectorAll('label')].find((el) => (el.textContent || '').trim().startsWith(name));
    return { label: box(lab), input: box(lab?.control) };
  };
  const actions = [...document.querySelectorAll('button, ui-button')].filter((el) => /Save trip|Save draft|Cancel/.test((el.textContent || '').trim())).map(box);
  const ret = byLabel('Return date');
  const overlap = (a, b) => a && b && a.y < b.bottom && a.bottom > b.y && a.x < b.right && (a.x + a.w) > b.x;
  return {
    destReady: !!document.querySelector('#city-0'),
    startReady: !!document.querySelector('input[name="start"]'),
    endReady: !!document.querySelector('input[name="end"]'),
    dest: byLabel('Destination'), departure: byLabel('Departure date'), returnDate: ret, actions,
    returnCoveredByActions: actions.some((a) => overlap(ret.input, a)),
    snippet: document.body.innerText.slice(0, 700),
  };
});
report.shears.plan390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
report.screens.mediaLibrary1280 = {
  ...(await measurePage(page)),
  spines: await page.evaluate(() => {
    const spines = [];
    for (const el of document.querySelectorAll('.art-title, .spine-title, span, p, div')) {
      const t = (el.textContent || '').trim();
      if (!/^Synthetic book \d+$/.test(t) && !/Synthetic book/.test(t)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.width > 90) continue;
      spines.push({ text: t, inner: el.innerText, cls: String(el.className || '').slice(0, 50), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y), fractured: /Synthe\s*tic/.test(el.innerText || '') });
    }
    spines.sort((a, b) => a.w - b.w);
    return spines.slice(0, 12);
  }),
};
report.shears.mediaLibrary1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
report.screens.mediaLibrary390 = {
  ...(await measurePage(page)),
  rows: await page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav')].map((el) => el.getBoundingClientRect()).find((r) => r.height > 36 && r.bottom > innerHeight - 90 && r.width > innerWidth * 0.6);
    const dockTop = dock ? Math.round(dock.top) : null;
    return {
      dockTop,
      rows: [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 180)
        .map((el) => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < innerHeight && r.bottom > dockTop + 1 }; })
        .filter((x) => x.y < innerHeight),
    };
  }),
};
report.shears.mediaLibrary390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/media/library');
const href = await page.locator('a[href*="/media/item/"]').filter({ hasText: /Synthetic book/ }).first().getAttribute('href');
await goto(page, href);
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
async function detailGeom(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dockEl = [...document.querySelectorAll('nav, footer, [class*="dock"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ el, r }) => {
        const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
        return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.5 && (labels.includes('Hub') || labels.includes('Cancel'));
      });
    const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
    const dockLabels = dockEl ? [...dockEl.el.querySelectorAll('a, button')].map((el) => (el.textContent || '').trim()).filter(Boolean) : [];
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < vh && r.bottom > dockTop + 1, inView: r.top >= 0 && r.bottom <= vh + 1 };
    };
    const find = (sel, names) => document.querySelector(sel) || [...document.querySelectorAll('label, p, h2, span')].find((el) => names.includes((el.textContent || '').trim()));
    const order = [
      { name: 'note', ...box(find('.detail-note-field, textarea[name="review"]', ['Note (optional)'])) },
      { name: 'progress', ...box(find('input[name="progress"]', ['Progress'])?.closest('ui-field, label, div') || find(null, ['Progress'])) },
      { name: 'rating', ...box(find('#media-rating-label, .rating-label', ['Rating'])) },
      { name: 'tags', ...box(find(null, ['Tags'])) },
      { name: 'history', ...box(document.querySelector('.detail-history') || find(null, ['State'])) },
      { name: 'save', ...box([...document.querySelectorAll('button')].find((el) => /Save changes/.test(el.textContent || ''))) },
    ];
    const ys = order.map((f) => f.y);
    return {
      dockTop, dockLabels, order,
      ordered: ys.every((y, i) => typeof y === 'number' && (i === 0 || y >= ys[i - 1])),
      radios: [...document.querySelectorAll('[role="radio"]')].slice(0, 22).map((el) => ({ text: (el.getAttribute('aria-label') || el.textContent || '').trim(), y: Math.round(el.getBoundingClientRect().y), bottom: Math.round(el.getBoundingClientRect().bottom) })),
      unsaved: /Unsaved/.test(document.body.innerText),
      active: document.activeElement?.getAttribute('name') || document.activeElement?.tagName,
    };
  });
}
report.held.mediaDetail1280 = await detailGeom(page);
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(250);
report.held.mediaDetailScrolled1280 = await detailGeom(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, href);
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
report.held.mediaDetail390 = await detailGeom(page);
await page.locator('input[name="progress"]').first().click();
await page.waitForTimeout(500);
await shot(page, 'media-detail-progress-focus-390');
report.held.mediaDetailProgressFocus390 = await detailGeom(page);
await page.locator('input[name="progress"]').first().fill('12');
await page.waitForTimeout(400);
await shot(page, 'media-detail-progress-typed-390');
report.held.mediaDetailProgressTyped390 = await detailGeom(page);
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(250);
report.held.mediaDetailScrolled390 = await detailGeom(page);
report.shears.mediaDetail390 = await lastVisibleShears(page);

await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town');
await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(600);
report.screens.town1280 = { ...(await measurePage(page)), geom: await boxAll(page, ['Music bar', 'Arcade', 'Clinic', 'Gym', 'Synthetic habit 5']) };
report.shears.town1280 = await lastVisibleShears(page);

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town');
await page.getByText(/checked|habit/i).first().waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(500);
report.screens.town390 = { ...(await measurePage(page)), geom: await boxAll(page, ['Clinic', 'Gym', 'Library', 'Theater', 'Discoveries', '4 of 6 checked', 'Next: Synthetic habit 1']) };
report.shears.town390 = await lastVisibleShears(page);
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(300);
await shot(page, 'town-390-scrolled');
report.screens.town390scrolled = { ...(await measurePage(page)), geom: await boxAll(page, ['Clinic', 'Gym', 'Music bar', 'Arcade', 'Synthetic archived habit']) };
report.shears.town390scrolled = await lastVisibleShears(page);

// Clinic remaining
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town/clinic');
await page.getByText('Add weight').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(400);
await shot(page, 'clinic-1280');
report.screens.clinic1280 = {
  ...(await measurePage(page)),
  geom: await page.evaluate(() => ({
    snippet: document.body.innerText.slice(0, 1100),
    date: [...document.querySelectorAll('input[type="date"]')].map((el) => el.value),
    measured: (document.body.innerText.match(/Thursday, 29 October 2026|10\/29\/2026|No weight yet/g) || []),
  })),
};
await page.getByRole('button', { name: 'Add weight' }).click({ timeout: 10000 }).catch(async () => {
  await page.locator('ui-button').filter({ hasText: 'Add weight' }).locator('button').click({ force: true });
});
await page.waitForTimeout(600);
const dialogVisible = await page.locator('[role="dialog"]').first().isVisible().catch(() => false);
report.held.clinicDialog1280 = { dialogVisible };
if (dialogVisible) {
  const weight = page.locator('[role="dialog"] input:not([type="date"])').last();
  if (await weight.count()) await weight.fill('168.4');
  await shot(page, 'clinic-weight-1280');
  report.held.clinicWeight1280 = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] input')].map((el) => ({ name: el.name, type: el.type, value: el.value })));
  await page.keyboard.press('Escape');
} else {
  const inline = page.locator('input').filter({ hasNot: page.locator('[type="date"]') }).first();
  if (await inline.count()) await inline.fill('168.4');
  await shot(page, 'clinic-weight-1280');
  report.held.clinicWeight1280 = await page.evaluate(() => [...document.querySelectorAll('input')].map((el) => ({ name: el.name, type: el.type, value: el.value })));
}

await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town/clinic');
await page.getByText('Add weight').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
await shot(page, 'clinic-390');
report.screens.clinic390 = { ...(await measurePage(page)), geom: await boxAll(page, ['Add weight', 'Save', 'Cancel', 'Explore room', 'Clinic records']) };
report.shears.clinic390 = await lastVisibleShears(page);
await page.getByRole('button', { name: 'Add weight' }).click({ timeout: 8000 }).catch(async () => {
  await page.locator('ui-button').filter({ hasText: 'Add weight' }).locator('button').click({ force: true });
});
await page.waitForTimeout(600);
await shot(page, 'clinic-weight-390');
report.held.clinicWeight390 = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const dr = dialog?.getBoundingClientRect();
  return {
    dialogVisible: !!(dialog && getComputedStyle(dialog).display !== 'none' && dr && dr.height > 0),
    dialog: dr ? { y: Math.round(dr.y), bottom: Math.round(dr.bottom), h: Math.round(dr.height) } : null,
    actions: [...document.querySelectorAll('[role="dialog"] button, button')].filter((el) => /^(Save|Cancel)$/.test((el.textContent || '').trim())).map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), visible: r.top >= 0 && r.bottom <= innerHeight };
    }),
    inputs: [...document.querySelectorAll('[role="dialog"] input, input')].slice(0, 8).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.name, type: el.type, y: Math.round(r.y), bottom: Math.round(r.bottom) };
    }),
    dockLabels: [...document.querySelectorAll('nav a, nav button')].map((el) => (el.textContent || '').trim()).filter(Boolean).slice(0, 8),
  };
});
await page.keyboard.press('Escape');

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
      return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedFrame: r.top < vh && r.bottom > vh + 1 };
    };
    const cards = [...document.querySelectorAll('a, article, li, div, button')].filter((el) => /Town check-in · Synthetic habit/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 80)
      .map((el) => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedFrame: r.top < vh && r.bottom > vh + 1 }; });
    return {
      openTown: [...document.querySelectorAll('a, button')].filter((el) => /Open Town check-in/.test(el.textContent || '')).map(box),
      legend: ['Less', 'More', 'Trip day'].map((name) => {
        const el = [...document.querySelectorAll('span, li, p')].find((n) => (n.textContent || '').trim() === name);
        return el ? { name, ...box(el) } : { name, missing: true };
      }),
      selected: [...document.querySelectorAll('h2, h3, p, time')].filter((el) => /Thu, Oct 29, 2026/.test(el.textContent || '')).map(box),
      cards,
      lastCard: [...cards].sort((a, b) => b.bottom - a.bottom)[0] || null,
      snippet: document.body.innerText.slice(0, 1500),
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
      return { date: el.getAttribute('data-month-date'), label: el.getAttribute('aria-label'), pressed: el.getAttribute('aria-pressed'), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y), under44: r.width < 43.5 || r.height < 43.5 };
    });
    return {
      monthSelect: monthSelect ? { value: monthSelect.value, selected: monthSelect.options[monthSelect.selectedIndex]?.text } : null,
      monthDayCount: monthDays.length,
      minDay: monthDays.length ? Math.min(...monthDays.map((d) => Math.min(d.w, d.h))) : null,
      under44: monthDays.filter((d) => d.under44),
      selectedDay: monthDays.find((d) => d.pressed === 'true') || null,
      hasOctober: /October/.test(document.body.innerText),
      snippet: document.body.innerText.slice(0, 1400),
      sampleDays: monthDays.slice(0, 8),
    };
  }),
};
report.shears.pixels390 = await lastVisibleShears(page);
if (report.screens.pixels390.geom.monthDayCount) await shot(page, 'pixels-390-october');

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
report.screens.settings390 = { ...(await measurePage(page)), geom: await boxAll(page, ['Notes', 'Appearance', 'Profile']) };
report.shears.settings390 = await lastVisibleShears(page);

await goto(page, '/hub');
await page.locator('h1').first().waitFor({ timeout: 20000 });
const accountBtn = page.getByRole('button', { name: /synthetic|account|Synthetic/i }).first();
if (await accountBtn.count()) {
  await accountBtn.click();
  await page.waitForTimeout(300);
  await shot(page, 'hub-account-390');
  report.held.account390 = await page.evaluate(() => document.body.innerText.slice(0, 700));
}

report.townSummaryAfter = await (await page.request.get(api + '/api/town/summary')).json();
await context.close();

const loginCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
const login = await loginCtx.newPage();
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.waitForTimeout(400);
await shot(login, 'login-1280');
report.screens.login1280 = await login.evaluate(() => {
  const box = (el) => el ? { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) } : null;
  return { h1: document.querySelector('h1')?.textContent?.trim(), layout: box(document.querySelector('.auth-layout')), panel: box(document.querySelector('.login-panel')), nativeBtn: document.querySelectorAll('.btn').length, snippet: document.body.innerText.slice(0, 500) };
});
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
const skipFocus = await login.evaluate(() => ({ text: (document.activeElement?.textContent || '').trim(), href: document.activeElement?.getAttribute('href'), w: Math.round(document.activeElement.getBoundingClientRect().width), h: Math.round(document.activeElement.getBoundingClientRect().height) }));
await shot(login, 'login-skip-1280');
await login.keyboard.press('Enter');
await login.waitForTimeout(500);
await shot(login, 'login-skip-enter-1280');
report.held.loginSkip1280 = { skipFocus, afterEnter: await login.evaluate(() => ({ url: location.href, path: location.pathname + location.hash, h1: document.querySelector('h1')?.textContent?.trim(), active: document.activeElement?.id })) };

await login.setViewportSize({ width: 390, height: 844 });
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await shot(login, 'login-390');
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
await shot(login, 'login-skip-390');
await login.keyboard.press('Enter');
await login.waitForTimeout(500);
await shot(login, 'login-skip-enter-390');
report.held.loginSkip390 = await login.evaluate(() => ({ url: location.href, path: location.pathname + location.hash, h1: document.querySelector('h1')?.textContent?.trim(), active: document.activeElement?.id }));
await loginCtx.close();
await browser.close();

await writeFile(`${out}/strict-e.json`, JSON.stringify(report, null, 2));
log('WROTE strict-e.json');
log('HUB1280', JSON.stringify(report.screens.hub1280.geom));
log('HUB390', JSON.stringify(report.screens.hub390.geom));
log('FINANCE', JSON.stringify(report.screens.finance1280.geom));
log('TRAVEL', JSON.stringify({ t1280: report.screens.travel1280.geom, t390: report.screens.travel390.geom }));
log('PLAN', JSON.stringify({ p1280: report.screens.plan1280, p390: report.screens.plan390 }));
log('MEDIA', JSON.stringify({ lib390: report.screens.mediaLibrary390.rows, spines: report.screens.mediaLibrary1280.spines.slice(0, 4), d1280: report.held.mediaDetail1280, d390: report.held.mediaDetail390, focus: report.held.mediaDetailProgressFocus390, typed: report.held.mediaDetailProgressTyped390, scrolled: report.held.mediaDetailScrolled1280 }));
log('TOWN', JSON.stringify({ t1280: report.screens.town1280.geom, t390: report.screens.town390.geom, scrolled: report.screens.town390scrolled.geom }));
log('CLINIC', JSON.stringify({ c1280: report.screens.clinic1280.geom, weight: report.held.clinicWeight1280, c390: report.held.clinicWeight390 }));
log('PIXELS', JSON.stringify({ p1280: report.screens.pixels1280.geom, p390: report.screens.pixels390.geom }));
log('SETTINGS', JSON.stringify(report.screens.settings390.geom));
log('LOGIN', JSON.stringify({ login: report.screens.login1280, skip: report.held.loginSkip1280, skip390: report.held.loginSkip390 }));
log('SHEARS', JSON.stringify(Object.fromEntries(Object.entries(report.shears).map(([k, v]) => [k, v.sheared]))));
log('ACCOUNT', report.held.account390);
