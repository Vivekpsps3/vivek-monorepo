import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-apps';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();

async function unlock() {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/unlock')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('form ui-button button').first().click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
}

function dockProbe() {
  const vw = innerWidth, vh = innerHeight;
  const candidates = [...document.querySelectorAll('nav, [class*="dock"], [class*="phone"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim()).filter(Boolean);
    return { cls: String(el.className || '').slice(0, 80), y: Math.round(r.y), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), labels: labels.slice(0, 8) };
  }).filter((c) => c.h > 20 && c.w > 100);
  const phone = candidates.find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.labels.includes('Find'));
  return { vw, vh, phone, candidates: candidates.slice(0, 12) };
}

await unlock();
const probe = { capturedAt: new Date().toISOString() };

// Media library covers
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
probe.mediaCovers1280 = await page.evaluate(() => {
  const nodes = [...document.querySelectorAll('*')].filter((el) => {
    const t = (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && /Synthetic book/.test(n.textContent || '')))
      || el.classList.contains('spine-title')
      || /cover|spine|poster|art/.test(String(el.className || ''));
    return t || /Synthetic book/.test(el.textContent || '');
  });
  const small = [];
  for (const el of document.querySelectorAll('span, p, div, figcaption, a')) {
    const t = (el.textContent || '').trim();
    if (!/^Synthetic book \d+$/.test(t) && !/Synthetic book/.test(t)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.width > 120) continue;
    small.push({
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || '').slice(0, 80),
      text: t.slice(0, 60),
      inner: (el.innerText || '').slice(0, 80),
      w: Math.round(r.width), h: Math.round(r.height),
      y: Math.round(r.y), bottom: Math.round(r.bottom),
      scrollH: el.scrollHeight, clientH: el.clientHeight,
      scrollW: el.scrollWidth, clientW: el.clientWidth,
      overflow: getComputedStyle(el).overflow,
      whiteSpace: getComputedStyle(el).whiteSpace,
      wordBreak: getComputedStyle(el).wordBreak,
    });
  }
  small.sort((a, b) => a.w - b.w);
  const spines = [...document.querySelectorAll('.spine-title')].map((el) => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim(), inner: el.innerText, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y), scrollH: el.scrollHeight, clientH: el.clientHeight };
  });
  return { small: small.slice(0, 20), spines: spines.slice(0, 10), booksLink: !!document.querySelector('a, button') };
});
await page.screenshot({ path: `${out}/strict-d-media-library-1280.png` });

await page.getByRole('link', { name: 'Books' }).or(page.getByRole('button', { name: 'Books' })).first().click().catch(() => {});
await page.waitForTimeout(500);
probe.mediaBooks1280 = await page.evaluate(() => {
  const spines = [...document.querySelectorAll('.spine-title, [class*="spine"]')].slice(0, 12).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      cls: String(el.className || '').slice(0, 60),
      text: (el.textContent || '').trim().slice(0, 60),
      inner: (el.innerText || '').slice(0, 80),
      w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y),
      scrollH: el.scrollHeight, clientH: el.clientHeight, scrollW: el.scrollWidth, clientW: el.clientWidth,
    };
  });
  return { url: location.href, spines, snippet: document.body.innerText.slice(0, 500) };
});
await page.screenshot({ path: `${out}/strict-d-media-books-1280.png` });

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
probe.dockMedia390 = await page.evaluate(dockProbe);
probe.mediaCovers390 = await page.evaluate(() => {
  const phone = [...document.querySelectorAll('nav, [class*="dock"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
    return { el, r, labels };
  }).find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.r.height > 36);
  const dockTop = phone ? Math.round(phone.r.top) : null;
  const small = [];
  for (const el of document.querySelectorAll('span, p, div, figcaption, a')) {
    const t = (el.textContent || '').trim();
    if (!/Synthetic book/.test(t)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.width > 120) continue;
    small.push({
      cls: String(el.className || '').slice(0, 80),
      text: t.slice(0, 60),
      inner: (el.innerText || '').slice(0, 80),
      w: Math.round(r.width), h: Math.round(r.height),
      y: Math.round(r.y), bottom: Math.round(r.bottom),
      scrollH: el.scrollHeight, clientH: el.clientHeight,
      shearedDock: dockTop != null && r.top < innerHeight && r.bottom > dockTop + 1,
    });
  }
  const rows = [...document.querySelectorAll('a, li, article')].filter((el) => /Synthetic book 17[0-9]/.test(el.textContent || '') && el.getBoundingClientRect().width > 180)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < innerHeight && r.bottom > dockTop + 1 };
    }).filter((x) => x.y < innerHeight);
  return { dockTop, small: small.slice(0, 16), rows };
});
await page.screenshot({ path: `${out}/strict-d-media-library-390.png` });

// Media detail save/ratings
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/media/library', { waitUntil: 'domcontentloaded' });
await page.locator('a[href*="/media/item/"]').first().click();
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
probe.mediaDetail1280 = await page.evaluate(() => {
  const save = [...document.querySelectorAll('button')].find((el) => /Save changes/.test(el.textContent || ''));
  const r = save?.getBoundingClientRect();
  const ratings = [...document.querySelectorAll('[role="radio"]')].map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim());
  return {
    save: save ? { y: Math.round(r.y), bottom: Math.round(r.bottom), inView: r.bottom <= innerHeight && r.top >= 0 } : null,
    ratings,
    scrollH: document.documentElement.scrollHeight,
    vh: innerHeight,
  };
});

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(page.url(), { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
probe.mediaDetail390 = await page.evaluate(() => {
  const phone = [...document.querySelectorAll('nav, [class*="dock"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
    return { r, labels };
  }).find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.r.height > 36);
  const dockTop = phone ? Math.round(phone.r.top) : null;
  const save = [...document.querySelectorAll('button')].find((el) => /Save changes/.test(el.textContent || ''));
  const rating = [...document.querySelectorAll('h2, h3, legend, p, span')].find((el) => (el.textContent || '').trim() === 'Rating');
  const radios = [...document.querySelectorAll('[role="radio"]')].map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.getAttribute('aria-label') || el.textContent || '').trim(), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < innerHeight && r.bottom > dockTop + 1 };
  });
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < innerHeight && r.bottom > dockTop + 1, inView: r.top >= 0 && r.bottom <= innerHeight };
  };
  return { dockTop, save: box(save), rating: box(rating), radios: radios.slice(0, 24), scrollH: document.documentElement.scrollHeight };
});
await page.screenshot({ path: `${out}/strict-d-media-detail-390.png` });

// Pixels
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(base + '/pixels', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
probe.pixels1280 = await page.evaluate(() => {
  const vh = innerHeight;
  const col = [...document.querySelectorAll('aside, section, div')].find((el) => /Thu, Oct 29, 2026/.test(el.textContent || '') && /Open this day/.test(el.textContent || '') && el.getBoundingClientRect().width < 420 && el.getBoundingClientRect().width > 200);
  const cr = col?.getBoundingClientRect();
  const cards = [...document.querySelectorAll('a, article, li, div, button')].filter((el) => /Town check-in · Synthetic habit/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 80)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim().slice(0, 60), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedFrame: r.top < vh && r.bottom > vh + 1 };
    });
  const open = [...document.querySelectorAll('a, button')].filter((el) => /Open Town check-in/.test(el.textContent || '')).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim().slice(0, 70), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedFrame: r.top < vh && r.bottom > vh + 1 };
  });
  return {
    column: col ? { y: Math.round(cr.y), bottom: Math.round(cr.bottom), h: Math.round(cr.height), overflow: getComputedStyle(col).overflow, scrollH: col.scrollHeight, clientH: col.clientHeight, shearedFrame: cr.bottom > vh + 1 } : null,
    cards: cards.slice(0, 8),
    open: open.slice(0, 6),
    legend: ['Less', 'More', 'Trip day'].map((name) => {
      const el = [...document.querySelectorAll('span, li, p')].find((n) => (n.textContent || '').trim() === name);
      if (!el) return { name, missing: true };
      const r = el.getBoundingClientRect();
      return { name, y: Math.round(r.y), bottom: Math.round(r.bottom), shearedFrame: r.bottom > vh + 1 };
    }),
  };
});
await page.screenshot({ path: `${out}/strict-d-pixels-1280.png` });

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + '/pixels', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
probe.pixels390 = await page.evaluate(() => {
  const month = [...document.querySelectorAll('h2, h3, p, div, select, button')].filter((el) => /October|Month view/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 40)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, text: el.textContent.trim().slice(0, 40), y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width) };
    });
  const dayButtons = [...document.querySelectorAll('button, [role="gridcell"]')].filter((el) => {
    const t = (el.textContent || '').trim();
    return /^\d{1,2}$/.test(t);
  }).slice(0, 12).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
  });
  return {
    snippet: document.body.innerText.slice(0, 900),
    month,
    dayButtons,
    scrollH: document.documentElement.scrollHeight,
    vh: innerHeight,
  };
});
await page.screenshot({ path: `${out}/strict-d-pixels-390.png` });
await page.evaluate(() => window.scrollTo(0, 500));
await page.waitForTimeout(300);
probe.pixels390Scrolled = await page.evaluate(() => ({
  snippet: document.body.innerText.slice(0, 900),
  dayButtons: [...document.querySelectorAll('button, [role="gridcell"]')].filter((el) => /^\d{1,2}$/.test((el.textContent || '').trim())).slice(0, 10).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
  }),
}));
await page.screenshot({ path: `${out}/strict-d-pixels-390-scroll.png` });

// Phone docks
const phonePaths = [
  ['hub', '/hub'],
  ['finance', '/finance'],
  ['travel', '/travel'],
  ['town', '/town'],
  ['clinic', '/town/clinic'],
  ['settings', '/settings'],
  ['media', '/media'],
  ['pixels', '/pixels'],
];
probe.phone = {};
for (const [name, path] of phonePaths) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(500);
  probe.phone[name] = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const phone = [...document.querySelectorAll('nav, [class*="dock"]')].map((el) => {
      const r = el.getBoundingClientRect();
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return { r, labels };
    }).find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.labels.includes('Find') && c.r.height > 36);
    const dockTop = phone ? Math.round(phone.r.top) : null;
    const visible = [...document.querySelectorAll('a, button, h1, h2, li, p')].map((el) => {
      const r = el.getBoundingClientRect();
      const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
      return { text, y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height) };
    }).filter((x) => x.h > 8 && x.y < vh && x.bottom > 0 && x.text);
    const sheared = visible.filter((x) => dockTop != null && x.bottom > dockTop + 1 && x.y < dockTop);
    const last = visible.filter((x) => dockTop == null || x.bottom <= dockTop + 1).sort((a, b) => b.bottom - a.bottom)[0] || null;
    return { dockTop, last, sheared: sheared.slice(0, 12) };
  });
}

// Hub 390 plan vs dock
await page.goto(base + '/hub', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
probe.hub390Plan = await page.evaluate(() => {
  const phone = [...document.querySelectorAll('nav, [class*="dock"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
    return { r, labels };
  }).find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.r.height > 36);
  const dockTop = phone ? Math.round(phone.r.top) : null;
  const plan = [...document.querySelectorAll('a, button')].filter((el) => (el.textContent || '').trim() === 'Plan a trip').map((el) => {
    const r = el.getBoundingClientRect();
    return { y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), shearedDock: dockTop != null && r.bottom > dockTop + 1 };
  });
  return { dockTop, plan };
});

// Town 390 rows vs dock
await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(700);
probe.town390 = await page.evaluate(() => {
  const phone = [...document.querySelectorAll('nav, [class*="dock"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
    return { r, labels };
  }).find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.r.height > 36);
  const dockTop = phone ? Math.round(phone.r.top) : null;
  const names = ['Clinic', 'Gym', 'Synthetic habit 2', 'Synthetic habit 3', 'Synthetic habit 4', 'Synthetic habit 5'];
  const rows = {};
  for (const name of names) {
    const hits = [...document.querySelectorAll('a, button, li, div, span')].filter((el) => (el.textContent || '').trim() === name);
    hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    const el = hits[0];
    if (!el) { rows[name] = null; continue; }
    const r = el.getBoundingClientRect();
    rows[name] = { y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.top < innerHeight && r.bottom > dockTop + 1 };
  }
  return { dockTop, rows };
});

// Settings notes
await page.goto(base + '/settings', { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 20000 });
probe.settings390 = await page.evaluate(() => {
  const phone = [...document.querySelectorAll('nav, [class*="dock"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
    return { r, labels };
  }).find((c) => c.labels.includes('Hub') && c.labels.includes('Apps') && c.r.height > 36);
  const dockTop = phone ? Math.round(phone.r.top) : null;
  const notes = [...document.querySelectorAll('a, li, div')].filter((el) => /^Notes\b/.test((el.textContent || '').trim()));
  notes.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
  const n = notes[0];
  const r = n?.getBoundingClientRect();
  return { dockTop, notes: n ? { text: n.textContent.trim().slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedDock: dockTop != null && r.bottom > dockTop + 1 } : null };
});

// First paints
probe.firstPaint = {};
for (const [name, path, size] of [
  ['hub1280', '/hub', { width: 1280, height: 800 }],
  ['hub390', '/hub', { width: 390, height: 844 }],
  ['finance1280', '/finance', { width: 1280, height: 800 }],
  ['travel1280', '/travel', { width: 1280, height: 800 }],
  ['town1280', '/town', { width: 1280, height: 800 }],
  ['pixels1280', '/pixels', { width: 1280, height: 800 }],
  ['media1280', '/media/library', { width: 1280, height: 800 }],
]) {
  await page.setViewportSize(size);
  const start = Date.now();
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.screenshot({ path: `${out}/strict-d-${name.replace('1280', '-firstpaint-1280').replace('390', '-firstpaint-390')}.png` });
  probe.firstPaint[name] = await page.evaluate((t) => ({
    t,
    h1: document.querySelector('h1')?.textContent?.trim() || '',
    bodyLen: document.body.innerText.trim().length,
    bodyHead: document.body.innerText.slice(0, 160),
  }), Date.now() - start);
}

await context.close();

// Login skip 390 enter
const loginCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'UTC' });
const login = await loginCtx.newPage();
await login.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
await login.locator('h1').first().waitFor({ timeout: 20000 });
await login.keyboard.press('Tab');
await login.waitForTimeout(200);
probe.login390Skip = await login.evaluate(() => ({
  text: (document.activeElement?.textContent || '').trim(),
  href: document.activeElement?.getAttribute?.('href'),
}));
await login.keyboard.press('Enter');
await login.waitForTimeout(600);
await login.screenshot({ path: `${out}/strict-d-login-skip-enter-390.png` });
probe.login390Enter = await login.evaluate(() => ({
  url: location.href,
  h1: document.querySelector('h1')?.textContent?.trim(),
  activeId: document.activeElement?.id || null,
}));
await loginCtx.close();
await browser.close();

await writeFile(`${out}/strict-d-probe.json`, JSON.stringify(probe, null, 2));
console.log('COVERS1280', JSON.stringify(probe.mediaCovers1280.small.slice(0, 8)));
console.log('BOOKS', JSON.stringify(probe.mediaBooks1280.spines.slice(0, 6)));
console.log('COVERS390', JSON.stringify({ dock: probe.mediaCovers390.dockTop, small: probe.mediaCovers390.small.slice(0, 6), rows: probe.mediaCovers390.rows }));
console.log('DETAIL', JSON.stringify({ d1280: probe.mediaDetail1280, d390: probe.mediaDetail390 }));
console.log('PIXELS1280', JSON.stringify(probe.pixels1280));
console.log('PIXELS390', JSON.stringify({ month: probe.pixels390.month, days: probe.pixels390.dayButtons, scrolled: probe.pixels390Scrolled.dayButtons }));
console.log('HUBPLAN', JSON.stringify(probe.hub390Plan));
console.log('TOWN390', JSON.stringify(probe.town390));
console.log('SETTINGS', JSON.stringify(probe.settings390));
console.log('PHONE', JSON.stringify(Object.fromEntries(Object.entries(probe.phone).map(([k, v]) => [k, { dockTop: v.dockTop, last: v.last, sheared: v.sheared }]))));
console.log('FIRST', JSON.stringify(probe.firstPaint));
console.log('LOGIN390', JSON.stringify({ skip: probe.login390Skip, enter: probe.login390Enter }));
