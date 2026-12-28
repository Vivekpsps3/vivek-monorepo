import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
const chrome = process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const prefix = 'strict-d-';

const browser = await chromium.launch({ executablePath: chrome, headless: true });

async function clickUiButton(page, name) {
  const host = page.locator('ui-button').filter({ hasText: name }).first();
  if (await host.count()) {
    const inner = host.locator('button, a').first();
    if (await inner.count()) {
      await inner.click();
      return;
    }
  }
  await page.locator('button[type=submit]').first().click();
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/') || (await page.locator('#vault-passphrase').count())) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await clickUiButton(page, /Unlock|Create vault/i);
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function waitGarage(page) {
  const start = Date.now();
  while (Date.now() - start < 25000) {
    const text = await page.locator('body').innerText();
    if (/Synthetic wagon/.test(text) && /Update reading|Overview/.test(text)) return text;
    if (/Vault locked|Unlock to open Garage/.test(text)) return text;
    await page.waitForTimeout(300);
  }
  return page.locator('body').innerText();
}

async function inspectGarage(page) {
  return page.evaluate(() => {
    const vh = innerHeight;
    const vw = innerWidth;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 160),
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 80),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    };
    const dock = [...document.querySelectorAll('[aria-label="Phone"], nav')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height >= 44 && r.height <= 90 && r.bottom >= vh - 8 && r.width > vw * 0.6);
    const cuts = [...document.querySelectorAll('.soundings-cut')].map((el) => {
      const parent = el.parentElement;
      return {
        ...box(el),
        parentText: parent ? (parent.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120) : null,
        parentCls: parent ? String(parent.className || '').slice(0, 80) : null,
      };
    });
    const readings = [...document.querySelectorAll('li, article, tr, .garage-reading, [class*="reading"]')]
      .map(box)
      .filter((b) => b && /mi|km|Edit|Remove/.test(b.text) && b.h > 20 && b.h < 140 && b.top < vh + 80);
    const coming = [...document.querySelectorAll('h2, h3, li, article, p, div')]
      .map(box)
      .filter((b) => b && /Coming up|Tire rotation|Schedule/.test(b.text) && b.h > 10 && b.h < 180 && b.top < vh + 80)
      .slice(0, 20);
    const tireCount = (document.body.innerText.match(/Tire rotation/g) || []).length;
    const filled = [...document.querySelectorAll('button, a')]
      .map((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const m = s.backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        let isFill = false;
        if (m) {
          const rr = +m[1], gg = +m[2], bb = +m[3];
          const sat = Math.max(rr, gg, bb) - Math.min(rr, gg, bb);
          const lum = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
          isFill = sat > 40 && lum < 200;
        }
        return { text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60), filled: isFill, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) };
      })
      .filter((b) => b.filled && b.w > 8 && b.h > 8 && b.top < vh && b.bottom > 0);
    return {
      url: location.href,
      theme: document.documentElement.getAttribute('data-theme'),
      h1: document.querySelector('h1')?.textContent?.trim() || null,
      dock: dock ? { top: Math.round(dock.r.top), bottom: Math.round(dock.r.bottom) } : null,
      cuts,
      readings,
      coming,
      tireCount,
      filled,
      text: document.body.innerText.slice(0, 2200),
      inner: { w: vw, h: vh },
    };
  });
}

async function extras(page, name) {
  return page.evaluate((name) => {
    const vh = innerHeight;
    const vw = innerWidth;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 80),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
        overflow: s.overflow,
        font: s.fontFamily,
        size: s.fontSize,
        bg: s.backgroundColor,
      };
    };
    const dock = [...document.querySelectorAll('[aria-label="Phone"]')]
      .map((el) => el.getBoundingClientRect())
      .find((r) => r.height >= 44 && r.bottom >= vh - 8);
    const townMap = [...document.querySelectorAll('svg, canvas, img, .town-map, [class*="district"], [class*="town-exterior"]')]
      .map((el) => ({ ...box(el), src: el.getAttribute('src') }))
      .filter((b) => b && b.w > 120 && b.h > 60 && b.top < vh)
      .slice(0, 8);
    const covers = [...document.querySelectorAll('.media-art, [class*="spine"], [class*="cover"], .media-card')]
      .map((el) => ({
        ...box(el),
        scrollH: el.scrollHeight,
        clientH: el.clientHeight,
        overflow: getComputedStyle(el).overflow,
        html: el.innerHTML.slice(0, 240),
      }))
      .filter((b) => b && b.w > 20 && b.top < vh)
      .slice(0, 10);
    const monthDays = [...document.querySelectorAll('.month-days button, [class*="month-days"] button, button[data-month-date]')]
      .slice(0, 8)
      .map(box);
    const yearGrid = document.querySelector('.year-grid, [class*="year-grid"]');
    const scheduled = [...document.querySelectorAll('p, span, div')]
      .map(box)
      .filter((b) => b && /Nothing scheduled through/.test(b.text) && b.h < 40)
      .slice(0, 3);
    const notesRow = [...document.querySelectorAll('a, li')]
      .map(box)
      .filter((b) => b && /^Notes/.test(b.text) && b.h > 20 && b.h < 90)
      .slice(0, 3);
    const username = document.querySelector('input[name="username"], #username, input[autocomplete="username"]');
    const pass = document.querySelector('input[type="password"]');
    const signin = [...document.querySelectorAll('button, ui-button')].map(box).find((b) => b && /^Sign in$/.test(b.text));
    const lastLibrary = [...document.querySelectorAll('article.media-card')]
      .map(box)
      .filter((b) => b && b.top < vh && b.bottom > 0);
    const rating = [...document.querySelectorAll('button, label')]
      .map(box)
      .filter((b) => b && /^(Rating|0|10|Clear rating)$/.test(b.text))
      .slice(0, 8);
    const save = [...document.querySelectorAll('button, ui-button')].map(box).find((b) => b && /Save changes/.test(b.text));
    const legend = [...document.querySelectorAll('*')]
      .map(box)
      .filter((b) => b && /^Less/.test(b.text) && /More/.test(b.text) && b.h < 50)
      .slice(0, 2);
    return {
      name,
      url: location.href,
      theme: document.documentElement.getAttribute('data-theme'),
      ground: getComputedStyle(document.body).backgroundColor,
      vw,
      vh,
      dockTop: dock ? Math.round(dock.top) : null,
      townMap,
      covers,
      monthDays,
      yearGrid: yearGrid ? box(yearGrid) : null,
      scheduled,
      notesRow,
      username: box(username),
      pass: box(pass),
      signin,
      lastLibrary,
      rating,
      save,
      legend,
      cuts: [...document.querySelectorAll('.soundings-cut')].map((el) => ({
        ...box(el),
        parent: el.parentElement ? (el.parentElement.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 100) : null,
      })),
      text: document.body.innerText.slice(0, 700),
    };
  }, name);
}

const results = { garage: [], extras: [], dark: [] };

// Garage recapture after unlock, waiting for decrypt
{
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
  await unlock(page);
  await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
  const gtext = await waitGarage(page);
  console.log('GARAGE_WAIT', gtext.replace(/\s+/g, ' ').slice(0, 240));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}${prefix}garage-1280.png`, fullPage: false });
  const g1280 = await inspectGarage(page);
  await writeFile(`${out}${prefix}garage-1280.json`, JSON.stringify(g1280, null, 2));
  results.garage.push({ vp: '1280', ...g1280, cuts: g1280.cuts, readings: g1280.readings, coming: g1280.coming.slice(0, 8), tireCount: g1280.tireCount, filled: g1280.filled });
  console.log('GARAGE1280', JSON.stringify({ h1: g1280.h1, cuts: g1280.cuts, filled: g1280.filled, tireCount: g1280.tireCount, readings: g1280.readings.slice(0, 6), coming: g1280.coming.slice(0, 6), text: g1280.text.slice(0, 300) }));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
  await waitGarage(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}${prefix}garage-390.png`, fullPage: false });
  const g390 = await inspectGarage(page);
  await writeFile(`${out}${prefix}garage-390.json`, JSON.stringify(g390, null, 2));
  results.garage.push({ vp: '390', h1: g390.h1, dock: g390.dock, cuts: g390.cuts, filled: g390.filled, tireCount: g390.tireCount, readings: g390.readings.slice(0, 6), coming: g390.coming.slice(0, 8), text: g390.text.slice(0, 400) });
  console.log('GARAGE390', JSON.stringify({ dock: g390.dock, cuts: g390.cuts, filled: g390.filled, tireCount: g390.tireCount, coming: g390.coming.slice(0, 8), text: g390.text.slice(0, 300) }));

  // extras on remaining screens
  for (const vp of [
    { w: 1280, h: 800, tag: '1280' },
    { w: 390, h: 844, tag: '390' },
  ]) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    for (const [name, path] of [
      ['hub', '/hub/'],
      ['town', '/town'],
      ['media-library', '/media/library'],
      ['media-detail', '/media/item/180'],
      ['pixels', '/pixels'],
      ['settings', '/settings'],
      ['finance', '/finance'],
    ]) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1100);
      if (name === 'hub') {
        const start = Date.now();
        while (Date.now() - start < 10000) {
          const t = await page.locator('body').innerText();
          if (/Synthetic habit/.test(t) && !/Checking dates/.test(t)) break;
          await page.waitForTimeout(250);
        }
      }
      if (name === 'finance') {
        const start = Date.now();
        while (Date.now() - start < 12000) {
          if (page.url().includes('/vault/')) {
            await unlock(page);
            await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
          }
          const t = await page.locator('body').innerText();
          if (/Net worth/.test(t) && /\$/.test(t)) break;
          await page.waitForTimeout(250);
        }
      }
      const row = await extras(page, `${name}-${vp.tag}`);
      results.extras.push(row);
      console.log('EXTRA', row.name, JSON.stringify({
        theme: row.theme,
        dockTop: row.dockTop,
        townMap: row.townMap,
        covers: row.covers.slice(0, 3),
        monthDays: row.monthDays,
        yearGrid: row.yearGrid,
        scheduled: row.scheduled,
        notesRow: row.notesRow,
        lastLibrary: row.lastLibrary.slice(-2),
        rating: row.rating,
        save: row.save,
        legend: row.legend,
        cuts: row.cuts,
      }));
    }
  }
  await context.close();
}

// login extras
{
  const loginCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/New_York', colorScheme: 'light' });
  const loginPage = await loginCtx.newPage();
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(700);
  results.extras.push(await extras(loginPage, 'login-1280'));
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(700);
  results.extras.push(await extras(loginPage, 'login-390'));
  await loginCtx.close();
}

// Dark recapture of previously failed screens
{
  const darkCtx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    timezoneId: 'America/New_York',
    colorScheme: 'dark',
  });
  await darkCtx.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  await darkCtx.addInitScript(() => {
    try { localStorage.setItem('suite-theme', 'dark'); } catch {}
  });
  const page = await darkCtx.newPage();
  await unlock(page);
  const darkScreens = [
    ['hub', '/hub/'],
    ['travel', '/travel'],
    ['media-now', '/media'],
    ['media-library', '/media/library'],
    ['media-detail', '/media/item/180'],
    ['town', '/town'],
    ['pixels', '/pixels'],
    ['garage', '/garage'],
    ['settings', '/settings'],
  ];
  for (const vp of [
    { w: 1280, h: 800, tag: '1280' },
    { w: 390, h: 844, tag: '390' },
  ]) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    for (const [name, path] of darkScreens) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      if (name === 'garage') await waitGarage(page);
      else if (name === 'hub') {
        const start = Date.now();
        while (Date.now() - start < 10000) {
          const t = await page.locator('body').innerText();
          if (/Synthetic habit/.test(t) && !/Checking dates/.test(t)) break;
          await page.waitForTimeout(250);
        }
      } else {
        await page.waitForTimeout(1100);
      }
      const theme = await page.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        ground: getComputedStyle(document.body).backgroundColor,
        h1: document.querySelector('h1')?.textContent?.trim() || null,
        cutCount: document.querySelectorAll('.soundings-cut').length,
      }));
      await page.screenshot({ path: `${out}${prefix}${name}-${vp.tag}-dark.png`, fullPage: false });
      const info = name === 'garage' ? await inspectGarage(page) : await extras(page, `${name}-${vp.tag}-dark`);
      await writeFile(`${out}${prefix}${name}-${vp.tag}-dark.json`, JSON.stringify({ ...theme, ...info }, null, 2));
      results.dark.push({ name: `${name}-${vp.tag}-dark`, ...theme, dock: info.dock || info.dockTop, cuts: info.cuts, text: (info.text || '').slice(0, 180) });
      console.log('DARK', name, vp.tag, JSON.stringify(theme));
    }
  }
  await darkCtx.close();
}

{
  const loginCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/New_York', colorScheme: 'dark' });
  await loginCtx.addInitScript(() => {
    try { localStorage.setItem('suite-theme', 'dark'); } catch {}
  });
  const loginPage = await loginCtx.newPage();
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(700);
  const t1280 = await loginPage.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), ground: getComputedStyle(document.body).backgroundColor, h1: document.querySelector('h1')?.textContent?.trim() }));
  await loginPage.screenshot({ path: `${out}${prefix}login-1280-dark.png`, fullPage: false });
  await writeFile(`${out}${prefix}login-1280-dark.json`, JSON.stringify({ ...t1280, ...(await extras(loginPage, 'login-1280-dark')) }, null, 2));
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(700);
  const t390 = await loginPage.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), ground: getComputedStyle(document.body).backgroundColor, h1: document.querySelector('h1')?.textContent?.trim() }));
  await loginPage.screenshot({ path: `${out}${prefix}login-390-dark.png`, fullPage: false });
  await writeFile(`${out}${prefix}login-390-dark.json`, JSON.stringify({ ...t390, ...(await extras(loginPage, 'login-390-dark')) }, null, 2));
  results.dark.push({ name: 'login-1280-dark', ...t1280 }, { name: 'login-390-dark', ...t390 });
  console.log('DARK login', JSON.stringify({ t1280, t390 }));
  await loginCtx.close();
}

await writeFile(`${out}${prefix}measure.json`, JSON.stringify(results, null, 2));
await browser.close();
console.log('MEASURE_DONE');
