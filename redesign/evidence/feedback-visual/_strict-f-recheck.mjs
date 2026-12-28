import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-visual/';
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const prefix = 'strict-f-';

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/New_York',
  colorScheme: 'light',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
await context.addInitScript(() => {
  try { localStorage.setItem('suite-theme', 'light'); } catch {}
});
const page = await context.newPage();
const notes = { capturedAt: new Date().toISOString() };

async function goto(path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(600);
}

async function unlock() {
  await goto('/finance');
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/') || (await page.locator('#vault-passphrase').count())) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.locator('button[type=submit]').first().click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

function boxEval() {
  const box = (el) => {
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
      overflow: s.overflow,
      overflowY: s.overflowY,
      scrollH: el.scrollHeight,
      clientH: el.clientHeight,
      scrollW: el.scrollWidth,
      clientW: el.clientWidth,
    };
  };
  const painted = (el) => {
    if (!el) return { painted: false, hit: null };
    const r = el.getBoundingClientRect();
    const x = Math.min(innerWidth - 2, Math.max(2, r.left + Math.min(20, r.width / 2)));
    const y = Math.min(innerHeight - 2, Math.max(2, r.top + Math.min(12, r.height / 2)));
    const hit = document.elementFromPoint(x, y);
    const ok = Boolean(hit && (el === hit || el.contains(hit) || hit.contains(el)));
    return { painted: ok, hit: hit ? (hit.innerText || hit.textContent || hit.tagName).trim().replace(/\s+/g, ' ').slice(0, 90) : null, sample: { x: Math.round(x), y: Math.round(y) } };
  };
  return { box, painted };
}

await unlock();

// Garage: wait until decrypt publishes vehicles or a true empty after vault open
await page.setViewportSize({ width: 1280, height: 800 });
await goto('/garage');
const garageWaitStart = Date.now();
let garageText = '';
while (Date.now() - garageWaitStart < 25000) {
  garageText = await page.locator('body').innerText();
  if (/Synthetic wagon|Strict G03 hatch|2 vehicles|Choose a vehicle/.test(garageText)) break;
  if (/Unlock your vault/.test(garageText)) {
    await unlock();
    await goto('/garage');
  }
  await page.waitForTimeout(400);
}
notes.garageWaitMs = Date.now() - garageWaitStart;
notes.garageIndexText = garageText.slice(0, 900);
await page.screenshot({ path: `${out}${prefix}garage-1280.png`, fullPage: false });
notes.garageIndex1280 = await page.evaluate(() => {
  const { box, painted } = (() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 160),
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 90),
        top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
        w: Math.round(r.width), h: Math.round(r.height),
      };
    };
    return { box };
  })();
  const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
    const r = el.getBoundingClientRect();
    const parent = el.parentElement;
    return {
      w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top),
      parent: parent ? (parent.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 140) : null,
      selected: el.closest('[aria-selected="true"], [aria-current], .selected, [class*="selected"]')?.innerText?.trim().replace(/\s+/g, ' ').slice(0, 80) || null,
    };
  });
  const rows = [...document.querySelectorAll('a, button, li, article')].filter((el) => /Synthetic wagon|Strict G03 hatch|Miles/.test(el.textContent || '')).slice(0, 12).map(box);
  return {
    url: location.href,
    h1: document.querySelector('h1')?.textContent?.trim() || null,
    cutCount: cuts.length,
    cuts,
    rows,
    filled: [...document.querySelectorAll('button, ui-button button')].filter((el) => {
      const bg = getComputedStyle(el).backgroundColor;
      return /rgb\(23, 75, 179\)/.test(bg);
    }).map((el) => (el.textContent || '').trim()),
    text: document.body.innerText.slice(0, 1200),
  };
});
await writeFile(`${out}${prefix}garage-1280.json`, JSON.stringify(notes.garageIndex1280, null, 2));

await page.setViewportSize({ width: 390, height: 844 });
await goto('/garage');
const garageWait390 = Date.now();
while (Date.now() - garageWait390 < 20000) {
  const t = await page.locator('body').innerText();
  if (/Synthetic wagon|Strict G03 hatch|2 vehicles|Choose a vehicle/.test(t)) break;
  await page.waitForTimeout(400);
}
await page.screenshot({ path: `${out}${prefix}garage-390.png`, fullPage: false });
notes.garageIndex390 = await page.evaluate(() => {
  const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), parent: el.parentElement ? (el.parentElement.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 140) : null };
  });
  const dock = [...document.querySelectorAll('nav')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  return {
    url: location.href,
    cutCount: cuts.length,
    cuts,
    dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null,
    text: document.body.innerText.slice(0, 900),
  };
});
await writeFile(`${out}${prefix}garage-390.json`, JSON.stringify(notes.garageIndex390, null, 2));

// Open Synthetic wagon if present
await page.setViewportSize({ width: 1280, height: 800 });
await goto('/garage');
await page.waitForTimeout(1200);
const wagon = page.getByText('Synthetic wagon', { exact: true }).first();
if (await wagon.count()) {
  await wagon.click();
  await page.waitForTimeout(1000);
}
await page.screenshot({ path: `${out}${prefix}garage-vehicle-1280.png`, fullPage: false });
notes.garageShop1280 = await page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 180), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
  };
  const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), top: Math.round(r.top), prev: el.previousElementSibling ? (el.previousElementSibling.innerText || '').trim().slice(0, 80) : null, parent: el.parentElement ? (el.parentElement.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120) : null };
  });
  const coming = [...document.querySelectorAll('h2, h3, li, article, p, button')].filter((el) => /Coming up|Tire rotation|remaining/.test(el.textContent || '')).map(box);
  const readings = [...document.querySelectorAll('li, article, p')].filter((el) => /\d[\d,]* mi/.test(el.textContent || '') && el.getBoundingClientRect().height < 80).map(box).slice(0, 10);
  return { url: location.href, cuts, coming, readings, text: document.body.innerText.slice(0, 1600), filled: [...document.querySelectorAll('button')].filter((el) => /rgb\(23, 75, 179\)/.test(getComputedStyle(el).backgroundColor)).map((el) => (el.textContent || '').trim()) };
});
await writeFile(`${out}${prefix}garage-vehicle-1280.json`, JSON.stringify(notes.garageShop1280, null, 2));

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
if (!/Coming up|Update reading|12,/.test(await page.locator('body').innerText())) {
  await goto(notes.garageShop1280.url.replace(base, '') || '/garage');
  await page.waitForTimeout(800);
}
await page.screenshot({ path: `${out}${prefix}garage-vehicle-390.png`, fullPage: false });
notes.garageShop390 = await page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.min(innerWidth - 2, r.left + 20), Math.min(innerHeight - 2, r.top + 10));
    return {
      text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 180),
      top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height),
      painted: Boolean(hit && (el === hit || el.contains(hit) || hit.contains(el))),
      hit: hit ? (hit.innerText || hit.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) : null,
    };
  };
  const dock = [...document.querySelectorAll('nav')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  const coming = [...document.querySelectorAll('h2, h3, li, article, p, button')].filter((el) => /Coming up|Tire rotation|remaining/.test(el.textContent || '')).map(box);
  const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => ({ top: Math.round(el.getBoundingClientRect().top), prev: el.previousElementSibling ? (el.previousElementSibling.innerText || '').trim().slice(0, 80) : null }));
  return { url: location.href, dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null, coming, cuts, text: document.body.innerText.slice(0, 1600) };
});
await writeFile(`${out}${prefix}garage-vehicle-390.json`, JSON.stringify(notes.garageShop390, null, 2));

// Town 390 buildings overflow / Music bar paint
await goto('/town');
await page.waitForTimeout(900);
notes.town390 = await page.evaluate(() => {
  const labels = ['Home', 'Treasury', 'Hall', 'Terminal', 'Library', 'Theater', 'Music bar', 'Arcade', 'Clinic', 'Gym', 'Discoveries'];
  const rows = [];
  for (const label of labels) {
    const els = [...document.querySelectorAll('a, button, li, summary')].filter((el) => (el.textContent || '').trim() === label || ((el.innerText || '').trim().split('\n')[0] === label));
    for (const el of els.slice(0, 2)) {
      const r = el.getBoundingClientRect();
      const x = Math.min(innerWidth - 2, Math.max(2, r.left + 20));
      const y = Math.min(innerHeight - 2, Math.max(2, r.top + 10));
      const hit = document.elementFromPoint(x, y);
      const parent = el.closest('details, ul, section, .building-picker, [class*="building"]');
      rows.push({
        label,
        tag: el.tagName.toLowerCase(),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        painted: Boolean(hit && (el === hit || el.contains(hit) || hit.contains(el))),
        hit: hit ? (hit.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) : null,
        parentOverflow: parent ? getComputedStyle(parent).overflow + '/' + getComputedStyle(parent).overflowY : null,
        parentBox: parent ? { top: Math.round(parent.getBoundingClientRect().top), bottom: Math.round(parent.getBoundingClientRect().bottom), clientH: parent.clientHeight, scrollH: parent.scrollHeight } : null,
      });
    }
  }
  const dock = [...document.querySelectorAll('nav')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  return { dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null, rows };
});
await page.screenshot({ path: `${out}${prefix}town-390.png`, fullPage: false, clip: { x: 0, y: 640, width: 390, height: 204 } }).catch(async () => {
  await page.screenshot({ path: `${out}${prefix}town-390-bottom.png`, fullPage: false });
});
await page.screenshot({ path: `${out}${prefix}town-390-bottom.png`, clip: { x: 0, y: 640, width: 390, height: 204 } });

// Media library 1280 last card
await page.setViewportSize({ width: 1280, height: 800 });
await goto('/media/library');
await page.waitForTimeout(800);
notes.library1280 = await page.evaluate(() => {
  return [...document.querySelectorAll('article.media-card, a')].filter((el) => /Synthetic book 17[6-9]/.test(el.textContent || '') && el.getBoundingClientRect().height > 20 && el.getBoundingClientRect().height < 160).map((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.min(innerWidth - 2, r.left + 40), Math.min(innerHeight - 2, Math.max(2, r.top + 12)));
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80), tag: el.tagName.toLowerCase(), top: Math.round(r.top), bottom: Math.round(r.bottom), painted: Boolean(hit && (el === hit || el.contains(hit) || hit.contains(el))), hit: hit ? (hit.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60) : null };
  }).slice(0, 16);
});
await page.screenshot({ path: `${out}${prefix}library-bottom-1280.png`, clip: { x: 0, y: 620, width: 1280, height: 180 } });

await page.setViewportSize({ width: 390, height: 844 });
await goto('/media/library');
await page.waitForTimeout(800);
notes.library390 = await page.evaluate(() => {
  const dock = [...document.querySelectorAll('nav')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  const cards = [...document.querySelectorAll('article.media-card')].map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80), top: Math.round(r.top), bottom: Math.round(r.bottom) };
  }).filter((c) => c.top < 860);
  return { dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null, cards };
});
await page.screenshot({ path: `${out}${prefix}library-bottom-390.png`, clip: { x: 0, y: 640, width: 390, height: 204 } });

// Pixels selected day and last painted help
await page.setViewportSize({ width: 1280, height: 800 });
await goto('/pixels?year=2026&day=2026-10-29');
await page.waitForTimeout(1000);
notes.pixels1280 = await page.evaluate(() => {
  const selected = [...document.querySelectorAll('button, [aria-selected="true"], [aria-pressed="true"], .selected')].filter((el) => {
    const label = (el.getAttribute('aria-label') || el.textContent || '');
    return /Oct 29|October 29|2026-10-29/.test(label) || (el.className && /selected/.test(String(el.className)) && /29/.test(label));
  }).slice(0, 8).map((el) => {
    const r = el.getBoundingClientRect();
    const scroller = el.closest('[class*="year"], [class*="scroll"], .year-grid') || el.parentElement;
    return {
      label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 80),
      cls: String(el.className || '').slice(0, 80),
      top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
      w: Math.round(r.width), h: Math.round(r.height),
      scroller: scroller ? { top: Math.round(scroller.getBoundingClientRect().top), bottom: Math.round(scroller.getBoundingClientRect().bottom), overflow: getComputedStyle(scroller).overflow, scrollTop: scroller.scrollTop, clientH: scroller.clientHeight, scrollH: scroller.scrollHeight } : null,
    };
  });
  const help = [...document.querySelectorAll('p, summary, div')].filter((el) => /Days across|How activity colors work|Days after today|Recorded since/.test(el.textContent || '') && (el.textContent || '').length < 180).map((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.min(innerWidth - 2, r.left + 20), Math.min(innerHeight - 2, Math.max(2, Math.min(r.bottom - 2, r.top + 10))));
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120), top: Math.round(r.top), bottom: Math.round(r.bottom), painted: Boolean(hit && (el === hit || el.contains(hit))), hit: hit ? (hit.innerText || '').trim().slice(0, 60) : null };
  });
  const cut = document.querySelector('.soundings-cut');
  const cutBox = cut ? cut.getBoundingClientRect() : null;
  return {
    selected,
    help,
    cut: cutBox ? { top: Math.round(cutBox.top), w: Math.round(cutBox.width), h: Math.round(cutBox.height), parent: cut.parentElement ? (cut.parentElement.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) : null } : null,
    figures: (document.body.innerText.match(/Active days[\s\S]{0,80}/) || [''])[0],
  };
});
await page.screenshot({ path: `${out}${prefix}pixels-1280.png`, fullPage: false });
await writeFile(`${out}${prefix}pixels-1280-recheck.json`, JSON.stringify(notes.pixels1280, null, 2));

// Clinic weight field
await page.setViewportSize({ width: 390, height: 844 });
await goto('/town/clinic');
await page.waitForTimeout(800);
const add = page.locator('ui-button').filter({ hasText: 'Add weight' }).locator('button').first();
if (await add.count()) await add.click();
else await page.getByRole('button', { name: 'Add weight' }).first().click();
await page.waitForTimeout(600);
notes.clinicWeight = await page.evaluate(() => {
  const inputs = [...document.querySelectorAll('input')].map((el) => {
    const r = el.getBoundingClientRect();
    return { type: el.type, name: el.name, id: el.id, aria: el.getAttribute('aria-label'), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), value: el.value };
  });
  const labels = [...document.querySelectorAll('label, button, h2')].filter((el) => /Weight|Save|Cancel|Measured/.test(el.textContent || '')).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60), tag: el.tagName.toLowerCase(), top: Math.round(r.top), bottom: Math.round(r.bottom) };
  });
  const dock = [...document.querySelectorAll('nav')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  return { inputs, labels, dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null };
});
await page.screenshot({ path: `${out}${prefix}clinic-weight-390.png`, fullPage: false });

// Town 1280 200% habit glyph lines
await page.setViewportSize({ width: 1280, height: 800 });
await goto('/town');
await page.waitForTimeout(800);
await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
await page.waitForTimeout(400);
notes.town1280Habits200 = await page.evaluate(() => {
  return [...document.querySelectorAll('button, a, li, span, div')].filter((el) => /^Synthetic habit \d$/.test((el.textContent || '').trim()) || /^Synthetic/.test((el.innerText || '').trim()) && (el.innerText || '').includes('habit')).slice(0, 20).map((el) => {
    const r = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].map((rr) => ({ top: Math.round(rr.top), left: Math.round(rr.left), right: Math.round(rr.right), w: Math.round(rr.width), h: Math.round(rr.height) }));
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' '), html: (el.textContent || '').trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), scrollW: el.scrollWidth, clientW: el.clientWidth, overflow: getComputedStyle(el).overflow, rects };
  });
});
await page.screenshot({ path: `${out}${prefix}town-1280-text200.png`, fullPage: false });

await goto('/hub/');
await page.waitForTimeout(800);
await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
await page.waitForTimeout(400);
notes.hub1280Habits200 = await page.evaluate(() => {
  const habits = [...document.querySelectorAll('button, a, li, span')].filter((el) => /Synthetic habit|Undo|Check in/.test(el.textContent || '') && el.getBoundingClientRect().height > 10 && el.getBoundingClientRect().height < 80).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60), top: Math.round(r.top), bottom: Math.round(r.bottom) };
  });
  return { habits: habits.slice(0, 24), vh: innerHeight };
});
await page.screenshot({ path: `${out}${prefix}hub-1280-text200.png`, fullPage: false });

await page.setViewportSize({ width: 390, height: 844 });
await goto('/hub/');
await page.waitForTimeout(800);
await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
await page.waitForTimeout(400);
notes.hub390Text200 = await page.evaluate(() => {
  const dock = [...document.querySelectorAll('nav')].find((el) => /Hub/.test(el.innerText || '') && /Sections/.test(el.innerText || ''));
  const habits = [...document.querySelectorAll('h2, h3, button, a, li')].filter((el) => /Today|habit|Check in|Show all/.test(el.textContent || '')).map((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(2, r.left + 12)), Math.min(innerHeight - 2, Math.max(2, r.top + 8)));
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 70), tag: el.tagName.toLowerCase(), top: Math.round(r.top), bottom: Math.round(r.bottom), painted: Boolean(hit && (el === hit || el.contains(hit) || hit.contains(el))) };
  }).slice(0, 20);
  const week = [...document.querySelectorAll('button, a, span, div, li')].filter((el) => /^(2[6-9]|3[01]|1)\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test((el.innerText || '').trim().replace(/\s+/g, ' '))).map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.innerText || '').trim().replace(/\s+/g, ' '), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), scrollW: el.scrollWidth, clientW: el.clientWidth };
  });
  return { dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null, dockH: dock ? Math.round(dock.getBoundingClientRect().height) : null, habits, week };
});
await page.screenshot({ path: `${out}${prefix}hub-390-text200.png`, fullPage: false });

await writeFile(`${out}${prefix}recheck-live.json`, JSON.stringify(notes, null, 2));
await browser.close();
console.log(JSON.stringify({
  garageWaitMs: notes.garageWaitMs,
  garageIndex: notes.garageIndex1280?.text?.slice(0, 240),
  garageCuts: notes.garageIndex1280?.cuts,
  garageShopUrl: notes.garageShop1280?.url,
  garageComing390: notes.garageShop390?.coming,
  town390: notes.town390,
  library1280: notes.library1280,
  library390: notes.library390,
  pixels: notes.pixels1280,
  clinic: notes.clinicWeight,
  townHabits200: notes.town1280Habits200,
  hub1280Habits200: notes.hub1280Habits200,
  hub390Text200: notes.hub390Text200,
}, null, 2));
