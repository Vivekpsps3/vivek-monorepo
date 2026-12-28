import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString() };
const save = () => writeFile(`${out}/strict-f-probe.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/strict-f-${name}.png`, fullPage: false });

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function ctxFor(viewport) {
  const context = await browser.newContext({ viewport, timezoneId: 'America/Los_Angeles', hasTouch: true, deviceScaleFactor: 1 });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  return context;
}

async function unlock(page) {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    const unlockBtn = page.locator('ui-button').filter({ hasText: /^Unlock$/ }).locator('button, a').first();
    if (await unlockBtn.count()) await unlockBtn.click();
    else await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('h1, h2').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1400);
}

try {
  {
    const ctx = await ctxFor({ width: 1280, height: 800 });
    const page = await ctx.newPage();
    await unlock(page);
    await settle(page, '/finance');
    const merchant = page.getByRole('link', { name: 'Harbor Ferry' }).first();
    await merchant.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    report.financeMerchant = await merchant.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const row = el.closest('tr, li');
      const rr = row?.getBoundingClientRect();
      return {
        text: el.textContent.trim(),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        rowH: rr ? Math.round(rr.height * 10) / 10 : null,
        rowTag: row?.tagName || '',
      };
    });
    await shot(page, 'finance-1280-merchant-link');
    const cat = page.getByRole('link', { name: 'Food' }).last();
    if (await cat.count()) {
      await cat.scrollIntoViewIfNeeded();
      report.financeCategory = await cat.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const row = el.closest('tr, li');
        const rr = row?.getBoundingClientRect();
        return { text: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, rowH: rr ? Math.round(rr.height * 10) / 10 : null };
      });
      await shot(page, 'finance-1280-category-link');
    }
    await page.locator('button.month-plot__day').nth(14).click();
    await page.waitForTimeout(300);
    const rowLink = page.locator('.month-plot__rows a').first();
    await rowLink.scrollIntoViewIfNeeded();
    report.financeInspectorLink = await rowLink.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const li = el.closest('li');
      const lr = li.getBoundingClientRect();
      return { text: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, liH: Math.round(lr.height * 10) / 10, liW: Math.round(lr.width * 10) / 10 };
    });
    await shot(page, 'finance-1280-inspector-link');

    await settle(page, '/pixels');
    await page.locator('.year-grid button.pixel').first().waitFor({ timeout: 20000 });
    report.pixelsOverlapHit = await page.evaluate(() => {
      const close = [...document.querySelectorAll('button')].find((el) => (el.textContent || '').trim() === 'Close');
      const cell = document.querySelector('#pixel-day-2026-01-31');
      const cr = cell.getBoundingClientRect();
      const top = document.elementFromPoint(cr.left + 10, cr.top + 10);
      const closeHit = close ? document.elementFromPoint(close.getBoundingClientRect().left + 8, close.getBoundingClientRect().top + 8) : null;
      return {
        cellBox: { x: cr.x, y: cr.y, w: cr.width, h: cr.height },
        cellPointTop: top ? { tag: top.tagName, id: top.id, text: (top.getAttribute('aria-label') || top.textContent || '').trim().slice(0, 50) } : null,
        closePointTop: closeHit ? { tag: closeHit.tagName, text: (closeHit.textContent || '').trim().slice(0, 40) } : null,
      };
    });

    await settle(page, '/media/library');
    report.mediaLibraryA11y = await page.evaluate(() => {
      const links = [...document.querySelectorAll('a[href="/media/item/180"]')];
      return links.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
          aria: el.getAttribute('aria-label'),
          labelledBy: el.getAttribute('aria-labelledby'),
          html: el.innerHTML.replace(/\s+/g, ' ').trim().slice(0, 240),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
        };
      });
    });
    await shot(page, 'media-1280-library-names');
    await ctx.close();
  }

  {
    const ctx = await ctxFor({ width: 390, height: 844 });
    const page = await ctx.newPage();
    await unlock(page);
    await settle(page, '/town');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.waitForTimeout(500);
    const buildings = page.getByText('Buildings').first();
    if (await buildings.count()) await buildings.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    report.town390Buildings200 = await page.evaluate(() => {
      return [...document.querySelectorAll('.name, .habit-name')].slice(0, 16).map((el) => {
        const textNode = [...el.childNodes].find((n) => n.nodeType === 3) || el.firstChild;
        const chars = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          for (let i = 0; i < node.textContent.length; i += 1) {
            const cr = document.createRange();
            cr.setStart(node, i);
            cr.setEnd(node, i + 1);
            const rr = cr.getBoundingClientRect();
            if (rr.width || rr.height) chars.push({ ch: node.textContent[i], top: Math.round(rr.top) });
          }
        }
        const lines = {};
        for (const c of chars) lines[c.top] = (lines[c.top] || '') + c.ch;
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.y * 10) / 10, lines: Object.values(lines) };
      });
    });
    await shot(page, 'town-390-text200-buildings');

    await settle(page, '/finance');
    const prev = page.locator('ui-button').filter({ hasText: 'Previous week' }).locator('button, a').first();
    if (await prev.count()) {
      await prev.click();
      await page.waitForTimeout(400);
    }
    const days = page.locator('button.month-plot__day');
    const n = await days.count();
    for (let i = 0; i < n; i += 1) {
      await days.nth(i).click();
      await page.waitForTimeout(120);
      if (await page.locator('.month-plot__rows a').count()) {
        report.finance390Posted = await page.evaluate(() => ({
          readout: document.querySelector('.month-plot__readout')?.textContent.replace(/\s+/g, ' ').trim(),
          links: [...document.querySelectorAll('.month-plot__rows a')].map((el) => {
            const r = el.getBoundingClientRect();
            const li = el.closest('li').getBoundingClientRect();
            return { text: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, liH: Math.round(li.height * 10) / 10 };
          }),
        }));
        await shot(page, 'finance-390-posted-row');
        break;
      }
    }

    await settle(page, '/media/library');
    report.media390LibraryA11y = await page.evaluate(() => [...document.querySelectorAll('a[href="/media/item/180"]')].map((el) => ({
      text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
      aria: el.getAttribute('aria-label'),
      html: el.innerHTML.replace(/\s+/g, ' ').trim().slice(0, 240),
    })));
    await ctx.close();
  }

  report.finishedAt = new Date().toISOString();
  await save();
  console.log(JSON.stringify({ msg: 'probe-done' }));
} catch (err) {
  report.fatal = String(err && err.stack || err);
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
