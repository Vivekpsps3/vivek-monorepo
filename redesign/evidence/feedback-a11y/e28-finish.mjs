import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const report = { startedAt: new Date().toISOString(), display: process.env.DISPLAY || '' };
const save = () => writeFile(`${out}/e28-finish.json`, JSON.stringify(report, null, 2));
const shot = (page, name) => page.screenshot({ path: `${out}/e28-${name}.png`, fullPage: false });

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  timezoneId: 'America/Los_Angeles',
  hasTouch: true,
  deviceScaleFactor: 1,
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();

async function unlock() {
  await page.goto(base + '/finance', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(700);
  if (page.url().includes('/vault/')) {
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
  }
}

async function settle(path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('h1, h2').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1200);
}

function dockInfo() {
  return page.evaluate(() => {
    const navs = [...document.querySelectorAll('nav, [role="navigation"]')].map((n) => ({
      labels: [...n.querySelectorAll('a, button')].map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean),
      text: (n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    }));
    const editing = navs.find((n) => n.labels.includes('Cancel'));
    const phone = navs.find((n) => n.labels.includes('Sections') && n.labels.includes('Hub'));
    return { navs, editing: editing?.labels || [], phone: phone?.labels || [] };
  });
}

try {
  await unlock();

  // Media Add media form
  await settle('/media');
  await page.getByRole('button', { name: 'Add', exact: true }).last().click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Add media', exact: true }).or(page.getByText('Add media', { exact: true })).first().click();
  await page.waitForTimeout(800);
  report.mediaAfterAdd = {
    url: page.url(),
    body: (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 300),
  };
  await shot(page, 'media-390-add-media');
  const manual = page.getByRole('button', { name: /Add manually|manually/i }).or(page.getByRole('link', { name: /manually/i })).first();
  report.mediaManualCount = await manual.count();
  if (await manual.count()) {
    await manual.click();
    await page.waitForTimeout(600);
  }
  const field = page.locator('input:visible, textarea:visible').first();
  report.mediaFieldCount = await field.count();
  if (await field.count()) {
    await field.click();
    await page.waitForTimeout(350);
  }
  report.mediaFormDock = await dockInfo();
  await shot(page, 'media-390-form-focused');

  // Clinic page form dock replacement
  await settle('/town/clinic');
  const weight = page.locator('#health-clinic-weight');
  report.clinicWeightCount = await weight.count();
  if (await weight.count()) {
    await weight.click();
    await page.waitForTimeout(350);
    report.clinicPageFormDock = await dockInfo();
    await shot(page, 'clinic-390-page-form-focused');
  }

  // Dock label overflow at 200% text
  await settle('/hub');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(400);
  report.dock200 = await page.evaluate(() => {
    const dock = [...document.querySelectorAll('nav, [role="navigation"]')].find((n) => /Sections/.test(n.textContent || '') && /Find/.test(n.textContent || ''));
    if (!dock) return null;
    return [...dock.querySelectorAll('a, button')].map((el) => {
      const r = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const tr = range.getBoundingClientRect();
      return {
        text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
        box: { x: Math.round(r.x * 10) / 10, right: Math.round(r.right * 10) / 10, w: Math.round(r.width * 10) / 10 },
        textBox: { x: Math.round(tr.x * 10) / 10, right: Math.round(tr.right * 10) / 10, w: Math.round(tr.width * 10) / 10 },
        textOverflowsBox: tr.left < r.left - 0.5 || tr.right > r.right + 0.5,
        scrollW: el.scrollWidth,
        clientW: el.clientWidth,
      };
    });
  });
  report.dock200TextCollisions = [];
  if (report.dock200) {
    for (let i = 0; i < report.dock200.length; i += 1) {
      for (let j = i + 1; j < report.dock200.length; j += 1) {
        const a = report.dock200[i].textBox;
        const b = report.dock200[j].textBox;
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        if (ox > 1) report.dock200TextCollisions.push({ a: report.dock200[i].text, b: report.dock200[j].text, ox: Math.round(ox * 10) / 10 });
      }
    }
  }
  await shot(page, 'hub-390-text200-dock');

  // Town district text overflow boxes at 390 200%
  await settle('/town');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(400);
  report.townDistrictText200 = await page.evaluate(() => {
    return [...document.querySelectorAll('.districts button')].map((btn) => {
      const r = btn.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(btn);
      const tr = range.getBoundingClientRect();
      return {
        text: (btn.textContent || '').replace(/\s+/g, ' ').trim(),
        box: { x: r.x, right: r.right, w: r.width },
        textBox: { x: Math.round(tr.x * 10) / 10, right: Math.round(tr.right * 10) / 10, w: Math.round(tr.width * 10) / 10 },
        textOverflows: tr.left < r.left - 0.5 || tr.right > r.right + 0.5,
      };
    });
  });
  report.townDistrictTextCollisions = [];
  for (let i = 0; i < report.townDistrictText200.length; i += 1) {
    for (let j = i + 1; j < report.townDistrictText200.length; j += 1) {
      const a = report.townDistrictText200[i].textBox;
      const b = report.townDistrictText200[j].textBox;
      const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
      if (ox > 1) report.townDistrictTextCollisions.push({ a: report.townDistrictText200[i].text, b: report.townDistrictText200[j].text, ox: Math.round(ox * 10) / 10 });
    }
  }

  // Travel required marker
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await settle('/travel/trips/new');
  report.travelRequired = await page.evaluate(() => {
    return [...document.querySelectorAll('ui-field, .ui-field')].slice(0, 8).map((field) => {
      const label = field.querySelector('label');
      const marker = field.querySelector('.ui-field__required');
      const input = field.querySelector('input, select, textarea');
      return {
        labelText: (label?.textContent || '').replace(/\s+/g, ' ').trim(),
        markerOutsideLabel: marker ? !label?.contains(marker) : null,
        markerAriaHidden: marker?.getAttribute('aria-hidden') || null,
        nameHasRequired: /\(required\)/i.test(label?.textContent || ''),
        ariaRequired: input?.getAttribute('aria-required'),
      };
    });
  });

  // Finance 1280 day hit area remeasure with padding
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle('/finance');
  report.finance1280Day = await page.evaluate(() => {
    const days = [...document.querySelectorAll('button.month-plot__day')];
    const first = days[0];
    const r = first.getBoundingClientRect();
    const s = getComputedStyle(first);
    return {
      count: days.length,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      minWidth: s.minWidth,
      minHeight: s.minHeight,
      padding: s.padding,
    };
  });
  await shot(page, 'finance-1280-days-remeasure');

  report.finishedAt = new Date().toISOString();
  await save();
  console.log(JSON.stringify({ msg: 'done' }));
} catch (err) {
  report.fatal = String(err && err.stack || err);
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
