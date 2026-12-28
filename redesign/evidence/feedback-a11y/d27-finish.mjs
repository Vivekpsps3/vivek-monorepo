import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = {
  startedAt: new Date().toISOString(),
  display: process.env.DISPLAY || '',
  garage: {},
  travel: {},
  media: {},
  pixels: {},
  clinic: {},
  finance: {},
  zoom200: {},
  keyboard: {},
  reducedMotion: {},
  dark: {},
  ariaExpanded: {},
  contrast11: {},
  errors: [],
};

const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));
const save = async () => {
  report.updatedAt = new Date().toISOString();
  await writeFile(`${out}/d27-finish.json`, JSON.stringify(report, null, 2));
};
const shot = (page, name) => page.screenshot({ path: `${out}/d27-${name}.png`, fullPage: false });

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
    await context.addInitScript((theme) => {
      try { localStorage.setItem('suite-theme', theme); } catch {}
    }, opts.theme);
  }
  return context;
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').waitFor({ timeout: 20000 });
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

function dockState() {
  const d = document.querySelector('.phone-dock');
  if (!d) return null;
  const s = getComputedStyle(d);
  const r = d.getBoundingClientRect();
  return {
    text: d.innerText.replace(/\s+/g, ' ').trim(),
    label: d.getAttribute('aria-label'),
    editing: d.classList.contains('is-editing'),
    display: s.display,
    visible: s.display !== 'none' && s.visibility !== 'hidden' && r.height > 0,
    top: Math.round(r.top),
    h: Math.round(r.height),
  };
}

try {
  const ctx = await newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('dialog', async (d) => { report.nativeDialog = d.message(); await d.accept(); });
  await unlock(page);

  // Garage reading form
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/garage');
    await page.locator('[data-garage-add-reading] button, [data-garage-add-reading]').first().waitFor({ timeout: 15000 }).catch(() => {});
    const add = page.locator('[data-garage-add-reading] button, button:has-text("Add reading"), button:has-text("Update reading")').first();
    report.garage[`${key}-addCount`] = await add.count();
    report.garage[`${key}-body`] = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 240);
    if (await add.count()) {
      await add.click();
      await page.waitForTimeout(500);
      const field = page.locator('#garage-reading-value, input[name="reading"], input').first();
      if (await field.count()) await field.click();
      await page.waitForTimeout(300);
      report.garage[`${key}-form`] = await page.evaluate(() => {
        const d = document.querySelector('.phone-dock');
        const ds = d ? getComputedStyle(d) : null;
        const fields = [...document.querySelectorAll('input, select, textarea')].filter((el) => el.getBoundingClientRect().height > 0).map((el) => {
          const lab = el.labels?.[0];
          let acc = el.getAttribute('aria-label') || '';
          if (lab) {
            const c = lab.cloneNode(true);
            c.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
            acc = c.textContent.replace(/\s+/g, ' ').trim();
          }
          return { id: el.id, required: el.required, accName: acc, visible: lab?.innerText || null };
        });
        return {
          dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing'), display: ds.display } : null,
          fields,
          h1: document.querySelector('h1')?.textContent?.trim(),
          snippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 300),
        };
      });
      await shot(page, `garage-${key}-reading`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      report.garage[`${key}-escape`] = await page.evaluate(() => ({
        dialog: !!document.querySelector('[role="dialog"]'),
        title: document.querySelector('[role="dialog"] h2, [role="dialog"] h1')?.textContent?.trim() || null,
        text: document.querySelector('[role="dialog"]')?.innerText?.replace(/\s+/g, ' ').trim().slice(0, 220) || null,
        focus: (document.activeElement?.textContent || document.activeElement?.id || '').toString().trim().slice(0, 50),
      }));
      await shot(page, `garage-${key}-escape`);
      const discard = page.getByRole('button', { name: /Discard/i }).first();
      if (await discard.count()) await discard.click();
      else await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }
  }

  // Travel manual plan
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/travel/trips/new');
  const manual = page.getByRole('button', { name: 'Manual', exact: true }).or(page.getByRole('tab', { name: 'Manual' })).first();
  if (await manual.count()) await manual.click();
  await page.waitForTimeout(500);
  const dest = page.locator('input, textarea').first();
  if (await dest.count()) await dest.click();
  await page.waitForTimeout(350);
  report.travel.manual390 = await page.evaluate(() => {
    const d = document.querySelector('.phone-dock');
    const s = d ? getComputedStyle(d) : null;
    const buttons = [...document.querySelectorAll('button, a')].map((el) => (el.textContent || '').trim()).filter((t) => /cancel|save|create|plan/i.test(t)).slice(0, 12);
    return {
      url: location.href,
      dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing'), display: s.display } : null,
      buttons,
      fields: [...document.querySelectorAll('input, textarea, select')].filter((el) => el.getBoundingClientRect().height > 0).map((el) => ({ id: el.id, name: el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.name })),
    };
  });
  await shot(page, 'travel-390-manual-focused');
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/travel/trips/new');
  const manual2 = page.getByRole('button', { name: 'Manual', exact: true }).first();
  if (await manual2.count()) await manual2.click();
  await page.waitForTimeout(400);
  report.travel.manual1280 = await page.evaluate(() => ({
    buttons: [...document.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { name: (b.textContent || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
    }).filter((b) => /cancel|save|create/i.test(b.name)),
  }));
  await shot(page, 'travel-1280-manual');

  // Media library add
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/media');
  const library = page.getByRole('link', { name: 'Library', exact: true }).first();
  if (await library.count()) await library.click();
  await page.waitForTimeout(800);
  report.media.library390 = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 240);
  const addBtn = page.getByRole('button', { name: /^Add$|Add item|Manual add|Add media/i }).first();
  report.media.addCount = await addBtn.count();
  if (await addBtn.count()) {
    const invoker = (await addBtn.innerText()).trim();
    await addBtn.click();
    await page.waitForTimeout(450);
    report.media.dialog = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      if (!d) return { open: false, url: location.href };
      const buttons = [...d.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect();
        return { name: (b.textContent || '').trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
      });
      return { open: true, title: d.querySelector('h1,h2')?.textContent?.trim(), buttons };
    });
    await shot(page, 'media-390-add');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.media.return = await page.evaluate((invoker) => ({
      focus: (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
      dialogOpen: !!document.querySelector('[role="dialog"]'),
      returned: (document.activeElement?.textContent || '').includes(invoker),
    }), invoker);
  } else {
    await shot(page, 'media-390-library');
  }

  // Pixels month cells
  await settle(page, '/pixels');
  const monthSelect = page.locator('select').first();
  if (await monthSelect.count()) {
    await monthSelect.selectOption({ label: 'October' });
    await page.waitForTimeout(500);
  }
  report.pixels.month390 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('button')].filter((el) => {
      const name = el.getAttribute('aria-label') || '';
      return /October|Oct/.test(name) || el.classList.contains('month-cell') || el.closest('.month-grid, .pixels-month');
    });
    const fallback = cells.length ? cells : [...document.querySelectorAll('.month-grid button, [data-month] button, button.day')];
    const measured = (fallback.length ? fallback : [...document.querySelectorAll('button')].filter((b) => /^\d{1,2}$/.test((b.textContent || '').trim()))).slice(0, 10).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 50), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    });
    return { count: fallback.length, measured, snippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 220) };
  });
  await shot(page, 'pixels-390-october');

  // Clinic dialog required names + 1280 return
  await settle(page, '/town/clinic');
  await page.getByRole('button', { name: /Add weight/i }).first().click();
  await page.waitForTimeout(400);
  report.clinic.dialog390Names = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    return [...d.querySelectorAll('input, select, textarea')].map((el) => {
      const lab = el.labels?.[0];
      let acc = '';
      if (lab) {
        const c = lab.cloneNode(true);
        c.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
        acc = c.textContent.replace(/\s+/g, ' ').trim();
      }
      return { id: el.id, required: el.required, accName: acc, visible: lab?.innerText || null };
    });
  });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/town/clinic');
  const addW = page.getByRole('button', { name: /Add weight/i }).first();
  await addW.click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await page.waitForTimeout(300);
  report.clinic.return1280 = await page.evaluate(() => ({
    focus: (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
    dialogOpen: !!document.querySelector('[role="dialog"]'),
  }));

  // Finance activity link screenshot
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/finance');
  await page.getByText('Net worth').first().waitFor({ timeout: 15000 }).catch(() => {});
  await page.locator('.month-plot__activity').scrollIntoViewIfNeeded().catch(() => {});
  report.finance.activity390 = await page.evaluate(() => {
    const el = document.querySelector('.month-plot__activity');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height, text: el.textContent.trim() };
  });
  await shot(page, 'finance-390-activity-link');

  // aria-expanded
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/hub');
  const switcher = page.locator('button.app-switcher__toggle').first();
  report.ariaExpanded.switcherBefore = await switcher.evaluate((el) => ({
    tag: el.tagName, expanded: el.getAttribute('aria-expanded'), host: el.closest('ui-button')?.tagName || null,
    hostExpanded: el.closest('ui-button')?.getAttribute('aria-expanded') || null,
  }));
  await switcher.click();
  await page.waitForTimeout(250);
  report.ariaExpanded.switcherOpen = await switcher.evaluate((el) => ({
    expanded: el.getAttribute('aria-expanded'),
    hostExpanded: el.closest('ui-button')?.getAttribute('aria-expanded') || null,
    menu: !!document.querySelector('#app-switcher-menu, [role="dialog"], [role="menu"]'),
  }));
  await shot(page, 'hub-1280-switcher-open');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  report.ariaExpanded.switcherClosed = await page.evaluate(() => {
    const el = document.querySelector('button.app-switcher__toggle');
    return {
      expanded: el?.getAttribute('aria-expanded'),
      menu: !!document.querySelector('#app-switcher-menu[open], [role="dialog"]'),
      focus: (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '').trim().slice(0, 60),
    };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub');
  await page.locator('.phone-dock button', { hasText: 'Apps' }).click();
  await page.waitForTimeout(300);
  report.ariaExpanded.appsOpen = await page.evaluate(() => {
    const apps = [...document.querySelectorAll('.phone-dock button')].find((b) => b.textContent.trim() === 'Apps');
    return { expanded: apps?.getAttribute('aria-expanded'), sheet: !!document.querySelector('#app-switcher-menu, [role="dialog"]') };
  });
  await shot(page, 'hub-390-apps-open');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  report.ariaExpanded.appsClosed = await page.evaluate(() => {
    const apps = [...document.querySelectorAll('.phone-dock button')].find((b) => b.textContent.trim() === 'Apps');
    return { expanded: apps?.getAttribute('aria-expanded'), focus: (document.activeElement?.textContent || '').trim().slice(0, 40) };
  });

  // 200% text
  const screens = [['hub', '/hub'], ['finance', '/finance'], ['travel', '/travel'], ['media', '/media'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['garage', '/garage'], ['settings', '/settings'], ['login', '/auth/login']];
  for (const [name, path] of screens) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      if (name === 'login') {
        // stay in session; login may redirect
      }
      await settle(page, path);
      if (name === 'finance') await page.getByText(/Net worth|Unlock/i).first().waitFor({ timeout: 12000 }).catch(() => {});
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await page.waitForTimeout(400);
      report.zoom200[name][key] = await page.evaluate(() => {
        const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        const controls = [...document.querySelectorAll('a, button')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0;
        }).slice(0, 40).map((el) => {
          const r = el.getBoundingClientRect();
          return { name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height };
        });
        const overlaps = [];
        for (let i = 0; i < controls.length; i += 1) {
          for (let j = i + 1; j < controls.length; j += 1) {
            const a = controls[i]; const b = controls[j];
            const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            if (ox > 4 && oy > 4) overlaps.push({ a: a.name, b: b.name, ox: Math.round(ox), oy: Math.round(oy) });
          }
        }
        return {
          overflowX,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          overlapCount: overlaps.length,
          overlaps: overlaps.slice(0, 12),
          h1: document.querySelector('h1')?.textContent?.trim() || null,
          url: location.href,
        };
      });
      await shot(page, `${name}-${key}-zoom200`);
    }
  }

  // keyboard
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of screens.filter(([n]) => n !== 'login')) {
    await settle(page, path);
    await page.evaluate(() => { document.body.setAttribute('tabindex', '-1'); document.body.focus(); });
    await page.keyboard.press('Tab');
    const skip = await page.evaluate(() => ({
      text: (document.activeElement?.textContent || '').trim(),
      skip: document.activeElement?.classList.contains('skip-link'),
    }));
    const samples = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      samples.push(await page.evaluate(() => {
        const el = document.activeElement;
        const s = el ? getComputedStyle(el) : null;
        return {
          name: (el?.getAttribute('aria-label') || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
          outline: s ? `${s.outlineStyle} ${s.outlineWidth}` : null,
          ok: !!(s && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1.5),
        };
      }));
    }
    report.keyboard[name] = { skip, samples, missing: samples.filter((s) => s && !s.ok) };
  }

  await save();
  await ctx.close();

  // reduced motion
  const mctx = await newContext({ reducedMotion: 'reduce' });
  const mp = await mctx.newPage();
  await unlock(mp);
  await settle(mp, '/town/clinic');
  report.reducedMotion.match = await mp.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const t0 = Date.now();
  await mp.getByRole('button', { name: /Add weight/i }).first().click();
  await mp.locator('[role="dialog"]').waitFor({ timeout: 4000 }).catch(() => {});
  report.reducedMotion.dialogMs = Date.now() - t0;
  report.reducedMotion.dialogOpen = await mp.locator('[role="dialog"]').count();
  await shot(mp, 'clinic-390-reduced-motion');
  await settle(mp, '/hub');
  await shot(mp, 'hub-390-reduced-motion');
  await settle(mp, '/town');
  await shot(mp, 'town-390-reduced-motion');
  await mctx.close();

  // dark + contrast
  const dctx = await newContext({ theme: 'dark', colorScheme: 'dark' });
  const dp = await dctx.newPage();
  await unlock(dp);
  const parse = (value) => {
    const m = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    return m ? { r: +m[1], g: +m[2], b: +m[3] } : null;
  };
  for (const [name, path] of screens.filter(([n]) => n !== 'login')) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await dp.setViewportSize({ width: w, height: h });
      await settle(dp, path);
      if (name === 'finance') await dp.getByText('Net worth').first().waitFor({ timeout: 15000 }).catch(() => {});
      await dp.evaluate(() => { document.body.setAttribute('tabindex', '-1'); document.body.focus(); });
      await dp.keyboard.press('Tab');
      report.dark[name][key] = await dp.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        skip: document.activeElement?.classList.contains('skip-link'),
        skipText: (document.activeElement?.textContent || '').trim(),
      }));
      await shot(dp, `${name}-${key}-dark`);
    }
  }
  await dp.setViewportSize({ width: 1280, height: 800 });
  await settle(dp, '/finance');
  await dp.getByText('Net worth').first().waitFor({ timeout: 15000 }).catch(() => {});
  report.contrast11.dark = await dp.evaluate(() => {
    const lum = ({ r, g, b }) => {
      const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const parse = (value) => {
      const m = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? { r: +m[1], g: +m[2], b: +m[3] } : null;
    };
    const bgOf = (el) => {
      let n = el;
      while (n) {
        const c = parse(getComputedStyle(n).backgroundColor);
        const a = getComputedStyle(n).backgroundColor;
        if (c && !/rgba\(\d+, \d+, \d+, 0\)/.test(a) && a !== 'transparent') return c;
        n = n.parentElement;
      }
      return { r: 16, g: 25, b: 31 };
    };
    return [...document.querySelectorAll('.month-plot__tick')].slice(0, 8).map((el) => {
      const fg = parse(getComputedStyle(el).color);
      const bg = bgOf(el);
      const L1 = lum(fg); const L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      return { text: el.textContent.trim(), fontSize: getComputedStyle(el).fontSize, color: getComputedStyle(el).color, bg, ratio: Math.round(ratio * 100) / 100, fail: ratio < 4.5 };
    });
  });
  await shot(dp, 'finance-1280-dark-contrast');
  await dctx.close();

  // light contrast already measured; reconfirm selected tick
  const lctx = await newContext({ viewport: { width: 1280, height: 800 } });
  const lp = await lctx.newPage();
  await unlock(lp);
  await settle(lp, '/finance');
  report.contrast11.light = await lp.evaluate(() => {
    const lum = ({ r, g, b }) => {
      const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const parse = (value) => {
      const m = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? { r: +m[1], g: +m[2], b: +m[3] } : null;
    };
    return [...document.querySelectorAll('.month-plot__tick')].slice(0, 8).map((el) => {
      const fg = parse(getComputedStyle(el).color);
      const bg = { r: 246, g: 245, b: 238 };
      const L1 = lum(fg); const L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      return { text: el.textContent.trim(), fontSize: getComputedStyle(el).fontSize, color: getComputedStyle(el).color, ratio: Math.round(ratio * 100) / 100, fail: ratio < 4.5 };
    });
  });
  await lctx.close();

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
