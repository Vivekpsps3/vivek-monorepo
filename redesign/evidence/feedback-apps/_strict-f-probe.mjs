import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-apps';
const passphrase = 'Synthetic finance test passphrase';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const probe = { capturedAt: new Date().toISOString() };

function log(...args) { console.log(...args); }

async function shot(page, name) {
  await page.screenshot({ path: `${out}/strict-f-${name}.png`, fullPage: false });
  log('SHOT', name);
}

async function crop(page, name, clip) {
  const safe = {
    x: Math.max(0, Math.round(clip.x)),
    y: Math.max(0, Math.round(clip.y)),
    width: Math.max(1, Math.round(clip.width)),
    height: Math.max(1, Math.round(clip.height)),
  };
  await page.screenshot({ path: `${out}/strict-f-${name}.png`, clip: safe, fullPage: false });
  log('CROP', name, safe);
}

async function clickInner(locator) {
  const inner = locator.locator('button, a, [role="button"]').first();
  if (await inner.count()) {
    await inner.click();
    return;
  }
  await locator.click();
}

async function goto(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
}

async function unlock(page) {
  await goto(page, '/finance');
  await page.waitForTimeout(800);
  const url = page.url();
  const body = await page.locator('body').innerText();
  if (url.includes('/vault/unlock') || /Unlock your vault/.test(body)) {
    await page.locator('#vault-passphrase').fill(passphrase);
    const submit = page.locator('ui-button[type="submit"], form ui-button').first();
    await clickInner(submit);
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    probe.vault = 'unlocked';
  } else {
    probe.vault = 'already-open';
  }
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'UTC',
  deviceScaleFactor: 2,
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await unlock(page);

function coverProbe() {
  const articles = [...document.querySelectorAll('article, a[href*="/media/item/"], li')].filter((el) => /Synthetic book 179/.test(el.textContent || ''));
  const article = articles.sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width)[0]
    || [...document.querySelectorAll('article')].find((el) => /Synthetic book/.test(el.textContent || ''));
  const title = [...document.querySelectorAll('.art-title, .spine-title')].find((el) => /Synthetic book 179/.test(el.textContent || ''));
  const cover = article?.querySelector('.art, .cover, [class*="cover"], [class*="art"], svg, img, canvas')
    || title?.parentElement;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || '').slice(0, 80),
      text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      fontSize: s.fontSize, color: s.color, overflow: s.overflow,
      clip: s.clip, clipPath: s.clipPath, opacity: s.opacity,
      visibility: s.visibility, display: s.display,
    };
  };
  const painted = [];
  const root = cover || article;
  if (root) {
    const walk = [root, ...root.querySelectorAll('*')];
    for (const el of walk) {
      const t = (el.childNodes && [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') || '').trim();
      if (!t) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      painted.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 60),
        text: t.slice(0, 40),
        w: Math.round(r.width), h: Math.round(r.height),
        fontSize: s.fontSize, color: s.color, clipPath: s.clipPath, overflow: s.overflow,
      });
    }
  }
  return {
    article: box(article),
    cover: box(cover),
    title: box(title),
    painted: painted.slice(0, 20),
    coverHtml: cover ? cover.outerHTML.slice(0, 500) : null,
  };
}

// Media library 1280 covers
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(700);
probe.cover1280 = await page.evaluate(coverProbe);
if (probe.cover1280.cover) {
  const c = probe.cover1280.cover;
  await crop(page, 'media-cover-only-1280', { x: c.x - 4, y: c.y - 4, width: c.w + 8, height: c.h + 8 });
  await crop(page, 'media-cover-zoom-1280', { x: c.x - 2, y: c.y - 2, width: Math.min(90, c.w + 4), height: Math.min(120, c.h + 4) });
}
probe.mediaLib1280Last = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('article, a[href*="/media/item/"]')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 200)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height) };
    }).filter((x) => x.y < innerHeight);
  return { vh: innerHeight, rows };
});
await crop(page, 'crop-media-library-1280', { x: 0, y: 700, width: 1280, height: 100 });

// Media detail cover
const bookLink = page.locator('a[href*="/media/item/"]').filter({ hasText: /Synthetic book 179/ }).first();
let detailHref = null;
if (await bookLink.count()) {
  detailHref = await bookLink.getAttribute('href');
  await bookLink.click();
  await page.locator('h1').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  probe.detailCover1280 = await page.evaluate(() => {
    const title = [...document.querySelectorAll('.art-title, .spine-title')].find((el) => /Synthetic book/.test(el.textContent || ''));
    const cover = title?.closest('.art, .cover, [class*="cover"], [class*="art"]') || title?.parentElement;
    const r = cover?.getBoundingClientRect();
    const s = title ? getComputedStyle(title) : null;
    return {
      cover: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      title: title ? {
        text: title.textContent.trim(),
        w: Math.round(title.getBoundingClientRect().width),
        h: Math.round(title.getBoundingClientRect().height),
        fontSize: s.fontSize, color: s.color, clipPath: s.clipPath,
      } : null,
      painted: cover ? (cover.innerText || '').trim().slice(0, 80) : null,
    };
  });
  if (probe.detailCover1280.cover) {
    const c = probe.detailCover1280.cover;
    await crop(page, 'media-detail-cover-1280', { x: c.x - 4, y: c.y - 4, width: c.w + 8, height: c.h + 8 });
  }
}

// Media library 390
await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
probe.cover390 = await page.evaluate(coverProbe);
if (probe.cover390.cover) {
  const c = probe.cover390.cover;
  await crop(page, 'media-cover-only-390', { x: c.x - 4, y: c.y - 4, width: c.w + 8, height: c.h + 8 });
}
probe.mediaLib390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub') && labels.includes('Apps');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const rows = [...document.querySelectorAll('article, a[href*="/media/item/"]')].filter((el) => /Synthetic book/.test(el.textContent || '') && el.getBoundingClientRect().width > 180)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
        visibleAboveDock: dockTop != null && r.top < dockTop && r.bottom > 0,
        shearedDock: dockTop != null && r.top < dockTop && r.bottom > dockTop + 1,
        fullyBelowDock: dockTop != null && r.top >= dockTop,
      };
    });
  return { dockTop, rows: rows.filter((r) => r.y < vh + 40) };
});
await crop(page, 'crop-media-library-390b', { x: 0, y: 740, width: 390, height: 104 });

// Town 390
await goto(page, '/town');
await page.getByText(/checked|habit/i).first().waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(700);
probe.town390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub') && labels.includes('Apps');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < vh;
  };
  const pick = (name) => {
    const hits = [...document.querySelectorAll('a, button, summary, details, li, span, div')].filter((el) => {
      const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ');
      return (t === name || t.startsWith(name + ' ') || t.startsWith(name)) && visible(el);
    });
    hits.sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width);
    const el = hits[0];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      tag: el.tagName.toLowerCase(),
      y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width),
      shearedDock: dockTop != null && r.top < dockTop && r.bottom > dockTop + 1,
      fullyAboveDock: dockTop != null && r.bottom <= dockTop + 1,
      fullyBelowDock: dockTop != null && r.top >= dockTop,
    };
  };
  const lastVisible = [...document.querySelectorAll('a, button, summary, details, li')]
    .filter(visible)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70),
        y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
        shearedDock: dockTop != null && r.top < dockTop && r.bottom > dockTop + 1 && r.height >= 16 && r.width > 24,
      };
    })
    .filter((x) => x.shearedDock)
    .sort((a, b) => b.bottom - a.bottom)
    .slice(0, 10);
  return {
    dockTop,
    discoveries: pick('Discoveries'),
    buildings: pick('Buildings'),
    library: pick('Library'),
    theater: pick('Theater'),
    music: pick('Music bar'),
    arcade: pick('Arcade'),
    clinic: pick('Clinic'),
    gym: pick('Gym'),
    today: pick('Today'),
    sheared: lastVisible,
    snippet: document.body.innerText.slice(0, 900),
  };
});
await crop(page, 'crop-town-390b', { x: 0, y: 700, width: 390, height: 144 });

await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(400);
await shot(page, 'town-390-scrolled');
probe.town390Scrolled = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6 && labels.includes('Hub') && labels.includes('Apps');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const hits = [...document.querySelectorAll('summary, details, button, a, h2, h3')].filter((el) => /^Discoveries\b/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 40);
  hits.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
  const el = hits[0];
  const r = el?.getBoundingClientRect();
  return {
    dockTop,
    scrollY: Math.round(scrollY),
    discoveries: el ? {
      text: el.textContent.trim().slice(0, 40),
      y: Math.round(r.y), bottom: Math.round(r.bottom), h: Math.round(r.height),
      shearedDock: dockTop != null && r.top < dockTop && r.bottom > dockTop + 1,
      fullyAboveDock: dockTop != null && r.bottom <= dockTop + 1,
    } : null,
  };
});

// Town 1280 last habit
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/town');
await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(600);
probe.town1280 = await page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), y: Math.round(r.y), bottom: Math.round(r.bottom), shearedFrame: r.top < innerHeight && r.bottom > innerHeight + 1 };
  };
  const habit5 = [...document.querySelectorAll('a, li, button, div')].filter((el) => /Synthetic habit 5/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 50)
    .sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0];
  const music = [...document.querySelectorAll('a, button, li, div, span')].filter((el) => (el.textContent || '').trim() === 'Music bar')
    .sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0];
  return { habit5: habit5 ? box(habit5) : null, music: music ? box(music) : null, vh: innerHeight };
});

// Clinic 390 dialog
await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/town/clinic');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
const addHost = page.locator('ui-button').filter({ hasText: /^Add weight$/ }).first();
if (await addHost.count()) await clickInner(addHost);
else await page.getByRole('button', { name: 'Add weight' }).click();
await page.waitForTimeout(500);
await shot(page, 'clinic-weight-390b');
probe.clinicDialog390 = await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"], dialog, app-health-entry-dialog')].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 100 && r.height > 100;
  });
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom), right: Math.round(r.right),
    };
  };
  const root = dialog || document;
  const weightLabel = [...root.querySelectorAll('label')].find((el) => /^Weight/.test((el.textContent || '').trim()));
  const weight = weightLabel?.control || [...root.querySelectorAll('input')].find((el) => /weight/i.test(el.labels?.[0]?.textContent || el.name || el.id || ''));
  const save = [...root.querySelectorAll('button, ui-button')].find((el) => /^(Save)$/.test((el.getAttribute('aria-label') || el.textContent || '').trim()));
  const cancel = [...root.querySelectorAll('button, ui-button')].find((el) => /^(Cancel)$/.test((el.getAttribute('aria-label') || el.textContent || '').trim()));
  const w = box(weight);
  const s = box(save);
  const d = box(dialog);
  const overlap = (a, b) => a && b && a.y < b.bottom && a.bottom > b.y && a.x < b.right && a.right > b.x;
  return {
    dialog: d,
    weightLabel: box(weightLabel),
    weight: w,
    save: s,
    cancel: box(cancel),
    overlapSave: overlap(w, s),
    clippedByDialog: d && w ? (w.bottom > d.bottom + 1 || w.y < d.y - 1 || w.w < 40 || w.h < 20) : null,
    fieldFullyVisible: w ? w.h >= 36 && w.w >= 80 : false,
  };
});
if (probe.clinicDialog390.weight) {
  const w = probe.clinicDialog390.weight;
  await crop(page, 'crop-clinic-weight-390b', { x: Math.max(0, w.x - 16), y: Math.max(0, w.y - 28), width: Math.min(390, w.w + 32), height: 120 });
}
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Pixels 1280
await page.setViewportSize({ width: 1280, height: 800 });
await goto(page, '/pixels');
await page.locator('.year-grid, [role="grid"], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(800);
await shot(page, 'pixels-1280b');
probe.pixels1280 = await page.evaluate(() => {
  const vh = innerHeight;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      shearedFrame: r.top < vh && r.bottom > vh + 1,
      fullyAbove: r.bottom <= vh + 1,
    };
  };
  const legend = [...document.querySelectorAll('span, li, p, div')].filter((el) => {
    const t = (el.textContent || '').trim();
    return t === 'Less' || t === 'More' || t === 'Trip day';
  }).map(box);
  const oct = [...document.querySelectorAll('button, [role="gridcell"], [aria-label]')].filter((el) => /October|Oct/.test(el.getAttribute('aria-label') || '') && /2026-10-29|Oct 29/.test(el.getAttribute('aria-label') || ''));
  const year = document.querySelector('.year-grid, [role="grid"]');
  const octRow = [...document.querySelectorAll('button, [role="gridcell"]')].filter((el) => /2026-10-/.test(el.getAttribute('aria-label') || el.getAttribute('data-date') || ''));
  const octBoxes = octRow.map((el) => el.getBoundingClientRect());
  const octBottom = octBoxes.length ? Math.max(...octBoxes.map((r) => r.bottom)) : null;
  const octTop = octBoxes.length ? Math.min(...octBoxes.map((r) => r.top)) : null;
  return {
    vh,
    legend,
    year: box(year),
    october: { count: octRow.length, top: octTop != null ? Math.round(octTop) : null, bottom: octBottom != null ? Math.round(octBottom) : null, sheared: octBottom != null && octBottom > vh + 1 },
    selectedOct29: oct[0] ? box(oct[0]) : null,
    help: box([...document.querySelectorAll('p, div')].find((el) => /Days across, months down/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 90)),
  };
});
await crop(page, 'crop-pixels-1280', { x: 0, y: 700, width: 1280, height: 100 });

// Pixels 390 habit sheet if present
await page.setViewportSize({ width: 390, height: 844 });
await goto(page, '/pixels');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
probe.pixels390 = await page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const dockEl = [...document.querySelectorAll('nav')].map((el) => ({ el, r: el.getBoundingClientRect() }))
    .find(({ el, r }) => {
      const labels = [...el.querySelectorAll('a, button')].map((n) => (n.textContent || '').trim());
      return r.height > 36 && r.bottom > vh - 90 && labels.includes('Hub');
    });
  const dockTop = dockEl ? Math.round(dockEl.r.top) : null;
  const monthSelect = document.querySelector('select[aria-label="Month view"]');
  const monthDays = [...document.querySelectorAll('[data-month-date], .month-days button')];
  const selected = monthDays.find((el) => el.getAttribute('aria-pressed') === 'true');
  return {
    dockTop,
    month: monthSelect ? monthSelect.options[monthSelect.selectedIndex]?.text : null,
    dayCount: monthDays.length,
    selected: selected ? { text: selected.getAttribute('aria-label'), y: Math.round(selected.getBoundingClientRect().y), bottom: Math.round(selected.getBoundingClientRect().bottom) } : null,
  };
});

await writeFile(`${out}/strict-f-probe.json`, JSON.stringify(probe, null, 2));
log('WROTE strict-f-probe.json');
log('COVER1280', JSON.stringify(probe.cover1280));
log('COVER390', JSON.stringify({ cover: probe.cover390?.cover, title: probe.cover390?.title, painted: probe.cover390?.painted }));
log('LIB390', JSON.stringify(probe.mediaLib390));
log('TOWN390', JSON.stringify(probe.town390));
log('TOWN390S', JSON.stringify(probe.town390Scrolled));
log('CLINIC', JSON.stringify(probe.clinicDialog390));
log('PIXELS', JSON.stringify(probe.pixels1280));
log('DETAILCOVER', JSON.stringify(probe.detailCover1280));
log('LIB1280', JSON.stringify(probe.mediaLib1280Last));
log('TOWN1280', JSON.stringify(probe.town1280));

await browser.close();
