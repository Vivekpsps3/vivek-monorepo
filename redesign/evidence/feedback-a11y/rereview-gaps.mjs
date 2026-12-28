import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString(), errors: [] };

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function context(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: true,
  });
  await ctx.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  if (opts.theme) {
    await ctx.addInitScript((theme) => { try { localStorage.setItem('suite-theme', theme); } catch {} }, opts.theme);
  }
  return ctx;
}

const shot = (page, name) => page.screenshot({ path: `${out}/rereview-${name}.png`, fullPage: false });

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/unlock')) {
    await page.locator('#vault-passphrase, input[type="password"]').first().fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForFunction(() => !location.pathname.includes('/vault/'), { timeout: 30000 });
  }
}

async function waitFinance(page) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < 25000) {
    last = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
    if (/Net worth/.test(last) && /\$/.test(last)) {
      return { loaded: true, ms: Date.now() - start, snippet: last.slice(0, 400) };
    }
    await page.waitForTimeout(400);
  }
  return { loaded: false, ms: Date.now() - start, snippet: last.slice(0, 400) };
}

try {
  const ctx = await context({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('dialog', async (d) => { report.lastDialog = d.message(); await d.accept(); });
  await unlock(page);

  report.finance = {};
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
    report.finance[key] = await waitFinance(page);
    await shot(page, `finance-${key}-loaded`);
    await page.evaluate(() => {
      const scroller = document.scrollingElement || document.documentElement;
      scroller.scrollTop = scroller.scrollHeight;
    });
    await page.waitForTimeout(300);
    report.finance[`${key}-bottom`] = await page.evaluate(() => {
      const dock = document.querySelector('.phone-dock');
      const dockTop = dock && getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect().top : innerHeight;
      const main = document.querySelector('#workspace-content, main') || document.body;
      const nodes = [...main.querySelectorAll('a, button, p, li, h2, h3')].filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
      });
      const last = nodes.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
      const r = last?.getBoundingClientRect();
      return {
        text: document.body.innerText.replace(/\s+/g, ' ').trim().slice(-240),
        last: last ? { name: (last.getAttribute('aria-label') || last.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), top: r.top, bottom: r.bottom, dockTop } : null,
        reachable: !!(r && r.bottom <= dockTop + 1 && r.top < dockTop),
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    if (key === '390') await shot(page, 'finance-390-loaded-bottom');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.waitForTimeout(400);
    report.finance[`${key}-zoom`] = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      snippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 240),
      hasNetWorth: /Net worth/.test(document.body.innerText),
    }));
    await shot(page, `finance-${key}-loaded-zoom200`);
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  report.lockLoad = await waitFinance(page);
  await shot(page, 'finance-1280-before-lock-loaded');
  const before = await page.locator('body').innerText();
  await page.getByRole('button', { name: 'Lock' }).click();
  const samples = [];
  const t0 = Date.now();
  for (const wait of [0, 16, 50, 120, 400, 1200]) {
    const elapsed = Date.now() - t0;
    if (wait > elapsed) await page.waitForTimeout(wait - elapsed);
    samples.push(await page.evaluate((t) => {
      const text = document.body.innerText;
      return {
        t,
        figures: /\$\s*[\d,]+\.\d{2}|Net worth/.test(text),
        lockedUi: /Vault locked|Unlock to open|Unlock/.test(text),
        snippet: text.replace(/\s+/g, ' ').trim().slice(0, 280),
      };
    }, Date.now() - t0));
  }
  report.lock = { beforeHasPrivate: /Net worth|\$/.test(before), samples };
  await shot(page, 'finance-1280-after-lock-wait');
  await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  report.lock.garage = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 280);
  await shot(page, 'garage-1280-after-lock-wait');

  await unlock(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/garage', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const wagon = page.getByRole('link', { name: /Synthetic wagon/i }).first();
  if (await wagon.count()) await wagon.click();
  await page.getByRole('button', { name: /Update reading|Add reading/ }).first().click();
  await page.locator('#garage-reading-value').waitFor();
  await page.locator('#garage-reading-value').fill('');
  const save = page.getByRole('button', { name: /Save reading/ }).first();
  await save.scrollIntoViewIfNeeded();
  await save.click();
  await page.waitForTimeout(500);
  report.garage1280Errors = await page.evaluate(() => {
    const value = document.querySelector('#garage-reading-value');
    return {
      valueInvalid: value?.getAttribute('aria-invalid'),
      describedBy: value?.getAttribute('aria-describedby'),
      error: document.querySelector('#garage-reading-value-error')?.textContent?.trim() || '',
      focused: document.activeElement?.id || null,
    };
  });
  await shot(page, 'garage-form-1280-errors-rescroll');
  await page.locator('#garage-reading-value').fill('1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  report.garageEscape = { dialog: report.lastDialog || null, formOpen: await page.locator('#garage-reading-value').count() };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/town/clinic', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  report.clinicLanding = await page.evaluate(() => ({
    dock: document.querySelector('.phone-dock')?.innerText.replace(/\s+/g, ' ').trim(),
    dockLabel: document.querySelector('.phone-dock')?.getAttribute('aria-label'),
    inlineSave: [...document.querySelectorAll('button')].some((b) => /^Save$/.test((b.textContent || '').trim())),
    inlineCancel: [...document.querySelectorAll('button')].some((b) => /^Cancel$/.test((b.textContent || '').trim())),
  }));
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 390, height: 420 });
  const weight = page.locator('#health-weight, #health-clinic-weight').first();
  await weight.focus();
  await page.waitForTimeout(300);
  report.clinicKeyboard = await page.evaluate(() => {
    const field = document.querySelector('#health-weight') || document.querySelector('#health-clinic-weight');
    const fr = field?.getBoundingClientRect();
    const dock = document.querySelector('.phone-dock');
    const dr = dock?.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('button')].filter((b) => /^(Save|Cancel)$/.test((b.textContent || '').trim())).map((b) => {
      const r = b.getBoundingClientRect();
      return { name: b.textContent.trim(), top: r.top, bottom: r.bottom, h: r.height, visible: r.top >= 0 && r.bottom <= innerHeight + 1 };
    });
    return {
      fieldId: field?.id || null,
      field: fr ? { top: fr.top, bottom: fr.bottom, visible: fr.top >= 0 && fr.bottom <= innerHeight, coveredByDock: dr ? fr.bottom > dr.top : false } : null,
      dock: dock ? { text: dock.innerText.replace(/\s+/g, ' ').trim(), top: dr.top } : null,
      buttons,
    };
  });
  await shot(page, 'clinic-form-390-keyboard-remeasure');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto(base + '/pixels', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  report.pixelsMonth = await page.evaluate(() => {
    const month = [...document.querySelectorAll('.month-days button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label'), w: r.width, h: r.height };
    });
    const year = [...document.querySelectorAll('.year-grid button')].slice(0, 3).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label'), w: r.width, h: r.height };
    });
    return {
      monthCount: month.length,
      monthMinW: month.length ? Math.min(...month.map((m) => m.w)) : null,
      monthMinH: month.length ? Math.min(...month.map((m) => m.h)) : null,
      monthUndersized: month.filter((m) => m.w < 43.5 || m.h < 43.5).length,
      yearSample: year,
    };
  });
  await shot(page, 'pixels-390-month-remeasure');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await page.evaluate(() => {
    const scroller = document.scrollingElement || document.documentElement;
    scroller.scrollTop = scroller.scrollHeight;
    window.scrollTo(0, document.body.scrollHeight);
  });
  await page.waitForTimeout(300);
  report.town1280Bottom = await page.evaluate(() => {
    const main = document.querySelector('#workspace-content, main') || document.body;
    const nodes = [...main.querySelectorAll('a, button, p, li, h2, h3')].filter((el) => el.getBoundingClientRect().height > 0);
    const last = nodes.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    const r = last?.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
      last: last ? { name: (last.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), top: r.top, bottom: r.bottom } : null,
      inView: !!(r && r.top < innerHeight && r.bottom > 0),
      fullyVisible: !!(r && r.top >= 0 && r.bottom <= innerHeight + 1),
    };
  });
  await shot(page, 'town-1280-bottom');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/hub/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(400);
  report.hubZoom = await page.evaluate(() => {
    const pins = [...document.querySelectorAll('a')].filter((a) => /Holdings|Trips|Library|Quick add/.test(a.textContent || '')).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height, right: r.right };
    });
    const overlaps = [];
    for (let i = 0; i < pins.length; i += 1) {
      for (let j = i + 1; j < pins.length; j += 1) {
        const a = pins[i]; const b = pins[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 1 && oy > 1) overlaps.push({ a: a.name, b: b.name, ox, oy });
      }
    }
    const days = [...document.querySelectorAll('button, a')].filter((el) => /\d+\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(el.textContent || '') || /Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/.test(el.getAttribute('aria-label') || '')).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), w: r.width, h: r.height, x: r.x };
    });
    return {
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      pins,
      overlaps,
      days,
    };
  });
  await shot(page, 'hub-390-zoom200-remeasure');

  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.goto(base + '/town', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const scroller = document.scrollingElement || document.documentElement;
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.waitForTimeout(250);
  report.town390Bottom = await page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const dockTop = dock.getBoundingClientRect().top;
    const main = document.querySelector('#workspace-content, main');
    const nodes = [...main.querySelectorAll('a, button')].filter((el) => el.getBoundingClientRect().height > 0);
    const last = nodes.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    const r = last.getBoundingClientRect();
    return { name: (last.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), top: r.top, bottom: r.bottom, dockTop, reachable: r.bottom <= dockTop + 1 };
  });
  await shot(page, 'town-390-bottom-remeasure');

  await ctx.close();

  const dark = await context({ viewport: { width: 390, height: 844 }, theme: 'dark', colorScheme: 'dark' });
  const darkPage = await dark.newPage();
  await unlock(darkPage);
  await darkPage.goto(base + '/finance', { waitUntil: 'domcontentloaded' });
  report.darkFinance = await waitFinance(darkPage);
  await shot(darkPage, 'finance-390-dark-loaded');
  await dark.close();
} catch (err) {
  report.errors.push(String(err && err.stack ? err.stack : err));
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/rereview-gaps.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log(JSON.stringify({ done: true, errors: report.errors, finance: report.finance, lock: report.lock, garage1280Errors: report.garage1280Errors, clinicKeyboard: report.clinicKeyboard, pixelsMonth: report.pixelsMonth, town1280Bottom: report.town1280Bottom, hubZoom: report.hubZoom }, null, 2));
}
