import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
const hatchId = 'gar_64zBvrboqi-yVCksRXdP3A';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString(), dialogs: [], steps: [], rows: {} };
function note(step, extra = {}) {
  const row = { step, ...extra, at: new Date().toISOString() };
  report.steps.push(row);
  console.log(JSON.stringify(row));
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });

async function newPage(viewport) {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    isMobile: viewport.width <= 430,
    hasTouch: viewport.width <= 430,
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  await context.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('dialog', async (dialog) => {
    report.dialogs.push({ type: dialog.type(), message: dialog.message() });
    note('dialog', { message: dialog.message() });
    await dialog.accept();
  });
  return { context, page };
}

async function waitSettled(page) {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  }, null, { timeout: 30000 });
}

async function unlockIfNeeded(page) {
  await waitSettled(page);
  if ((await page.locator('[data-garage-state]').getAttribute('data-garage-state')) === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled(page);
  }
}

async function shot(page, name) {
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url() });
}

async function openHatch(page) {
  await page.goto(`${base}/garage?v=${hatchId}`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
}

async function restoreHatch(page) {
  await openHatch(page);
  const restore = page.getByRole('button', { name: 'Restore vehicle' });
  if (!(await restore.count())) return 'already-active';
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await restore.click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await page.waitForTimeout(900);
  await waitSettled(page);
  return (await page.getByRole('button', { name: 'Log service' }).count()) ? 'restored' : 'failed';
}

try {
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.start = await page.locator('main.garage').innerText();
    report.rows.restoreHatch = await restoreHatch(page);
    await shot(page, 'strict-c-hatch-restored-for-g05-1280');
    note('restoreHatch', { result: report.rows.restoreHatch });

    await openHatch(page);
    report.rows.beforeVisit = {
      odometer: await page.locator('.garage-odometer').innerText(),
      schedule: await page.locator('.garage-schedule').innerText(),
      logService: await page.getByRole('button', { name: 'Log service' }).count(),
    };
    await page.getByRole('button', { name: 'Log service' }).click();
    await page.locator('#garage-visit-date').waitFor();
    report.rows.defaultVisitDate = await page.locator('#garage-visit-date').inputValue();
    await page.locator('#garage-visit-date').fill('2026-12-12');
    await page.locator('#garage-visit-reading').fill('42180');
    const boxes = page.locator('.garage-visit-tasks input[type="checkbox"]');
    if (await boxes.count()) await boxes.first().check();
    await page.waitForTimeout(300);
    report.rows.visitPreview = await page.locator('form[data-editing="visit"]').innerText();
    await shot(page, 'strict-c-visit-preview-1280');
    await page.locator('form[data-editing="visit"] [data-edit-commit]').click();
    await page.waitForTimeout(900);
    await waitSettled(page);
    report.rows.afterVisit = {
      schedule: await page.locator('.garage-schedule').innerText(),
      overview: await page.locator('.garage-vehicle').innerText(),
    };
    await shot(page, 'strict-c-after-visit-1280');
    await page.getByRole('link', { name: 'History' }).click();
    await waitSettled(page);
    report.rows.historyBeforeUndo = await page.locator('.garage-history').innerText();
    await page.locator('.garage-history').scrollIntoViewIfNeeded();
    await shot(page, 'strict-c-history-undo-1280');
    if (await page.getByRole('button', { name: 'Undo last visit' }).count()) {
      await page.getByRole('button', { name: 'Undo last visit' }).click();
      await page.waitForTimeout(900);
    }
    report.rows.historyAfterUndo = await page.locator('.garage-history').innerText();
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterUndo = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-c-after-undo-1280');
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage?v=${hatchId}&tab=history`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.historyFirstPaint = await page.evaluate(() => {
      const dockEl = [...document.querySelectorAll('nav, footer, [role="navigation"], .phone-dock')].find((el) => {
        const label = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
        return /Hub/.test(label) && /Sections/.test(label);
      });
      const rows = [...document.querySelectorAll('.garage-history .garage-reading')];
      const last = rows.at(-1) || null;
      const box = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20));
        return {
          text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120),
          top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2),
          fullyInViewport: r.top >= 0 && r.bottom <= innerHeight + 0.5,
          covered: !hit || !(el === hit || el.contains(hit) || hit.contains(el)),
          hitText: hit ? (hit.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) : null,
        };
      };
      const dock = box(dockEl);
      const lastRow = box(last);
      return {
        scrollY: window.scrollY,
        rowCount: rows.length,
        titles: rows.map((row) => (row.querySelector('.garage-reading__value')?.textContent || '').trim()),
        dock, lastRow,
        lastRowClearsDock: lastRow && dock ? lastRow.bottom <= dock.top + 0.5 : null,
      };
    });
    await shot(page, 'strict-c-hatch-history-firstpaint-390');
    note('historyFirstPaint', report.rows.historyFirstPaint);
    const last = page.locator('.garage-history .garage-reading').last();
    if (await last.count()) {
      await last.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      report.rows.historyAfterScroll = await page.evaluate(() => {
        const dockEl = [...document.querySelectorAll('nav, footer, [role="navigation"], .phone-dock')].find((el) => /Hub/.test((el.getAttribute('aria-label') || '') + (el.textContent || '')));
        const lastEl = [...document.querySelectorAll('.garage-history .garage-reading')].at(-1);
        const r = lastEl.getBoundingClientRect();
        const d = dockEl.getBoundingClientRect();
        return { lastBottom: +r.bottom.toFixed(2), dockTop: +d.top.toFixed(2), text: lastEl.innerText, clears: r.bottom <= d.top + 0.5 };
      });
      await shot(page, 'strict-c-hatch-history-last-390');
    }
    await context.close();
  }
} catch (error) {
  report.crash = { message: String(error), stack: error?.stack };
  note('crash', report.crash);
} finally {
  try {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    report.rows.cleanupHatch = await restoreHatch(page);
    await page.goto(`${base}/garage?v=gar_vIvxg0C-LpFRdDp-1zPFAw`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    if (await page.getByRole('button', { name: 'Restore vehicle' }).count()) {
      await page.getByRole('button', { name: 'Restore vehicle' }).click();
      await page.waitForTimeout(200);
      await page.getByRole('button', { name: 'Confirm restore' }).click();
      await page.waitForTimeout(800);
    }
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.cleanupRegister = await page.locator('main.garage').innerText();
    await shot(page, 'strict-c-final-cleanup-1280');
    await context.close();
  } catch (cleanupError) {
    report.cleanupCrash = String(cleanupError);
    note('cleanupCrash', { message: String(cleanupError) });
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-c-g03-run4.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-c-g03-run4.json`);
}
