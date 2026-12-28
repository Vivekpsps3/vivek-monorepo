import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const prior = JSON.parse(await readFile(`${out}/d27-strict-a11y.json`, 'utf8'));
const report = {
  startedAt: new Date().toISOString(),
  display: process.env.DISPLAY || '',
  remasure: {},
  dialogs: {},
  forms: {},
  zoom200: {},
  keyboard: {},
  reducedMotion: {},
  dark: {},
  contrast11: {},
  ariaExpanded: {},
  requiredNames: {},
  incomplete: [],
  errors: [],
};

const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));
async function save() {
  report.updatedAt = new Date().toISOString();
  await writeFile(`${out}/d27-remainder.json`, JSON.stringify(report, null, 2));
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function newContext(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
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

const shot = (page, name) => page.screenshot({ path: `${out}/d27-${name}.png`, fullPage: false });

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
  if (page.url().includes('/vault/unlock') || /Unlock your vault/.test(await page.locator('body').innerText())) {
    if (!page.url().includes('/vault/unlock')) {
      await page.goto(base + '/finance/vault/unlock', { waitUntil: 'domcontentloaded' });
    }
    await page.locator('#vault-passphrase').waitFor({ timeout: 20000 });
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
  await page.getByText(/Net worth|Unlock|Create your vault/i).first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(800);
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(400);
  await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1200);
}

function visInfo() {
  return (el) => {
    if (!(el instanceof HTMLElement)) return false;
    if (typeof el.checkVisibility === 'function') {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    }
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const closed = el.closest('details:not([open])');
    if (closed && !el.closest('summary')) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  };
}

async function firstTabSkip(page) {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && active !== document.body) active.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return { ok: false };
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      className: String(el.className),
      text: (el.textContent || '').trim().slice(0, 80),
      href: el.getAttribute('href'),
      visible: r.width > 0 && r.height > 0 && r.top >= 0 && r.top < innerHeight,
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      isSkip: el.classList.contains('skip-link') || /skip to/i.test(el.textContent || ''),
    };
  });
}

async function scrollMainBottom(page) {
  return page.evaluate(async () => {
    const nodes = [
      document.querySelector('#workspace-content'),
      document.querySelector('#main-content'),
      document.scrollingElement,
      document.documentElement,
      document.body,
    ].filter(Boolean);
    const scrolled = [];
    for (const el of nodes) {
      const before = el.scrollTop;
      el.scrollTop = el.scrollHeight;
      scrolled.push({
        id: el.id || el.tagName,
        before,
        after: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      });
    }
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return scrolled;
  });
}

try {
  const ctx = await newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('dialog', async (d) => { report.lastNativeDialog = d.message(); await d.accept(); });
  await unlock(page);

  // Skip-focused screenshots
  const loginCtx = await newContext({ cookies: false, viewport: { width: 390, height: 844 } });
  const loginPage = await loginCtx.newPage();
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(600);
  report.remasure.login390Skip = await firstTabSkip(loginPage);
  await shot(loginPage, 'login-390-skip-focused');
  report.requiredNames.login = await loginPage.evaluate(() => {
    const acc = (el) => {
      if (el.getAttribute('aria-labelledby')) {
        return el.getAttribute('aria-labelledby').split(/\s+/).map((id) => document.getElementById(id)?.innerText || '').join(' ').trim();
      }
      if (el.labels?.length) {
        return [...el.labels].map((lab) => {
          const clone = lab.cloneNode(true);
          clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
          return clone.textContent || '';
        }).join(' ').replace(/\s+/g, ' ').trim();
      }
      return el.getAttribute('aria-label') || '';
    };
    return [...document.querySelectorAll('input')].map((el) => ({
      id: el.id, required: el.required, accName: acc(el),
      visibleLabel: el.labels?.[0]?.innerText || null,
    }));
  });
  await loginPage.setViewportSize({ width: 1280, height: 800 });
  await loginPage.goto(base + '/auth/login', { waitUntil: 'domcontentloaded' });
  await loginPage.waitForTimeout(500);
  report.remasure.login1280Skip = await firstTabSkip(loginPage);
  await shot(loginPage, 'login-1280-skip-focused');
  await loginCtx.close();

  // Hub pins
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/hub');
    report.remasure[`hubPins${key}`] = await page.evaluate(() => {
      return [...document.querySelectorAll('a, button')].filter((el) => /^(Holdings|Trips|Library)$/i.test((el.textContent || '').trim())).map((el) => {
        const r = el.getBoundingClientRect();
        return { name: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x), y: Math.round(r.y) };
      });
    });
  }

  // Finance targets
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/finance');
    await page.getByText('Net worth').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    report.remasure[`finance${key}`] = await page.evaluate(() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return {
          name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          x: Math.round(r.x * 10) / 10,
          y: Math.round(r.y * 10) / 10,
        };
      };
      const close = document.querySelector('.month-plot__close');
      const activity = document.querySelector('.month-plot__activity');
      const days = [...document.querySelectorAll('button.month-plot__day')].slice(0, 8).map(box);
      const tableDays = [...document.querySelectorAll('button.month-plot__table-day')].slice(0, 4).map(box);
      const ticks = [...document.querySelectorAll('.month-plot__tick')].slice(0, 6).map((el) => {
        const s = getComputedStyle(el);
        return { text: el.textContent.trim(), fontSize: s.fontSize, color: s.color };
      });
      return {
        close: close ? box(close) : null,
        activity: activity ? box(activity) : null,
        days,
        tableDays,
        ticks,
        dayCount: document.querySelectorAll('button.month-plot__day').length,
      };
    });
    await shot(page, `finance-${key}-plot`);
  }

  // Pixels year + month
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/pixels');
    report.remasure[`pixelsYear${key}`] = await page.evaluate(() => {
      const cells = [...document.querySelectorAll('#pixel-day-2026-01-01, [id^="pixel-day-"]')];
      const sample = cells.slice(0, 6).map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id, name: el.getAttribute('aria-label'), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
      });
      return { count: cells.length, sample, minH: Math.min(...cells.map((el) => el.getBoundingClientRect().height)), minW: Math.min(...cells.map((el) => el.getBoundingClientRect().width)) };
    });
    if (key === '390') {
      const month = page.getByLabel(/Month view/i).or(page.locator('select')).first();
      const monthBtn = page.getByRole('button', { name: /Month view/i }).first();
      if (await page.locator('select').count()) {
        const sel = page.locator('select').first();
        const options = await sel.locator('option').allTextContents();
        report.remasure.pixelsMonthOptions = options;
        const monthOpt = options.find((o) => /month/i.test(o));
        if (monthOpt) await sel.selectOption({ label: monthOpt });
      } else if (await monthBtn.count()) {
        await monthBtn.click();
      }
      await page.waitForTimeout(500);
      report.remasure.pixelsMonth390 = await page.evaluate(() => {
        const cells = [...document.querySelectorAll('button, [role="gridcell"]')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 20 && r.height > 20 && r.top > 80 && r.top < 700;
        }).slice(0, 12).map((el) => {
          const r = el.getBoundingClientRect();
          return { name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, cls: String(el.className).slice(0, 40) };
        });
        return cells;
      });
      await shot(page, 'pixels-390-month');
    }
    const scrolled = await scrollMainBottom(page);
    report.remasure[`pixelsLast${key}`] = { scrolled, ...(await page.evaluate(() => {
      const main = document.querySelector('#workspace-content') || document.body;
      const texts = (main.innerText || '').trim().split('\n').filter(Boolean).slice(-5);
      const last = [...main.querySelectorAll('p, button, a, summary, h2')].filter((el) => el.getBoundingClientRect().height > 0).sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
      const r = last?.getBoundingClientRect();
      const dock = document.querySelector('.phone-dock');
      const dockTop = dock && getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect().top : innerHeight;
      return {
        texts,
        last: last ? { name: (last.textContent || '').trim().slice(0, 80), top: r.top, bottom: r.bottom, dockTop, visible: r.top < dockTop && r.bottom > 0 } : null,
      };
    })) };
    await shot(page, `pixels-${key}-bottom-remeasure`);
  }

  // Town visibility-aware overlaps, closed and open view controls
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/town');
    const measureTown = async (label) => page.evaluate((label) => {
      const visible = (el) => {
        if (!(el instanceof HTMLElement)) return false;
        if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
        const closed = el.closest('details:not([open])');
        if (closed && !el.closest('summary') && el !== closed.querySelector('summary')) return false;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width >= 1 && r.height >= 1 && s.visibility !== 'hidden' && s.display !== 'none';
      };
      const nodes = [...document.querySelectorAll('a[href], button, summary, input, select')].filter(visible);
      const targets = nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          selector: el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`,
          x: r.x, y: r.y, w: r.width, h: r.height,
          inView: r.bottom > 0 && r.top < innerHeight,
        };
      });
      const overlaps = [];
      const inView = targets.filter((t) => t.inView);
      for (let i = 0; i < inView.length; i += 1) {
        for (let j = i + 1; j < inView.length; j += 1) {
          const a = inView[i]; const b = inView[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 2 && oy > 2) overlaps.push({ a: a.name, b: b.name, ox: Math.round(ox * 10) / 10, oy: Math.round(oy * 10) / 10 });
        }
      }
      const view = document.querySelector('details.scene-settings');
      const buildings = document.querySelector('details.building-picker');
      return {
        label,
        viewOpen: view ? view.open : null,
        buildingsOpen: buildings ? buildings.open : null,
        overlapCount: overlaps.length,
        overlaps: overlaps.slice(0, 20),
        zoom: targets.find((t) => /zoom in/i.test(t.name)) || null,
        play: targets.find((t) => /play town sound/i.test(t.name)) || null,
      };
    }, label);
    report.remasure[`town${key}Closed`] = await measureTown('closed');
    await shot(page, `town-${key}-controls-closed`);
    const summary = page.locator('details.scene-settings > summary').first();
    if (await summary.count()) {
      await summary.click();
      await page.waitForTimeout(300);
    }
    report.remasure[`town${key}Open`] = await measureTown('open');
    await shot(page, `town-${key}-controls-open`);
  }

  // Clinic page form + required names + dialog
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/town/clinic');
    report.requiredNames[`clinicPage${key}`] = await page.evaluate(() => {
      const acc = (el) => {
        if (el.labels?.length) {
          return [...el.labels].map((lab) => {
            const clone = lab.cloneNode(true);
            clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
            return clone.textContent || '';
          }).join(' ').replace(/\s+/g, ' ').trim();
        }
        return el.getAttribute('aria-label') || '';
      };
      return [...document.querySelectorAll('input, select, textarea')].filter((el) => el.offsetParent).map((el) => ({
        id: el.id,
        required: el.required,
        accName: acc(el),
        visibleLabel: el.closest('.ui-field')?.querySelector('label, .ui-field__label')?.innerText || el.labels?.[0]?.innerText || null,
        requiredSpan: el.closest('.ui-field')?.querySelector('.ui-field__required')?.outerHTML || null,
      }));
    });
    const weight = page.locator('#health-weight, input[name="weight"]').first();
    if (await weight.count()) {
      await weight.click();
      await page.waitForTimeout(350);
      report.forms[`clinic${key}FocusDock`] = await page.evaluate(() => {
        const d = document.querySelector('.phone-dock');
        const save = [...document.querySelectorAll('button')].find((b) => /^save$/i.test((b.textContent || '').trim()));
        const cancel = [...document.querySelectorAll('button')].find((b) => /^cancel$/i.test((b.textContent || '').trim()));
        const box = (el) => el ? (({ x, y, width, height }) => ({ x, y, w: width, h: height }))(el.getBoundingClientRect()) : null;
        return {
          dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null,
          save: box(save),
          cancel: box(cancel),
          adjacent: save && cancel ? Math.abs(save.getBoundingClientRect().y - cancel.getBoundingClientRect().y) < 12 : null,
        };
      });
      await shot(page, `clinic-${key}-form-focused`);
    }
    if (key === '390') {
      await page.setViewportSize({ width: 390, height: 420 });
      await page.waitForTimeout(250);
      report.forms.clinic390KeyboardProxy = await page.evaluate(() => {
        const field = document.querySelector('#health-weight, input[name="weight"]');
        const cancel = [...document.querySelectorAll('button')].find((b) => /^cancel$/i.test((b.textContent || '').trim()));
        const save = [...document.querySelectorAll('button')].find((b) => /^save$/i.test((b.textContent || '').trim()));
        const dock = document.querySelector('.phone-dock');
        const box = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { top: Math.round(r.top), bottom: Math.round(r.bottom), visible: r.bottom > 0 && r.top < innerHeight, fully: r.top >= 0 && r.bottom <= innerHeight };
        };
        return { vh: innerHeight, field: box(field), cancel: box(cancel), save: box(save), dock: dock ? { text: dock.innerText.replace(/\s+/g, ' ').trim(), ...box(dock) } : null, note: 'viewport shrink proxy; DISPLAY empty' };
      });
      await shot(page, 'clinic-390-keyboard-proxy');
      await page.setViewportSize({ width: 390, height: 844 });
    }

    // Dialog via Add weight if it opens a dialog; otherwise page form already captured
    const add = page.getByRole('button', { name: /Add weight/i }).first();
    if (await add.count()) {
      const invokerName = (await add.innerText()).trim();
      await add.click();
      await page.waitForTimeout(400);
      const dialog = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        if (!d) return { open: false };
        const buttons = [...d.querySelectorAll('button')].map((b) => {
          const r = b.getBoundingClientRect();
          return { name: (b.textContent || '').trim(), x: r.x, y: r.y, w: r.width, h: r.height };
        });
        return { open: true, title: d.querySelector('h2,h1')?.textContent?.trim(), buttons };
      });
      report.dialogs[`clinicAdd${key}`] = dialog;
      await shot(page, `clinic-${key}-after-add`);
      if (dialog.open) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        report.dialogs[`clinicAdd${key}Return`] = await page.evaluate((invokerName) => {
          const el = document.activeElement;
          return {
            name: (el?.getAttribute('aria-label') || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
            dialogOpen: !!document.querySelector('[role="dialog"]'),
            returned: ((el?.textContent || '').trim() === invokerName) || /add weight/i.test(el?.textContent || ''),
          };
        }, invokerName);
      }
    }
    report.remasure[`clinicPieces${key}`] = await page.evaluate(() => {
      return [...document.querySelectorAll('button.piece')].map((el) => {
        const r = el.getBoundingClientRect();
        return { name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x), y: Math.round(r.y) };
      });
    });
  }

  // Garage reading form + editing dock
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page, '/garage');
    const addReading = page.getByRole('button', { name: /Add reading|Update reading/i }).first();
    report.forms[`garage${key}`] = { addReading: await addReading.count() };
    if (await addReading.count()) {
      await addReading.click();
      await page.waitForTimeout(500);
      const field = page.locator('input:not([type="hidden"])').first();
      if (await field.count()) await field.click();
      await page.waitForTimeout(300);
      report.forms[`garage${key}Reading`] = await page.evaluate(() => {
        const d = document.querySelector('.phone-dock');
        const labels = [...document.querySelectorAll('label, .ui-field__label')].map((l) => l.innerText.trim()).slice(0, 8);
        const fields = [...document.querySelectorAll('input, select, textarea')].filter((el) => el.offsetParent).map((el) => ({
          id: el.id, required: el.required,
          accName: el.labels?.[0] ? (() => { const c = el.labels[0].cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); })() : (el.getAttribute('aria-label') || ''),
        }));
        return {
          dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null,
          labels, fields,
          body: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 280),
        };
      });
      await shot(page, `garage-${key}-reading`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const discard = page.getByRole('button', { name: /Discard|Keep editing|Cancel/i }).first();
      report.dialogs[`garageEscape${key}`] = await page.evaluate(() => ({
        dialog: !!document.querySelector('[role="dialog"]'),
        title: document.querySelector('[role="dialog"] h2, [role="dialog"] h1')?.textContent?.trim() || null,
        text: document.querySelector('[role="dialog"]')?.innerText?.slice(0, 200) || null,
      }));
      if (await page.getByRole('button', { name: /Discard/i }).count()) {
        await page.getByRole('button', { name: /Discard/i }).first().click();
      }
    }
  }

  // Travel plan form dock
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/travel');
  const plan = page.getByRole('link', { name: /Plan a trip/i }).or(page.getByRole('button', { name: /Plan a trip/i })).first();
  if (await plan.count()) await plan.click();
  await page.waitForTimeout(800);
  const dest = page.locator('input, textarea').first();
  if (await dest.count()) await dest.click();
  await page.waitForTimeout(300);
  report.forms.travel390Plan = await page.evaluate(() => {
    const d = document.querySelector('.phone-dock');
    return {
      url: location.href,
      dock: d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null,
      h1: document.querySelector('h1')?.textContent?.trim(),
    };
  });
  await shot(page, 'travel-390-plan-focused');

  // Media add dialog
  await settle(page, '/media');
  const addMedia = page.getByRole('button', { name: /Find something new|Add/i }).first();
  report.dialogs.media390 = { addCount: await addMedia.count(), name: await addMedia.innerText().catch(() => null) };
  if (await addMedia.count()) {
    await addMedia.click();
    await page.waitForTimeout(500);
    report.dialogs.media390Open = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      if (!d) return { open: false, url: location.href, body: document.body.innerText.slice(0, 200) };
      const buttons = [...d.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect();
        return { name: (b.textContent || '').trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      });
      const cancel = buttons.find((b) => /^cancel$/i.test(b.name));
      const commit = buttons.find((b) => /save|add|search/i.test(b.name));
      return { open: true, title: d.querySelector('h1,h2')?.textContent?.trim(), buttons, cancel, commit };
    });
    await shot(page, 'media-390-add');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.dialogs.media390Return = await page.evaluate(() => ({
      name: (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      dialogOpen: !!document.querySelector('[role="dialog"]'),
    }));
  }

  // aria-expanded
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub');
  report.ariaExpanded.dock390 = await page.evaluate(() => [...document.querySelectorAll('.phone-dock button')].map((b) => ({
    name: b.textContent.trim(), expanded: b.getAttribute('aria-expanded'), controls: b.getAttribute('aria-controls'),
  })));
  await page.getByRole('button', { name: 'Apps' }).click();
  await page.waitForTimeout(300);
  report.ariaExpanded.appsOpen = await page.evaluate(() => {
    const apps = [...document.querySelectorAll('.phone-dock button')].find((b) => b.textContent.trim() === 'Apps');
    return { expanded: apps?.getAttribute('aria-expanded'), dialog: !!document.querySelector('[role="dialog"], #app-switcher-menu') };
  });
  await shot(page, 'hub-390-apps-open');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  report.ariaExpanded.appsClosed = await page.evaluate(() => {
    const apps = [...document.querySelectorAll('.phone-dock button')].find((b) => b.textContent.trim() === 'Apps');
    return {
      expanded: apps?.getAttribute('aria-expanded'),
      dialog: !!document.querySelector('[role="dialog"]'),
      focus: (document.activeElement?.textContent || '').trim().slice(0, 40),
    };
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/hub');
  report.ariaExpanded.uiButtons = await page.evaluate(() => [...document.querySelectorAll('ui-button')].map((host) => {
    const inner = host.querySelector('button, a');
    return {
      hostExpanded: host.getAttribute('aria-expanded'),
      innerExpanded: inner?.getAttribute('aria-expanded') || null,
      name: (inner?.getAttribute('aria-label') || inner?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
    };
  }));
  report.ariaExpanded.expandedControls = await page.evaluate(() => [...document.querySelectorAll('[aria-expanded]')].slice(0, 30).map((el) => ({
    tag: el.tagName.toLowerCase(),
    name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
    expanded: el.getAttribute('aria-expanded'),
    inner: el.tagName.toLowerCase() === 'ui-button' ? el.querySelector('button,a')?.getAttribute('aria-expanded') : null,
  })));
  const switcher = page.getByRole('button', { name: /Switch apps/i }).first();
  if (await switcher.count()) {
    report.ariaExpanded.switcherBefore = await switcher.evaluate((el) => ({
      tag: el.tagName, expanded: el.getAttribute('aria-expanded'),
      inner: el.querySelector('button,a')?.getAttribute('aria-expanded') || null,
      host: el.closest('ui-button')?.getAttribute('aria-expanded') || null,
    }));
    await switcher.click();
    await page.waitForTimeout(250);
    report.ariaExpanded.switcherOpen = await page.evaluate(() => {
      const el = document.querySelector('[aria-label*="Switch apps"], button[aria-expanded="true"]');
      return {
        expanded: el?.getAttribute('aria-expanded'),
        tag: el?.tagName,
        inner: el?.querySelector?.('button,a')?.getAttribute('aria-expanded') || null,
        host: el?.closest?.('ui-button')?.getAttribute('aria-expanded') || null,
      };
    });
    await shot(page, 'hub-1280-switcher-open');
    await page.keyboard.press('Escape');
  }

  // 200% text
  const screens = [['hub', '/hub'], ['finance', '/finance'], ['travel', '/travel'], ['media', '/media'], ['town', '/town'], ['clinic', '/town/clinic'], ['pixels', '/pixels'], ['garage', '/garage'], ['settings', '/settings']];
  for (const [name, path] of screens) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page, path);
      if (name === 'finance') await page.getByText('Net worth').first().waitFor({ timeout: 15000 }).catch(() => {});
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await page.waitForTimeout(400);
      report.zoom200[name][key] = await page.evaluate(() => {
        const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        const pins = [...document.querySelectorAll('a, button')].filter((el) => /^(Holdings|Trips|Library|Quick add)$/i.test((el.textContent || '').trim())).map((el) => {
          const r = el.getBoundingClientRect();
          return { name: el.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height };
        });
        const overlaps = [];
        for (let i = 0; i < pins.length; i += 1) {
          for (let j = i + 1; j < pins.length; j += 1) {
            const a = pins[i]; const b = pins[j];
            const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            if (ox > 2 && oy > 2) overlaps.push({ a: a.name, b: b.name, ox, oy });
          }
        }
        return { overflowX, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, pins, overlaps, h1: document.querySelector('h1')?.textContent?.trim() };
      });
      await shot(page, `${name}-${key}-zoom200`);
    }
  }

  // keyboard-only skip + focus
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of screens) {
    await settle(page, path);
    const skip = await firstTabSkip(page);
    const samples = [];
    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press('Tab');
      samples.push(await page.evaluate(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement)) return null;
        const s = getComputedStyle(el);
        return {
          name: (el.getAttribute('aria-label') || el.textContent || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 50),
          outlineWidth: s.outlineWidth, outlineStyle: s.outlineStyle,
          visibleOutline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1.5,
        };
      }));
    }
    report.keyboard[name] = { skip, samples };
  }

  await save();
  await ctx.close();

  // reduced motion
  const motionCtx = await newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const motionPage = await motionCtx.newPage();
  await unlock(motionPage);
  await settle(motionPage, '/town/clinic');
  report.reducedMotion.clinic = await motionPage.evaluate(() => ({
    match: matchMedia('(prefers-reduced-motion: reduce)').matches,
    dataMotion: document.documentElement.getAttribute('data-motion'),
  }));
  const addW = motionPage.getByRole('button', { name: /Add weight/i }).first();
  if (await addW.count()) {
    const t0 = Date.now();
    await addW.click();
    await motionPage.waitForTimeout(50);
    report.reducedMotion.clinicAfterClickMs = Date.now() - t0;
    report.reducedMotion.clinicDialog = await motionPage.locator('[role="dialog"]').count();
    await shot(motionPage, 'clinic-390-reduced-motion');
  }
  await settle(motionPage, '/hub');
  await shot(motionPage, 'hub-390-reduced-motion');
  await motionCtx.close();

  // dark
  const darkCtx = await newContext({ viewport: { width: 390, height: 844 }, theme: 'dark', colorScheme: 'dark' });
  const darkPage = await darkCtx.newPage();
  await unlock(darkPage);
  report.dark = {};
  for (const [name, path] of [...screens, ['login', '/auth/login']]) {
    report.dark[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await darkPage.setViewportSize({ width: w, height: h });
      await settle(darkPage, path);
      if (name === 'finance') await darkPage.getByText(/Net worth|Unlock/i).first().waitFor({ timeout: 15000 }).catch(() => {});
      const skip = await firstTabSkip(darkPage);
      const info = await darkPage.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        ticks: [...document.querySelectorAll('.month-plot__tick')].slice(0, 4).map((el) => {
          const s = getComputedStyle(el);
          return { text: el.textContent.trim(), fontSize: s.fontSize, color: s.color, bg: getComputedStyle(el.parentElement).backgroundColor };
        }),
      }));
      report.dark[name][key] = { ...info, skip };
      await shot(darkPage, `${name}-${key}-dark`);
    }
  }
  await darkCtx.close();

  report.finishedAt = new Date().toISOString();
  await save();
  log('done');
} catch (err) {
  report.errors.push(String(err && err.stack || err));
  report.incomplete.push(String(err));
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
