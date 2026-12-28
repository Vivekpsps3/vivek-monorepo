import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString(), display: process.env.DISPLAY || '' };
const save = () => writeFile(`${out}/strict-f-followup.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/strict-f-${name}.png`, fullPage: false });

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function newContext(viewport) {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  return context;
}

async function clickInner(locator) {
  const inner = locator.locator('button, a').first();
  if (await inner.count()) await inner.click();
  else await locator.click();
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(800);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    const unlockBtn = page.locator('ui-button').filter({ hasText: /^Unlock$/ }).first();
    if (await unlockBtn.count()) await clickInner(unlockBtn);
    else await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
  await page.getByText('Net worth').first().waitFor({ timeout: 25000 }).catch(() => {});
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('h1, h2').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1400);
}

async function applyText200(page) {
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(500);
  return page.evaluate(() => ({
    htmlFont: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
  }));
}

async function firstSkip(page) {
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(120);
  return page.evaluate(() => {
    const el = document.activeElement;
    const s = el ? getComputedStyle(el) : null;
    const r = el?.getBoundingClientRect();
    return {
      tag: el?.tagName || '',
      className: String(el?.className || ''),
      text: (el?.textContent || '').trim(),
      outline: s ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : '',
      outlineOffset: s?.outlineOffset || '',
      box: r ? { w: r.width, h: r.height, x: r.x, y: r.y } : null,
    };
  });
}

function accNameExpr() {
  return `(() => {
    const el = document.activeElement;
    return el;
  })()`;
}

try {
  // 1280 follow-up
  {
    const ctx = await newContext({ width: 1280, height: 800 });
    const page = await ctx.newPage();
    await unlock(page);

    await settle(page, '/hub');
    report.hub1280Skip = await firstSkip(page);
    await shot(page, 'hub-1280-first-tab-skip');

    await settle(page, '/finance');
    await page.locator('button.month-plot__day').first().waitFor({ timeout: 20000 });
    report.finance1280Links = await page.evaluate(() => {
      const pack = (el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          className: String(el.className || '').slice(0, 80),
          name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
          href: el.getAttribute('href') || '',
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          x: Math.round(r.x * 10) / 10,
          y: Math.round(r.y * 10) / 10,
          minH: s.minHeight,
          minW: s.minWidth,
          display: s.display,
          parent: el.parentElement ? `${el.parentElement.tagName.toLowerCase()}.${String(el.parentElement.className || '').slice(0, 40)}` : '',
        };
      };
      const food = [...document.querySelectorAll('a, button')].filter((el) => /^(Food|Harbor Ferry)$/.test((el.textContent || '').trim()));
      const pins = [...document.querySelectorAll('button.month-plot__pin')].map(pack);
      const rows = [...document.querySelectorAll('.month-plot__rows a')].map(pack);
      const tracks = document.querySelector('.month-plot__tracks');
      return { matches: food.map(pack), pins, rows, tracksScroll: tracks ? { scrollLeft: tracks.scrollLeft, scrollW: tracks.scrollWidth, clientW: tracks.clientWidth } : null };
    });

    const tracks = page.locator('.month-plot__tracks');
    await tracks.evaluate((el) => { el.scrollLeft = 0; });
    await page.waitForTimeout(200);
    report.finance1280Day1 = await page.evaluate(() => {
      const days = [...document.querySelectorAll('button.month-plot__day')];
      const first = days[0];
      const last = days[days.length - 1];
      const tracks = document.querySelector('.month-plot__tracks');
      const fr = first.getBoundingClientRect();
      const lr = last.getBoundingClientRect();
      const tr = tracks.getBoundingClientRect();
      return {
        scrollLeft: tracks.scrollLeft,
        first: { name: first.getAttribute('aria-label'), w: Math.round(fr.width * 10) / 10, h: Math.round(fr.height * 10) / 10, x: Math.round(fr.x * 10) / 10, fullyInTracks: fr.left >= tr.left - 1 && fr.right <= tr.right + 1 },
        last: { name: last.getAttribute('aria-label'), w: Math.round(lr.width * 10) / 10, x: Math.round(lr.x * 10) / 10, fullyInTracks: lr.left >= tr.left - 1 && lr.right <= tr.right + 1 },
      };
    });
    await shot(page, 'finance-1280-day1');
    await tracks.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await page.waitForTimeout(200);
    report.finance1280Day31 = await page.evaluate(() => {
      const days = [...document.querySelectorAll('button.month-plot__day')];
      const first = days[0];
      const last = days[days.length - 1];
      const tracks = document.querySelector('.month-plot__tracks');
      const fr = first.getBoundingClientRect();
      const lr = last.getBoundingClientRect();
      const tr = tracks.getBoundingClientRect();
      return {
        scrollLeft: Math.round(tracks.scrollLeft),
        first: { name: first.getAttribute('aria-label'), x: Math.round(fr.x * 10) / 10, fullyInTracks: fr.left >= tr.left - 1 && fr.right <= tr.right + 1 },
        last: { name: last.getAttribute('aria-label'), w: Math.round(lr.width * 10) / 10, h: Math.round(lr.height * 10) / 10, x: Math.round(lr.x * 10) / 10, fullyInTracks: lr.left >= tr.left - 1 && lr.right <= tr.right + 1 },
      };
    });
    await shot(page, 'finance-1280-day31');

    // click a day with posted rows if possible: try day 15 which had a bar
    const day15 = page.locator('button.month-plot__day').nth(14);
    if (await day15.count()) {
      await day15.scrollIntoViewIfNeeded();
      await day15.click();
      await page.waitForTimeout(400);
      report.finance1280AfterDay15 = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.month-plot__rows a, .month-plot__rows li')].map((el) => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName.toLowerCase(), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
        });
        const pins = [...document.querySelectorAll('button.month-plot__pin')].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
        });
        return { rows, pins, readout: document.querySelector('.month-plot__readout')?.textContent?.replace(/\s+/g, ' ').trim() };
      });
      await shot(page, 'finance-1280-day15');
    }

    await settle(page, '/pixels');
    await page.locator('#pixel-day-2026-01-01').waitFor({ timeout: 20000 });
    report.pixels1280Hit = await page.evaluate(() => {
      const close = [...document.querySelectorAll('button, a')].find((el) => (el.textContent || '').trim() === 'Close');
      const open = [...document.querySelectorAll('button, a')].find((el) => (el.textContent || '').trim() === 'Open this day');
      const cell = document.querySelector('#pixel-day-2026-01-01');
      const hit = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const top = document.elementFromPoint(cx, cy);
        return {
          name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60),
          box: { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10 },
          topTag: top?.tagName || '',
          topName: (top?.getAttribute?.('aria-label') || top?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          same: top === el || el.contains(top),
        };
      };
      const overlappingCells = [...document.querySelectorAll('.year-grid button.pixel')].filter((el) => {
        if (!close) return false;
        const a = el.getBoundingClientRect();
        const b = close.getBoundingClientRect();
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return ix > 1 && iy > 1;
      }).slice(0, 8).map((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return { id: el.id, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: r.width, h: r.height, visibility: s.visibility };
      });
      return { close: hit(close), open: hit(open), cell: hit(cell), overlappingCells };
    });
    await shot(page, 'pixels-1280-year-hit');

    // keyboard on year grid
    await page.locator('#pixel-day-2026-10-29').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
    report.pixels1280Arrow = await page.evaluate(() => ({
      id: document.activeElement?.id || '',
      name: document.activeElement?.getAttribute('aria-label') || '',
      outline: getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth,
    }));

    await settle(page, '/town');
    report.town1280Skip = await firstSkip(page);
    report.town1280Text200 = await applyText200(page);
    report.town1280Habits200 = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('button, a, p, span, li, h2, h3')].filter((el) => /Synthetic habit/.test(el.textContent || '') && (el.children.length === 0 || el.matches('button, a')));
      return [...document.querySelectorAll('*')].filter((el) => {
        const t = (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && /Synthetic habit/.test(n.textContent || '')));
        return t;
      }).slice(0, 12).map((el) => {
        const textNode = [...el.childNodes].find((n) => n.nodeType === 3 && /Synthetic/.test(n.textContent || ''));
        const text = (textNode?.textContent || el.textContent || '').trim();
        const chars = [];
        if (textNode) {
          for (let i = 0; i < textNode.textContent.length; i += 1) {
            const cr = document.createRange();
            cr.setStart(textNode, i);
            cr.setEnd(textNode, i + 1);
            const rr = cr.getBoundingClientRect();
            chars.push({ ch: textNode.textContent[i], top: Math.round(rr.top), left: Math.round(rr.left) });
          }
        }
        const lines = {};
        for (const c of chars) lines[c.top] = (lines[c.top] || '') + c.ch;
        const r = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase(),
          className: String(el.className || '').slice(0, 60),
          text,
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          lineCount: Object.keys(lines).length,
          lines: Object.values(lines),
        };
      });
    });
    await shot(page, 'town-1280-text200-habits');

    await settle(page, '/town/clinic');
    report.clinic1280Names = {
      weightLabel: await page.getByLabel('Weight (lb)').count(),
      weightRequiredName: await page.getByLabel(/Weight \(lb\)/).evaluate((el) => ({
        id: el.id,
        labels: [...(el.labels || [])].map((l) => l.textContent.replace(/\s+/g, ' ').trim()),
        aria: el.getAttribute('aria-label'),
      })).catch(() => null),
      progressLike: await page.locator('#health-clinic-weight').evaluate((el) => {
        const lab = document.querySelector(`label[for="${el.id}"]`);
        return {
          labelHtml: lab ? lab.innerHTML.slice(0, 240) : '',
          labelText: lab ? lab.textContent.replace(/\s+/g, ' ').trim() : '',
          requiredMark: lab ? [...lab.querySelectorAll('[aria-hidden="true"], .required, abbr')].map((n) => ({ text: n.textContent, hidden: n.getAttribute('aria-hidden') })) : [],
        };
      }),
    };

    await settle(page, '/media/item/180');
    report.media1280Names = {
      progressCount: await page.getByLabel('Progress', { exact: true }).count(),
      unitCount: await page.getByLabel('Unit', { exact: true }).count(),
      progress: await page.locator('input[name="progress"]').evaluate((el) => ({
        id: el.id,
        labels: [...(el.labels || [])].map((l) => l.textContent.replace(/\s+/g, ' ').trim()),
        box: (() => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
      })),
      unit: await page.locator('select[name="unit"]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id, labels: [...(el.labels || [])].map((l) => l.textContent.replace(/\s+/g, ' ').trim()), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
      }).catch(() => null),
      clearRating: await page.getByRole('button', { name: /Clear rating/i }).or(page.getByRole('link', { name: /Clear rating/i })).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, name: (el.getAttribute('aria-label') || el.textContent || '').trim() };
      }).catch(() => null),
    };

    await ctx.close();
  }

  // 390 follow-up
  {
    const ctx = await newContext({ width: 390, height: 844 });
    const page = await ctx.newPage();
    await unlock(page);

    await settle(page, '/hub');
    report.hub390Skip = await firstSkip(page);
    await shot(page, 'hub-390-first-tab-skip');
    report.hub390Pins = await page.evaluate(() => {
      return [...document.querySelectorAll('a, button')].filter((el) => /Holdings|Trips|Library|Open Town|Open in Pixels|Show all/.test((el.textContent || '').trim())).map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').replace(/\s+/g, ' ').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
      });
    });

    await settle(page, '/finance');
    report.finance390Pins = await page.evaluate(() => [...document.querySelectorAll('button.month-plot__pin, .month-plot__rows a')].map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.y * 10) / 10 };
    }));
    // open a day that may have rows: click 22-28
    const dayButtons = page.locator('button.month-plot__day');
    const n = await dayButtons.count();
    report.finance390DayCount = n;
    for (let i = 0; i < n; i += 1) {
      await dayButtons.nth(i).click();
      await page.waitForTimeout(150);
      const rows = await page.locator('.month-plot__rows a').count();
      if (rows) {
        report.finance390PostedDay = await page.evaluate(() => ({
          readout: document.querySelector('.month-plot__readout')?.textContent?.replace(/\s+/g, ' ').trim(),
          rows: [...document.querySelectorAll('.month-plot__rows a')].map((el) => {
            const r = el.getBoundingClientRect();
            return { text: (el.textContent || '').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
          }),
        }));
        await shot(page, 'finance-390-posted-row');
        break;
      }
    }

    await settle(page, '/media/library');
    report.media390LibraryNames = await page.evaluate(() => [...document.querySelectorAll('a[href*="/media/item/"]')].slice(0, 8).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        href: el.getAttribute('href'),
        text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        aria: el.getAttribute('aria-label'),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
      };
    }));

    await settle(page, '/media/item/180');
    report.media390FieldNames = {
      progress: await page.getByLabel('Progress', { exact: true }).count(),
      unit: await page.getByLabel('Unit', { exact: true }).count(),
    };
    await page.getByLabel('Progress', { exact: true }).focus();
    await page.waitForTimeout(300);
    report.media390ProgressDock = await page.evaluate(() => {
      const editing = document.querySelector('nav.phone-dock[aria-label="Editing"]');
      const phone = document.querySelector('nav.phone-dock[aria-label="Phone"]');
      return {
        active: document.activeElement?.getAttribute('name') || document.activeElement?.id,
        editing: editing ? [...editing.querySelectorAll('button')].map((b) => b.textContent.trim()) : null,
        phoneVisible: phone ? getComputedStyle(phone).display !== 'none' : false,
      };
    });

    await settle(page, '/town/clinic');
    report.clinic390Names = {
      weight: await page.getByLabel('Weight (lb)').count(),
      measured: await page.getByLabel('Measured on').count(),
    };

    await settle(page, '/town');
    await applyText200(page);
    report.town390Habits200 = await page.evaluate(() => {
      return [...document.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && /Synthetic habit/.test(n.textContent || ''))).slice(0, 8).map((el) => {
        const textNode = [...el.childNodes].find((n) => n.nodeType === 3 && /Synthetic/.test(n.textContent || ''));
        const chars = [];
        if (textNode) {
          for (let i = 0; i < textNode.textContent.length; i += 1) {
            const cr = document.createRange();
            cr.setStart(textNode, i);
            cr.setEnd(textNode, i + 1);
            chars.push({ ch: textNode.textContent[i], top: Math.round(cr.getBoundingClientRect().top) });
          }
        }
        const lines = {};
        for (const c of chars) lines[c.top] = (lines[c.top] || '') + c.ch;
        return { text: (textNode?.textContent || '').trim(), lines: Object.values(lines), w: Math.round(el.getBoundingClientRect().width * 10) / 10 };
      });
    });

    await ctx.close();
  }

  report.finishedAt = new Date().toISOString();
  await save();
  console.log(JSON.stringify({ msg: 'followup-done' }));
} catch (err) {
  report.fatal = String(err && err.stack || err);
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
