import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString(), display: process.env.DISPLAY || '', errors: [] };
const save = () => writeFile(`${out}/d27-last.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/d27-${name}.png`, fullPage: false });
const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function newContext(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: true,
  });
  if (opts.cookies !== false) {
    await context.addCookies([
      { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
      { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
    ]);
  }
  if (opts.theme) {
    await context.addInitScript((theme) => { try { localStorage.setItem('suite-theme', theme); } catch {} }, opts.theme);
  }
  return context;
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(600);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
  await page.getByText('Net worth').first().waitFor({ timeout: 25000 }).catch(() => {});
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1400);
}

try {
  const ctx = await newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('dialog', async (d) => { report.nativeDialog = d.message(); await d.accept(); });
  await unlock(page);

  // Garage: choose vehicle if needed, open reading
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/garage');
    report[`garage${key}Home`] = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 260);
    const wagon = page.getByRole('button', { name: /Synthetic wagon/i }).or(page.getByRole('link', { name: /Synthetic wagon/i })).first();
    if (await wagon.count()) await wagon.click();
    else {
      const anyVehicle = page.locator('a, button').filter({ hasText: /wagon|hatch|vehicle/i }).first();
      if (await anyVehicle.count()) await anyVehicle.click();
    }
    await page.waitForTimeout(800);
    await shot(page, `garage-${key}-vehicle`);
    const add = page.locator('[data-garage-add-reading] button').first();
    report[`garage${key}Add`] = await add.count();
    if (await add.count()) {
      await add.click();
      await page.waitForTimeout(400);
      const field = page.locator('input').first();
      if (await field.count()) await field.click();
      await page.waitForTimeout(300);
      report[`garage${key}Form`] = await page.evaluate(() => {
        const d = document.querySelector('.phone-dock');
        const s = d ? getComputedStyle(d) : null;
        return {
          dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing'), display: s.display } : null,
          fields: [...document.querySelectorAll('input,select,textarea')].filter((el) => el.getBoundingClientRect().height > 0).map((el) => ({
            id: el.id, required: el.required,
            acc: el.labels?.[0] ? el.labels[0].innerText.replace(/\s+/g, ' ').trim() : el.getAttribute('aria-label'),
          })),
          snippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 280),
        };
      });
      await shot(page, `garage-${key}-reading`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      report[`garage${key}Escape`] = await page.evaluate(() => ({
        dialog: !!document.querySelector('[role="dialog"]'),
        title: document.querySelector('[role="dialog"] h2')?.textContent?.trim() || null,
        text: document.querySelector('[role="dialog"]')?.innerText?.slice(0, 200) || null,
      }));
      await shot(page, `garage-${key}-escape`);
      const discard = page.getByRole('button', { name: /Discard/i }).first();
      if (await discard.count()) await discard.click();
    }
  }

  // Travel manual
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/travel/trips/new');
  await page.getByText('Manual', { exact: true }).click();
  await page.waitForTimeout(600);
  const dest = page.locator('input:not([type="hidden"]), textarea').first();
  report.travelManualClicked = await dest.count();
  if (await dest.count()) await dest.click();
  await page.waitForTimeout(300);
  report.travelManual390 = await page.evaluate(() => {
    const d = document.querySelector('.phone-dock');
    const s = d ? getComputedStyle(d) : null;
    return {
      dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing'), display: s.display } : null,
      fields: [...document.querySelectorAll('input,textarea,select')].filter((el) => el.getBoundingClientRect().height > 0).map((el) => ({
        id: el.id, label: el.labels?.[0]?.innerText || el.getAttribute('aria-label') || el.name,
      })),
      buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 20),
    };
  });
  await shot(page, 'travel-390-manual-form');

  // Media add manually page
  await settle(page, '/media/library');
  await page.getByRole('link', { name: 'Add manually' }).click();
  await page.waitForTimeout(700);
  const title = page.locator('input, textarea').first();
  if (await title.count()) await title.click();
  await page.waitForTimeout(300);
  report.mediaManual390 = await page.evaluate(() => {
    const d = document.querySelector('.phone-dock');
    const s = d ? getComputedStyle(d) : null;
    return {
      url: location.href,
      h1: document.querySelector('h1')?.textContent?.trim(),
      dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing'), display: s.display } : null,
      fields: [...document.querySelectorAll('input,textarea,select')].filter((el) => el.getBoundingClientRect().height > 0).slice(0, 8).map((el) => ({
        id: el.id, required: el.required, label: el.labels?.[0]?.innerText || el.getAttribute('aria-label'),
      })),
    };
  });
  await shot(page, 'media-390-manual-form');

  // Pixels month cells
  await settle(page, '/pixels');
  await page.locator('select[aria-label="Month view"]').selectOption({ label: 'October' });
  await page.waitForTimeout(500);
  report.pixelsMonth390 = await page.evaluate(() => {
    const monthRoot = document.querySelector('.month-grid, .pixels-month, [data-month-grid]') || document.body;
    const cells = [...document.querySelectorAll('button')].filter((el) => {
      const r = el.getBoundingClientRect();
      const t = (el.textContent || '').trim();
      return r.top > 180 && r.height >= 20 && /^\d{1,2}/.test(t);
    }).slice(0, 12).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 50), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.y) };
    });
    return cells;
  });
  await shot(page, 'pixels-390-october-remeasure');

  // Finance activity link
  await settle(page, '/finance');
  await page.getByText('Net worth').first().waitFor({ timeout: 15000 }).catch(() => {});
  await page.locator('a.month-plot__activity').scrollIntoViewIfNeeded();
  report.financeActivity390 = await page.evaluate(() => {
    const el = document.querySelector('a.month-plot__activity');
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.y) };
  });
  await shot(page, 'finance-390-activity-link');
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/finance');
  await page.getByText('Net worth').first().waitFor({ timeout: 15000 }).catch(() => {});
  report.finance1280Targets = await page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { sel, text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    };
    return {
      close: box('a.month-plot__close'),
      activity: box('a.month-plot__activity'),
      day: box('button.month-plot__day'),
    };
  });

  // Clinic dialog cancel via dialog scope + focus return 1280
  await settle(page, '/town/clinic');
  await page.getByRole('button', { name: /Add weight/i }).click();
  await page.locator('[role="dialog"]').waitFor();
  await page.locator('[role="dialog"]').getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.waitForTimeout(300);
  report.clinicReturn1280 = await page.evaluate(() => ({
    focus: (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
    dialog: !!document.querySelector('[role="dialog"]'),
  }));

  // aria expanded
  await settle(page, '/hub');
  const sw = page.locator('button.app-switcher__toggle');
  report.switcherBefore = await sw.evaluate((el) => ({ expanded: el.getAttribute('aria-expanded'), tag: el.tagName }));
  await sw.click();
  await page.waitForTimeout(250);
  report.switcherOpen = await sw.evaluate((el) => ({ expanded: el.getAttribute('aria-expanded') }));
  await shot(page, 'hub-1280-switcher-open');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  report.switcherClosed = await page.evaluate(() => ({
    expanded: document.querySelector('button.app-switcher__toggle')?.getAttribute('aria-expanded'),
    focus: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim().slice(0, 40),
  }));

  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub');
  await page.locator('.phone-dock').getByRole('button', { name: 'Apps', exact: true }).click();
  await page.waitForTimeout(300);
  report.appsOpen = await page.evaluate(() => ({
    expanded: [...document.querySelectorAll('.phone-dock button')].find((b) => b.textContent.trim() === 'Apps')?.getAttribute('aria-expanded'),
  }));
  await shot(page, 'hub-390-apps-open');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  report.appsClosed = await page.evaluate(() => ({
    expanded: [...document.querySelectorAll('.phone-dock button')].find((b) => b.textContent.trim() === 'Apps')?.getAttribute('aria-expanded'),
    focus: (document.activeElement?.textContent || '').trim().slice(0, 30),
  }));

  // 200%
  const screens = [['hub', '/hub'], ['finance', '/finance'], ['travel', '/travel'], ['media', '/media'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['garage', '/garage'], ['settings', '/settings']];
  report.zoom200 = {};
  for (const [name, path] of screens) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page, path);
      if (name === 'finance') await page.getByText('Net worth').first().waitFor({ timeout: 12000 }).catch(() => {});
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await page.waitForTimeout(350);
      report.zoom200[name][key] = await page.evaluate(() => {
        const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        const vis = [...document.querySelectorAll('a,button')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight;
        });
        const overlaps = [];
        for (let i = 0; i < vis.length; i += 1) {
          for (let j = i + 1; j < vis.length; j += 1) {
            const a = vis[i].getBoundingClientRect();
            const b = vis[j].getBoundingClientRect();
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 4 && oy > 4) {
              overlaps.push({
                a: (vis[i].getAttribute('aria-label') || vis[i].textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30),
                b: (vis[j].getAttribute('aria-label') || vis[j].textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30),
                ox: Math.round(ox), oy: Math.round(oy),
              });
            }
          }
        }
        return { overflowX, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, overlapCount: overlaps.length, overlaps: overlaps.slice(0, 10), h1: document.querySelector('h1')?.textContent?.trim() };
      });
      await shot(page, `${name}-${key}-zoom200`);
    }
  }

  // keyboard
  report.keyboard = {};
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of screens) {
    await settle(page, path);
    await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); });
    await page.keyboard.press('Tab');
    const skip = await page.evaluate(() => ({ text: document.activeElement?.textContent?.trim(), skip: document.activeElement?.classList.contains('skip-link') }));
    const missing = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      const sample = await page.evaluate(() => {
        const el = document.activeElement;
        const s = getComputedStyle(el);
        return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), ok: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1.5, outline: `${s.outlineStyle} ${s.outlineWidth}` };
      });
      if (!sample.ok) missing.push(sample);
    }
    report.keyboard[name] = { skip, missing };
  }

  await save();
  await ctx.close();

  // reduced motion
  const mctx = await newContext({ reducedMotion: 'reduce' });
  const mp = await mctx.newPage();
  await unlock(mp);
  await settle(mp, '/town/clinic');
  report.reducedMotion = { match: await mp.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches) };
  const t0 = Date.now();
  await mp.getByRole('button', { name: /Add weight/i }).click();
  await mp.locator('[role="dialog"]').waitFor({ timeout: 4000 });
  report.reducedMotion.dialogMs = Date.now() - t0;
  await shot(mp, 'clinic-390-reduced-motion');
  await settle(mp, '/hub');
  await shot(mp, 'hub-390-reduced-motion');
  await mctx.close();

  // dark
  const dctx = await newContext({ theme: 'dark', colorScheme: 'dark' });
  const dp = await dctx.newPage();
  await unlock(dp);
  report.dark = {};
  for (const [name, path] of screens) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await dp.setViewportSize({ width: w, height: h });
      await settle(dp, path);
      if (name === 'finance') await dp.getByText('Net worth').first().waitFor({ timeout: 12000 }).catch(() => {});
      await dp.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); });
      await dp.keyboard.press('Tab');
      report.dark[name][key] = await dp.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        skip: document.activeElement?.classList.contains('skip-link'),
      }));
      await shot(dp, `${name}-${key}-dark`);
    }
  }
  await dp.setViewportSize({ width: 1280, height: 800 });
  await settle(dp, '/finance');
  report.contrastDark = await dp.evaluate(() => {
    const lum = ({ r, g, b }) => {
      const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const parse = (v) => { const m = String(v).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? { r: +m[1], g: +m[2], b: +m[3] } : null; };
    const bgOf = (el) => {
      let n = el;
      while (n) {
        const bg = getComputedStyle(n).backgroundColor;
        if (bg && bg !== 'transparent' && !bg.endsWith(', 0)')) return parse(bg);
        n = n.parentElement;
      }
      return { r: 16, g: 25, b: 31 };
    };
    return [...document.querySelectorAll('.month-plot__tick')].slice(0, 6).map((el) => {
      const fg = parse(getComputedStyle(el).color);
      const bg = bgOf(el);
      const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
      return { text: el.textContent.trim(), fontSize: getComputedStyle(el).fontSize, color: getComputedStyle(el).color, ratio: Math.round(ratio * 100) / 100, fail: ratio < 4.5 };
    });
  });
  await shot(dp, 'finance-1280-dark-contrast');
  await dctx.close();

  report.finishedAt = new Date().toISOString();
  await save();
  log('done');
} catch (err) {
  report.errors.push(String(err && err.stack || err));
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
