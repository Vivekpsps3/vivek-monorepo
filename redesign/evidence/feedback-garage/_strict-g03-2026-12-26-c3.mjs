import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const wagonName = 'Synthetic wagon';
const hatchName = 'Strict G03 hatch';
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
  page.setDefaultTimeout(12000);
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
  const state = await page.locator('[data-garage-state]').getAttribute('data-garage-state');
  if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled(page);
  }
}

async function openNamed(page, name) {
  await unlockIfNeeded(page);
  const heading = page.locator('#garage-vehicle-name');
  if (await heading.count() && (await heading.innerText()).trim() === name) return;
  const link = page.locator('.garage-list__link', { hasText: name }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
    return;
  }
  const archived = page.getByRole('button', { name: 'View archived' });
  if (await archived.count()) {
    await archived.first().click();
    await page.waitForTimeout(200);
    await page.locator('.garage-list__link', { hasText: name }).first().click();
    await waitSettled(page);
  }
}

async function shot(page, name) {
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  note('shot', { name, url: page.url() });
}

async function restoreVehicle(page, name) {
  await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
  await unlockIfNeeded(page);
  await openNamed(page, name);
  if (!(await page.getByRole('button', { name: 'Restore vehicle' }).count())) return 'already-active';
  await page.locator('.garage-archive').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Restore vehicle' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await page.waitForTimeout(800);
  await waitSettled(page);
  return 'restored';
}

try {
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await openNamed(page, hatchName);

    await page.getByRole('button', { name: 'Add reminder' }).click();
    await page.locator('#garage-reminder-name').waitFor();
    await page.locator('#garage-reminder-name').fill('Tire rotation');
    await page.locator('#garage-reminder-months').fill('6');
    await page.locator('#garage-reminder-distance').fill('5000');
    await page.locator('#garage-reminder-baseline-on').fill('2026-08-31');
    await page.locator('#garage-reminder-baseline-value').fill('37000');
    await page.locator('form[data-editing="reminder"] [data-edit-commit]').click();
    await page.waitForTimeout(400);
    await page.locator('#garage-reminder-name').scrollIntoViewIfNeeded();
    report.rows.duplicateErrorVisible = await page.locator('form[data-editing="reminder"]').innerText();
    await shot(page, 'strict-c-hatch-duplicate-reminder-error-1280');
    await page.locator('form[data-editing="reminder"] [data-edit-cancel]').click();
    await page.waitForTimeout(200);

    await page.locator('.garage-archive').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Archive vehicle' }).click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: 'Confirm archive' }).scrollIntoViewIfNeeded();
    report.rows.archiveConfirmVisible = await page.locator('.garage-archive').innerText();
    await shot(page, 'strict-c-archive-confirm-1280');
    await page.locator('#garage-archive-on').fill('2026-12-20');
    await page.getByRole('button', { name: 'Confirm archive' }).click();
    await page.waitForTimeout(800);
    await waitSettled(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    report.rows.archivedNoticeTop = await page.locator('main.garage').innerText();
    await shot(page, 'strict-c-archived-hatch-top-1280');
    await restoreVehicle(page, hatchName);

    // G05 visit undo
    await page.goto(`${base}/garage?v=gar_64zBvrboqi-yVCksRXdP3A`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.beforeVisit = {
      odometer: await page.locator('.garage-odometer').innerText(),
      schedule: await page.locator('.garage-schedule').innerText(),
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
    await shot(page, 'strict-c-history-undo-1280');
    if (await page.getByRole('button', { name: 'Undo last visit' }).count()) {
      await page.getByRole('button', { name: 'Undo last visit' }).click();
      await page.waitForTimeout(900);
    }
    await page.getByRole('link', { name: 'Schedule' }).click();
    await waitSettled(page);
    report.rows.scheduleAfterUndo = await page.locator('.garage-schedule').innerText();
    await shot(page, 'strict-c-after-undo-1280');
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(`${base}/garage?v=gar_64zBvrboqi-yVCksRXdP3A&tab=history`, { waitUntil: 'domcontentloaded' });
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
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const hit = document.elementFromPoint(cx, cy);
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
        const last = [...document.querySelectorAll('.garage-history .garage-reading')].at(-1);
        const r = last.getBoundingClientRect();
        const d = dockEl.getBoundingClientRect();
        return { lastBottom: r.bottom, dockTop: d.top, text: last.innerText, clears: r.bottom <= d.top + 0.5 };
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
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await unlockIfNeeded(page);
    report.rows.cleanup = {
      hatch: await restoreVehicle(page, hatchName),
      wagon: await restoreVehicle(page, wagonName),
    };
    await page.goto(`${base}/garage`, { waitUntil: 'domcontentloaded' });
    await waitSettled(page);
    report.rows.cleanupRegister = await page.locator('main.garage').innerText();
    await shot(page, 'strict-c-final-cleanup-1280');
    await context.close();
  } catch (cleanupError) {
    report.cleanupCrash = String(cleanupError);
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/strict-c-g03-run3.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log('WROTE', `${out}/strict-c-g03-run3.json`);
}
